-- Stage 1: departments, associates, aisles, assignments and aisle walks.
-- Every row belongs to the signed-in user who created it (owner_id). Composite
-- foreign keys stop a row from ever pointing at another user's data.

create table public.departments (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  number text not null check (length(trim(number)) between 1 and 6),
  name text not null check (length(trim(name)) between 1 and 60),
  unique (owner_id, number),
  unique (id, owner_id)
);

create table public.associates (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80),
  active boolean not null default true,
  unique (id, owner_id)
);

create table public.department_associates (
  department_id uuid not null,
  associate_id uuid not null,
  owner_id uuid not null default auth.uid(),
  primary key (department_id, associate_id),
  foreign key (department_id, owner_id) references public.departments (id, owner_id) on delete cascade,
  foreign key (associate_id, owner_id) references public.associates (id, owner_id) on delete cascade
);

create table public.aisles (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid(),
  department_id uuid not null,
  label text not null check (label ~ '^[0-9]{1,2}(/[0-9]{1,2})?$'),
  note text not null default '',
  bay_count int not null default 20 check (bay_count between 1 and 20),
  layout text not null default 'odd_even' check (layout in ('odd_even', 'one_run')),
  walkthrough_side text check (walkthrough_side in ('odd', 'even', 'both')),
  walkthrough_after int check (walkthrough_after between 1 and 20),
  has_clip_strips boolean not null default true,
  active boolean not null default true,
  unique (department_id, label),
  unique (id, owner_id),
  foreign key (department_id, owner_id) references public.departments (id, owner_id) on delete restrict
);

-- A "spot" is anything that can be flagged: a bay, an end cap or a side cap.
-- Removed spots are switched off, not deleted, so old walks keep their history.
create table public.spots (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid(),
  aisle_id uuid not null,
  kind text not null check (kind in ('bay', 'end_cap', 'side_cap')),
  num int not null check (num between 1 and 20 and (kind = 'bay' or num <= 4)),
  overhead_shelves int not null default 1 check (overhead_shelves between 0 and 6),
  selling_shelves int not null default 4 check (selling_shelves between 0 and 12),
  active boolean not null default true,
  unique (aisle_id, kind, num),
  unique (id, owner_id),
  foreign key (aisle_id, owner_id) references public.aisles (id, owner_id) on delete cascade
);

create table public.assignments (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid(),
  aisle_id uuid not null,
  associate_id uuid not null,
  role text not null check (role in ('main', 'support')),
  start_date date not null default current_date,
  end_date date check (end_date >= start_date),
  foreign key (aisle_id, owner_id) references public.aisles (id, owner_id) on delete restrict,
  foreign key (associate_id, owner_id) references public.associates (id, owner_id) on delete restrict
);
create unique index one_open_main_per_aisle on public.assignments (aisle_id)
  where role = 'main' and end_date is null;
create unique index one_open_assignment_per_person on public.assignments (aisle_id, associate_id)
  where end_date is null;

create table public.walks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid(),
  aisle_id uuid not null,
  walked_on date not null,
  created_at timestamptz not null default now(),
  unique (id, owner_id),
  foreign key (aisle_id, owner_id) references public.aisles (id, owner_id) on delete restrict
);
create index walks_by_aisle on public.walks (aisle_id, walked_on desc);

create table public.walk_checks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid(),
  walk_id uuid not null,
  check_key text not null,
  status text not null check (status in ('ok', 'needs_work', 'na', 'not_checked')),
  note text not null default '' check (length(note) <= 1000),
  unique (walk_id, check_key),
  unique (id, owner_id),
  foreign key (walk_id, owner_id) references public.walks (id, owner_id) on delete cascade
);

create table public.walk_check_spots (
  walk_check_id uuid not null,
  spot_id uuid not null,
  owner_id uuid not null default auth.uid(),
  primary key (walk_check_id, spot_id),
  foreign key (walk_check_id, owner_id) references public.walk_checks (id, owner_id) on delete cascade,
  foreign key (spot_id, owner_id) references public.spots (id, owner_id) on delete restrict
);

-- Row-level security: you can only see and change your own rows.
do $$
declare t text;
begin
  foreach t in array array['departments','associates','department_associates','aisles',
    'spots','assignments','walks','walk_checks','walk_check_spots']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy owner_only on public.%I for all to authenticated
      using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()))', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
