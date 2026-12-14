-- Stage 4: weekly associate stats and the bear tag overhead audit.
-- Weeks are stored by their Monday.

create table public.dept_assist_weeks (
  owner_id uuid not null default auth.uid(),
  department_id uuid not null,
  week_start date not null check (extract(isodow from week_start) = 1),
  scanned int check (scanned between 0 and 100000),
  claimed int check (claimed between 0 and 100000),
  completed int check (completed between 0 and 100000),
  expired int check (expired between 0 and 100000),
  primary key (department_id, week_start),
  foreign key (department_id, owner_id) references public.departments (id, owner_id) on delete cascade
);

create table public.associate_weeks (
  owner_id uuid not null default auth.uid(),
  department_id uuid not null,
  associate_id uuid not null,
  week_start date not null check (extract(isodow from week_start) = 1),
  assists int check (assists between 0 and 100000),
  packdowns int check (packdowns between 0 and 100000),
  primary key (department_id, associate_id, week_start),
  foreign key (department_id, owner_id) references public.departments (id, owner_id) on delete cascade,
  foreign key (associate_id, owner_id) references public.associates (id, owner_id) on delete restrict
);

-- One mark per bay or end cap per week. No issues means all tags are correct.
create table public.tag_audits (
  owner_id uuid not null default auth.uid(),
  spot_id uuid not null,
  week_start date not null check (extract(isodow from week_start) = 1),
  issues text[] not null default '{}',
  tag_number text not null default '' check (length(tag_number) <= 40),
  note text not null default '' check (length(note) <= 1000),
  checked_at timestamptz not null default now(),
  primary key (spot_id, week_start),
  foreign key (spot_id, owner_id) references public.spots (id, owner_id) on delete cascade
);

do $$
declare t text;
begin
  foreach t in array array['dept_assist_weeks','associate_weeks','tag_audits']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy owner_only on public.%I for all to authenticated
      using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()))', t);
    execute format('create policy not_while_locked on public.%I as restrictive for all to authenticated
      using (not public.session_locked()) with check (not public.session_locked())', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
end $$;

-- p_rows looks like [{"associate":"<id>","assists":2,"packdowns":null}].
create function public.save_week(p_department uuid, p_week date, p_totals jsonb, p_rows jsonb)
returns void language plpgsql security invoker set search_path = '' as $$
declare r jsonb;
begin
  insert into public.dept_assist_weeks (department_id, week_start, scanned, claimed, completed, expired)
  values (p_department, p_week, (p_totals->>'scanned')::int, (p_totals->>'claimed')::int,
    (p_totals->>'completed')::int, (p_totals->>'expired')::int)
  on conflict (department_id, week_start) do update set scanned = excluded.scanned,
    claimed = excluded.claimed, completed = excluded.completed, expired = excluded.expired;

  for r in select * from jsonb_array_elements(p_rows) loop
    if r->>'assists' is null and r->>'packdowns' is null then
      delete from public.associate_weeks where department_id = p_department
        and associate_id = (r->>'associate')::uuid and week_start = p_week;
    else
      insert into public.associate_weeks (department_id, associate_id, week_start, assists, packdowns)
      values (p_department, (r->>'associate')::uuid, p_week, (r->>'assists')::int, (r->>'packdowns')::int)
      on conflict (department_id, associate_id, week_start)
      do update set assists = excluded.assists, packdowns = excluded.packdowns;
    end if;
  end loop;
end $$;

-- Audit problems join the one open-items list.
alter table public.flags drop constraint flags_place_check;
alter table public.flags add constraint flags_place_check check (
  place ~ '^(shelf:(oh|s)[0-9]{1,2}:[0-3]|(strip|stack):[0-9a-f-]{36}|walk:[a-z_]{1,40}|audit:tags)$');

-- p_issues null clears this week's mark; empty means all tags are correct.
create function public.save_audit(p_spot uuid, p_week date, p_issues text[], p_tag text, p_note text)
returns void language plpgsql security invoker set search_path = '' as $$
declare v_note text := concat_ws(' · ', nullif('Tag ' || nullif(p_tag, ''), ''), nullif(p_note, ''));
begin
  if p_issues is null then
    delete from public.tag_audits where spot_id = p_spot and week_start = p_week;
    delete from public.flags where spot_id = p_spot and place = 'audit:tags'
      and fixed_at is null and created_at >= p_week;
    return;
  end if;

  insert into public.tag_audits (spot_id, week_start, issues, tag_number, note)
  values (p_spot, p_week, p_issues, p_tag, p_note)
  on conflict (spot_id, week_start) do update set issues = excluded.issues,
    tag_number = excluded.tag_number, note = excluded.note, checked_at = now();

  if cardinality(p_issues) = 0 then
    update public.flags set fixed_at = now(), fixed_by = 'walk'
    where spot_id = p_spot and place = 'audit:tags' and fixed_at is null;
  else
    insert into public.flags (spot_id, place, issues, note)
    values (p_spot, 'audit:tags', p_issues, v_note)
    on conflict (spot_id, place) where fixed_at is null
    do update set issues = excluded.issues, note = excluded.note;
  end if;
end $$;

revoke execute on function public.save_week, public.save_audit from public, anon;
grant execute on function public.save_week, public.save_audit to authenticated;