end $$;

-- Saves an aisle and keeps its bays, end caps and side caps in step, all or nothing.
create function public.save_aisle(
  p_id uuid, p_department uuid, p_label text, p_note text, p_bay_count int, p_layout text,
  p_walk_side text, p_walk_after int, p_clip boolean, p_end_caps int[], p_side_caps int[]
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare v_id uuid := p_id;
begin
  if v_id is null then
    insert into public.aisles (department_id, label, note, bay_count, layout,
      walkthrough_side, walkthrough_after, has_clip_strips)
    values (p_department, p_label, p_note, p_bay_count, p_layout, p_walk_side, p_walk_after, p_clip)
    returning id into v_id;
  else
    update public.aisles set label = p_label, note = p_note, bay_count = p_bay_count,
      layout = p_layout, walkthrough_side = p_walk_side, walkthrough_after = p_walk_after,
      has_clip_strips = p_clip
    where id = v_id;
    if not found then raise exception 'Aisle not found'; end if;
  end if;

  update public.spots s set active = case s.kind
      when 'bay' then s.num <= p_bay_count
      when 'end_cap' then s.num = any(p_end_caps)
      else s.num = any(p_side_caps) end
  where s.aisle_id = v_id;

  insert into public.spots (aisle_id, kind, num, overhead_shelves)
  select v_id, x.kind, x.num, case when x.kind = 'side_cap' then 0 else 1 end from (
    select 'bay' as kind, generate_series(1, p_bay_count) as num
    union all select 'end_cap', unnest(p_end_caps)
    union all select 'side_cap', unnest(p_side_caps)
  ) x
  on conflict (aisle_id, kind, num) do nothing;
  return v_id;
end $$;

-- Gives someone an aisle. A new main replaces the current one.
create function public.assign_aisle(p_aisle uuid, p_associate uuid, p_role text, p_on date)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  if not exists (select 1 from public.associates where id = p_associate and active) then
    raise exception 'That associate is not active';
  end if;
  update public.assignments set end_date = greatest(p_on, start_date)
  where aisle_id = p_aisle and end_date is null
    and (associate_id = p_associate or (p_role = 'main' and role = 'main'));
  insert into public.assignments (aisle_id, associate_id, role, start_date)
  values (p_aisle, p_associate, p_role, p_on);
end $$;

-- Deactivates an associate, ends their assignments and hands their main aisles on.
-- p_takeovers looks like {"<aisle id>": "<associate id>"}.
create function public.deactivate_associate(p_associate uuid, p_takeovers jsonb, p_on date)
returns void language plpgsql security invoker set search_path = '' as $$
declare r record;
begin
  update public.associates set active = false where id = p_associate;
  update public.assignments set end_date = greatest(p_on, start_date)
  where associate_id = p_associate and end_date is null;
  for r in select key, value from jsonb_each_text(p_takeovers) where value <> '' loop
    perform public.assign_aisle(r.key::uuid, r.value::uuid, 'main', p_on);
  end loop;
end $$;

-- Saves a whole walk in one go.
-- p_checks looks like [{"key":"clean","status":"ok","note":"","spots":["<spot id>"]}].
create function public.save_walk(p_aisle uuid, p_on date, p_checks jsonb)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare v_walk uuid; v_check uuid; c jsonb;
begin
  insert into public.walks (aisle_id, walked_on) values (p_aisle, p_on) returning id into v_walk;
  for c in select * from jsonb_array_elements(p_checks) loop
    insert into public.walk_checks (walk_id, check_key, status, note)
    values (v_walk, c->>'key', c->>'status', coalesce(c->>'note', ''))
    returning id into v_check;
    insert into public.walk_check_spots (walk_check_id, spot_id)
    select v_check, s.id from public.spots s
    where s.aisle_id = p_aisle
      and s.id in (select x::uuid from jsonb_array_elements_text(coalesce(c->'spots', '[]')) x);
  end loop;
  return v_walk;
end $$;

revoke execute on function public.save_aisle, public.assign_aisle,
  public.deactivate_associate, public.save_walk from public, anon;
grant execute on function public.save_aisle, public.assign_aisle,
  public.deactivate_associate, public.save_walk to authenticated;
