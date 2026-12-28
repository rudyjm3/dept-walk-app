-- Walking bay by bay instead of question by question. Each issue tag is a check, kept in the same
-- tables as the old twelve questions, so results, reports and earlier walks go on working.
-- Everything here is added beside what the deployed app uses.

-- The bays and caps looked at on a walk, and the one note for each.
create table public.walk_spots (
  walk_id uuid not null,
  spot_id uuid not null,
  owner_id uuid not null default auth.uid(),
  note text not null default '' check (length(note) <= 1000),
  primary key (walk_id, spot_id),
  foreign key (walk_id, owner_id) references public.walks (id, owner_id) on delete cascade,
  foreign key (spot_id, owner_id) references public.spots (id, owner_id) on delete restrict
);
create index walk_spots_by_spot on public.walk_spots (spot_id);
alter table public.walk_spots enable row level security;
create policy owner_only on public.walk_spots for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy not_while_locked on public.walk_spots as restrictive for all to authenticated
  using (not (select public.session_locked())) with check (not (select public.session_locked()));
revoke all on public.walk_spots from anon;
grant select, insert, update, delete on public.walk_spots to authenticated;

-- Which form a walk was filled in on.
alter table public.walks add column by_bay boolean not null default false;

alter table public.walk_check_spots
  -- What exactly is wrong, for a clip strip or wing stack tag.
  add column issues text[] not null default '{}',
  -- Open from before and still open on this walk, rather than tagged on it.
  add column carried boolean not null default false;

-- A note for the whole aisle left by an earlier walk on the same check is still open, beside what this walk says.
alter table public.walk_checks add column note_open boolean not null default false;

-- When a mark in bay view takes over an item a walk found earlier, how long that has been open.
-- `created_at` stays the day the mark itself was made.
alter table public.flags add column open_since timestamptz;
-- What it took over, as [{place, issues, note, created_at}], to give back if the mark's own day is deleted.
alter table public.flags add column absorbed jsonb not null default '[]' check (jsonb_typeof(absorbed) = 'array');

-- Every SKU on a flag as [{"sku", "description"}]. `sku` stays the first one, for the deployed app.
alter table public.flags add column skus jsonb not null default '[]'
  check (jsonb_typeof(skus) = 'array' and jsonb_array_length(skus) <= 20);

-- Everything wrong with a bay's clip strip or wing stack, from every walk that tagged or carried it since it
-- was last done. What bay view marked on the exact strip or stack is left out: that item has it, or it was
-- fixed there since. A walk that only said "Clip strip" counts when nothing more exact is known. Empty when
-- bay view has it all; null for any other tag, which is its own name.
create function public.walk_item_issues(p_spot uuid, p_key text) returns text[]
language sql stable set search_path = '' as $$
  with marks as (
    select w.issues, x.created_at from public.walk_check_spots w
    join public.walk_checks k on k.id = w.walk_check_id join public.walks x on x.id = k.walk_id
    where w.spot_id = p_spot and k.check_key = p_key
      and not exists (select 1 from public.flags d
        where d.spot_id = p_spot and d.place = 'walk:' || p_key and d.fixed_at > x.created_at)
  ), exact as (
    select issues, fixed_at from public.flags
    where spot_id = p_spot and place like case p_key when 'clip_strips' then 'strip:%' else 'stack:%' end
  )
  select case when p_key in ('clip_strips', 'wing_stacks') then coalesce(
    (select array_agg(distinct i order by i) from marks m, unnest(m.issues) i
      where not exists (select 1 from exact e where (e.fixed_at is null or e.fixed_at > m.created_at) and i = any (e.issues))),
    (select array[case p_key when 'clip_strips' then 'Clip strip' else 'Wing stack' end] from marks m
      where m.issues = '{}' and not exists (select 1 from exact e where e.fixed_at is null or e.fixed_at > m.created_at) limit 1),
    '{}') end $$;
revoke execute on function public.walk_item_issues from public, anon;
grant execute on function public.walk_item_issues to authenticated;

-- Whether another walk also marked or carried what is open now. A mark from before it was last done was for
-- an earlier item.
create function public.walk_item_stands(p_spot uuid, p_key text, p_walk uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (
    select 1 from public.walk_check_spots w
    join public.walk_checks k on k.id = w.walk_check_id join public.walks x on x.id = k.walk_id
    where w.spot_id = p_spot and k.check_key = p_key and x.id <> p_walk
      and not exists (select 1 from public.flags d
        where d.spot_id = p_spot and d.place = 'walk:' || p_key and d.fixed_at > x.created_at)) $$;
revoke execute on function public.walk_item_stands from public, anon;
grant execute on function public.walk_item_stands to authenticated;

-- The same for one problem that bay view does not have at another exact place, open or fixed since. For a
-- clip strip or wing stack, a walk must have found that problem itself.
create function public.walk_issue_stands(p_spot uuid, p_key text, p_issue text, p_walk uuid default null) returns boolean
language sql stable set search_path = '' as $$
  select exists (
    select 1 from public.walk_check_spots w
    join public.walk_checks k on k.id = w.walk_check_id join public.walks x on x.id = k.walk_id
    where w.spot_id = p_spot and k.check_key = p_key and x.id is distinct from p_walk
      and (p_key not in ('clip_strips', 'wing_stacks') or p_issue in ('Clip strip', 'Wing stack') or p_issue = any (w.issues))
      and not exists (select 1 from public.flags d
        where d.spot_id = p_spot and d.place = 'walk:' || p_key and d.fixed_at > x.created_at)
      and not exists (select 1 from public.flags b
        where b.spot_id = p_spot and (b.fixed_at is null or b.fixed_at > x.created_at) and p_issue = any (b.issues)
          and b.place like case p_key when 'clip_strips' then 'strip:%' when 'wing_stacks' then 'stack:%' else 'shelf:%' end)) $$;
revoke execute on function public.walk_issue_stands from public, anon;
grant execute on function public.walk_issue_stands to authenticated;

-- Gives back what a bay view mark had taken over, once it is removed or no longer says it. Another exact mark
-- with the same problem takes the record over; otherwise the walk's own item is open again, if a walk that
-- found the problem is still there. `p_absorbed` is as in flags.absorbed.
create function public.give_back(p_spot uuid, p_absorbed jsonb) returns void
language plpgsql set search_path = '' as $$
declare a jsonb; v_issue text; v_key text; v_at timestamptz; v_mark uuid;
begin
  for a in select * from jsonb_array_elements(p_absorbed) loop
    v_key := substr(a->>'place', 6);
    v_at := (a->>'created_at')::timestamptz;
    for v_issue in select jsonb_array_elements_text(a->'issues') loop
      select id into v_mark from public.flags where spot_id = p_spot and fixed_at is null and v_issue = any (issues)
        and place like case v_key when 'clip_strips' then 'strip:%' when 'wing_stacks' then 'stack:%' else 'shelf:%' end
      order by created_at limit 1;
      if found then
        update public.flags set absorbed = absorbed || jsonb_set(a, '{issues}', jsonb_build_array(v_issue)),
          open_since = least(coalesce(open_since, created_at), v_at) where id = v_mark;
      elsif public.walk_issue_stands(p_spot, v_key, v_issue) then
        insert into public.flags (spot_id, place, issues, note, created_at)
        values (p_spot, a->>'place', array[v_issue], coalesce(a->>'note', ''), v_at)
        on conflict (spot_id, place) where fixed_at is null do update set
          issues = (select array_agg(distinct x) from unnest(public.flags.issues || excluded.issues) x);
      end if;
    end loop;
  end loop;
end $$;
revoke execute on function public.give_back from public, anon;
grant execute on function public.give_back to authenticated;

-- When the walk that found something no longer has it, the next walk that saw it still open is the one that
-- found it, so the item goes with that walk in turn. `p_marks` are "spot:check".
create function public.pass_on_marks(p_marks text[], p_walk uuid) returns void
language sql set search_path = '' as $$
  update public.walk_check_spots w set carried = false
  from (
    select distinct on (m.spot_id, k.check_key) m.walk_check_id, m.spot_id, m.carried
    from public.walk_check_spots m
    join public.walk_checks k on k.id = m.walk_check_id join public.walks x on x.id = k.walk_id
    where (m.spot_id || ':' || k.check_key) = any (p_marks) and x.id is distinct from p_walk
      and not exists (select 1 from public.flags d
        where d.spot_id = m.spot_id and d.place = 'walk:' || k.check_key and d.fixed_at > x.created_at)
    -- One that tagged it itself comes first, and then there is nothing to pass on.
    order by m.spot_id, k.check_key, m.carried, x.created_at
  ) heir
  where heir.carried and w.walk_check_id = heir.walk_check_id and w.spot_id = heir.spot_id $$;
revoke execute on function public.pass_on_marks from public, anon;
grant execute on function public.pass_on_marks to authenticated;

-- Brings clip strip and wing stack items back in line with their walks. One bay view covers completely goes.
create function public.refresh_walk_items(p_marks text[]) returns void
language sql set search_path = '' as $$
  delete from public.flags f
  where f.fixed_at is null and f.place in ('walk:clip_strips', 'walk:wing_stacks') and (f.spot_id || ':' || substr(f.place, 6)) = any (p_marks)
    and public.walk_item_issues(f.spot_id, substr(f.place, 6)) = '{}';
  update public.flags f set issues = public.walk_item_issues(f.spot_id, substr(f.place, 6))
  where f.fixed_at is null and f.place in ('walk:clip_strips', 'walk:wing_stacks') and (f.spot_id || ':' || substr(f.place, 6)) = any (p_marks) $$;
revoke execute on function public.refresh_walk_items from public, anon;
grant execute on function public.refresh_walk_items to authenticated;

/*
 * Saves a walk done bay by bay: a new one, or with p_walk a correction of one.
 *   p_checks: [{key, label, status, note, note_open, fixed}]
 *   p_bays:   [{spot, note, tags: [{key, issues, open}]}], one for each bay looked at.
 *             `open` marks a tag that was already open and still is.
 *   p_fixed:  open items found fixed. In a correction, any this walk closed that is left out opens again.
 */
create function public.save_bay_walk(
  p_client uuid, p_walk uuid, p_aisle uuid, p_on date, p_at timestamptz, p_checks jsonb, p_bays jsonb, p_fixed uuid[]
) returns uuid
language plpgsql set search_path = '' as $$
declare
  v_walk uuid := p_walk; v_aisle uuid := p_aisle; v_at timestamptz := least(coalesce(p_at, now()), now());
  v_old_form boolean := false; v_check uuid; v_was text[]; v_had text[]; v_said text[]; v_exact text; v_spots uuid[]; v_issues text[]; v_label text; c jsonb; r record;
begin
  if p_walk is null then
    perform pg_advisory_xact_lock(hashtextextended(p_client::text, 0));
    perform pg_advisory_xact_lock(hashtextextended(p_aisle::text || ':' || p_on::text, 0));
    select id into v_walk from public.walks where client_id = p_client;
    if found then return v_walk; end if;
    -- Fill in the walk that bay view started that day, if it has no answers yet.
    select w.id into v_walk from public.walks w
    where w.aisle_id = p_aisle and w.walked_on = p_on
      and not exists (select 1 from public.walk_checks k where k.walk_id = w.id and k.status <> 'not_checked')
    order by w.created_at desc limit 1;
    if found then
      update public.walks set client_id = p_client, created_at = v_at, by_bay = true where id = v_walk;
    else
      insert into public.walks (aisle_id, walked_on, created_at, client_id, by_bay)
      values (p_aisle, p_on, v_at, p_client, true) returning id into v_walk;
    end if;
  else
    select aisle_id, created_at, not by_bay into v_aisle, v_at, v_old_form from public.walks where id = p_walk for update;
    if not found then raise exception 'Walk not found'; end if;
  end if;

  select coalesce(array_agg(id), '{}') into v_spots from public.spots where aisle_id = v_aisle;
  select coalesce(array_agg(w.spot_id || ':' || k.check_key), '{}') into v_was
  from public.walk_check_spots w join public.walk_checks k on k.id = w.walk_check_id
  where k.walk_id = v_walk and not w.carried;

  select coalesce(array_agg(w.spot_id || ':' || k.check_key || ':' || i), '{}') into v_said
  from public.walk_check_spots w join public.walk_checks k on k.id = w.walk_check_id, unnest(w.issues) i
  where k.walk_id = v_walk and not w.carried;
  select coalesce(array_agg(distinct k.check_key), '{}') into v_had
  from public.walk_check_spots w join public.walk_checks k on k.id = w.walk_check_id where k.walk_id = v_walk;

  -- Items found fixed close first, so the same tag can be put on again as a new item.
  update public.flags f set fixed_at = null, fixed_by = null
  where p_walk is not null and f.spot_id = any (v_spots) and f.fixed_by = 'walk' and f.fixed_at = v_at
    and not f.id = any (p_fixed)
    and not exists (select 1 from public.flags o where o.spot_id = f.spot_id and o.place = f.place and o.fixed_at is null);
  update public.flags f set fixed_at = v_at, fixed_by = 'walk'
  where f.id = any (p_fixed) and f.fixed_at is null and f.spot_id = any (v_spots)
    -- Sent late: a later walk that looked at the bay and left it open has seen it since.
    and (p_walk is not null or not exists (select 1 from public.walk_spots s join public.walks l on l.id = s.walk_id
      where s.spot_id = f.spot_id and l.created_at > v_at));

  -- A tag taken off was a mistake, unless another walk has it too.
  delete from public.flags f using public.walk_check_spots w, public.walk_checks k
  where k.walk_id = v_walk and w.walk_check_id = k.id and not w.carried
    and f.spot_id = w.spot_id and f.place = 'walk:' || k.check_key and f.fixed_at is null
    and not exists (
      select 1 from jsonb_array_elements(p_bays) b, jsonb_array_elements(b->'tags') t
      where (b->>'spot')::uuid = w.spot_id and t->>'key' = k.check_key)
    and not public.walk_item_stands(f.spot_id, k.check_key, v_walk);

  delete from public.walk_check_spots w using public.walk_checks k where k.walk_id = v_walk and w.walk_check_id = k.id;
  delete from public.walk_spots where walk_id = v_walk;
  -- A check that only had bays which are now off it has nothing left to fix, whether this walk tagged
  -- them or found them open. It is no answer to an aisle note that was open beside it.
  update public.walk_checks k set status = case when k.note_open then 'not_checked' else 'ok' end, note_open = false
  where k.walk_id = v_walk and k.status = 'needs_work' and k.check_key = any (v_had);

  for c in select * from jsonb_array_elements(p_checks) loop
    -- A walk from the old form never said which bays were good, so it gets no new OK answers,
    -- other than for an aisle note marked fixed.
    continue when v_old_form and c->>'status' <> 'needs_work' and not coalesce((c->>'fixed')::boolean, false);
    insert into public.walk_checks (walk_id, check_key, status, note, note_open)
    values (v_walk, c->>'key', c->>'status', coalesce(c->>'note', ''), coalesce((c->>'note_open')::boolean, false))
    on conflict (walk_id, check_key) do update set status = excluded.status,
      -- A corrected aisle note still has the earlier one behind it.
      note_open = excluded.note_open or (excluded.check_key = 'aisle' and p_walk is not null and public.walk_checks.note_open),
      note = case when v_old_form and excluded.note = '' then public.walk_checks.note else excluded.note end;
  end loop;

  -- An aisle note cleared in a correction leaves no answer, so one from an earlier walk counts again.
  update public.walk_checks set status = 'not_checked', note = ''
  where p_walk is not null and not v_old_form and walk_id = v_walk and check_key = 'aisle' and status = 'needs_work'
    and not exists (select 1 from jsonb_array_elements(p_checks) x where x->>'key' = 'aisle');

  if not v_old_form then
    insert into public.walk_spots (walk_id, spot_id, note)
    select v_walk, (b->>'spot')::uuid, coalesce(b->>'note', '')
    from jsonb_array_elements(p_bays) b where (b->>'spot')::uuid = any (v_spots)
    on conflict do nothing;
  end if;

  for r in
    select (b->>'spot')::uuid as spot, coalesce(b->>'note', '') as note, t->>'key' as key,
      coalesce((t->>'open')::boolean, false) as carried, coalesce(t->'issues', '[]') as issues
    from jsonb_array_elements(p_bays) b, jsonb_array_elements(b->'tags') t
    where (b->>'spot')::uuid = any (v_spots)
  loop
    select id into v_check from public.walk_checks where walk_id = v_walk and check_key = r.key;
    continue when not found;
    select coalesce(array_agg(x), '{}') into v_issues from jsonb_array_elements_text(r.issues) x;
    insert into public.walk_check_spots (walk_check_id, spot_id, issues, carried)
    values (v_check, r.spot, v_issues, r.carried) on conflict do nothing;
    continue when r.carried;

    v_exact := case r.key when 'clip_strips' then 'strip:%' when 'wing_stacks' then 'stack:%' else 'shelf:%' end;
    if v_issues = '{}' then
      select c2->>'label' into v_label from jsonb_array_elements(p_checks) c2 where c2->>'key' = r.key;
      v_issues := array[coalesce(v_label, r.key)];
    end if;
    if (r.spot || ':' || r.key) = any (v_was) then
      -- Only the item itself changes: one already finished stays finished. Other walks may have found more
      -- wrong with the same thing, which stays on it, and the last of them has the say on the note.
      update public.flags f set
        issues = coalesce(nullif(public.walk_item_issues(r.spot, r.key), '{}'), v_issues),
        note = case when (v_old_form and r.note = '') or exists (
          select 1 from public.walk_check_spots lw join public.walk_checks lk on lk.id = lw.walk_check_id
          join public.walks l on l.id = lk.walk_id
          where lw.spot_id = r.spot and lk.check_key = r.key and not lw.carried and l.created_at > v_at) then f.note else r.note end
      where f.spot_id = r.spot and f.place = 'walk:' || r.key and f.fixed_at is null;
      -- Its item is done, or bay view has it: a problem added in this correction still needs one.
      if not found and r.key in ('clip_strips', 'wing_stacks') then
        insert into public.flags (spot_id, place, issues, note)
        select r.spot, 'walk:' || r.key, array_agg(i), r.note from unnest(v_issues) i
        where i <> all (array['Clip strip', 'Wing stack']) and not (r.spot || ':' || r.key || ':' || i) = any (v_said)
          and not exists (select 1 from public.flags b where b.spot_id = r.spot and b.fixed_at is null and b.place like v_exact and i = any (b.issues))
        having count(*) > 0;
      end if;
      continue;
    end if;
    -- Sent late: what was done by hand, or seen by another walk since, stands.
    continue when exists (select 1 from public.flags d where d.spot_id = r.spot and d.place = 'walk:' || r.key
        and d.fixed_by is distinct from 'walk' and d.fixed_at > v_at)
      or exists (select 1 from public.walk_spots s join public.walks l on l.id = s.walk_id
        where s.spot_id = r.spot and l.created_at > v_at);
    -- What bay view has at its exact place, open or fixed since the walk, is not added a second time. An open
    -- mark notes that it stands for this walk's finding too, as it would had the walk come first.
    update public.flags b set
      open_since = least(coalesce(b.open_since, b.created_at), v_at),
      absorbed = b.absorbed || jsonb_build_object('place', 'walk:' || r.key, 'note', r.note, 'created_at', v_at,
        'issues', (select jsonb_agg(i) from unnest(v_issues) i where i = any (b.issues)))
    where b.spot_id = r.spot and b.fixed_at is null and b.place like v_exact and b.issues && v_issues;
    select coalesce(array_agg(i), '{}') into v_issues from unnest(v_issues) i
    where not exists (select 1 from public.flags b
      where b.spot_id = r.spot and (b.fixed_at is null or b.fixed_at > v_at) and i = any (b.issues) and b.place like v_exact);
    continue when v_issues = '{}';
    insert into public.flags (spot_id, place, issues, note, created_at)
    values (r.spot, 'walk:' || r.key, v_issues, r.note, case when p_walk is null then v_at else now() end)
    on conflict (spot_id, place) where fixed_at is null do update set
      issues = (select array_agg(distinct x) from unnest(public.flags.issues || excluded.issues) x),
      note = case when excluded.note = '' then public.flags.note else excluded.note end;
  end loop;
  perform public.pass_on_marks(array(select x from unnest(v_was) x where not exists (
    select 1 from public.walk_check_spots w join public.walk_checks k on k.id = w.walk_check_id
    where k.walk_id = v_walk and not w.carried and w.spot_id || ':' || k.check_key = x)), v_walk);
  -- An item this walk no longer tags, but another does, keeps only what that one found.
  perform public.refresh_walk_items(v_was);
  return v_walk;
end $$;
revoke execute on function public.save_bay_walk from public, anon;
grant execute on function public.save_bay_walk to authenticated;

-- Deletes a walk of either form. What only it marked goes, what it found fixed opens again, and that
-- day's bay view marks go with the last walk of the day. A walk done bay by bay speaks only for the bays
-- it looked at, so unlike delete_walk this never takes a later OK as an answer for the whole aisle.
create function public.delete_bay_walk(p_walk uuid, p_zone text) returns void
language plpgsql set search_path = '' as $$
declare v_aisle uuid; v_on date; v_at timestamptz; v_spots uuid[]; v_marks text[]; v_gone jsonb;
begin
  select aisle_id, walked_on into v_aisle, v_on from public.walks where id = p_walk;
  if not found then raise exception 'Walk not found'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_aisle::text || ':' || v_on::text, 0));
  select created_at into v_at from public.walks where id = p_walk for update;
  if not found then raise exception 'Walk not found'; end if;
  select coalesce(array_agg(id), '{}') into v_spots from public.spots where aisle_id = v_aisle;

  -- Drop open items this walk marked, unless another walk marked or carried the same one.
  delete from public.flags f using public.walk_checks c, public.walk_check_spots s
  where c.walk_id = p_walk and s.walk_check_id = c.id and not s.carried
    and f.spot_id = s.spot_id and f.place = 'walk:' || c.check_key and f.fixed_at is null
    and not public.walk_item_stands(f.spot_id, c.check_key, p_walk);

  -- What this walk closed: a later walk that found the same thing fixed keeps it closed.
  update public.flags f set fixed_at = later.at
  from (
    select g.id, min(x.created_at) as at from public.flags g join public.walks x on x.aisle_id = v_aisle and x.created_at > v_at
    where g.fixed_by = 'walk' and g.fixed_at = v_at and g.spot_id = any (v_spots) and (
      exists (select 1 from public.walk_spots s where s.walk_id = x.id and s.spot_id = g.spot_id)
      or (not x.by_bay
        and exists (select 1 from public.walk_checks k where k.walk_id = x.id
          and g.place = 'walk:' || k.check_key and k.status in ('ok', 'na'))))
    group by g.id
  ) later where later.id = f.id;
  -- The rest opens again, unless the same thing is open already or no walk that marked it is left.
  update public.flags f set fixed_at = null, fixed_by = null
  where f.fixed_by = 'walk' and f.fixed_at = v_at and f.spot_id = any (v_spots) and f.place <> 'audit:tags'
    and not exists (select 1 from public.flags o where o.spot_id = f.spot_id and o.place = f.place and o.fixed_at is null)
    and (f.place not like 'walk:%' or exists (
      select 1 from public.walk_check_spots w
      join public.walk_checks k on k.id = w.walk_check_id join public.walks x on x.id = k.walk_id
      where w.spot_id = f.spot_id and f.place = 'walk:' || k.check_key and x.id <> p_walk and x.created_at < v_at));

  select coalesce(array_agg(w.spot_id || ':' || k.check_key), '{}') into v_marks
  from public.walk_check_spots w join public.walk_checks k on k.id = w.walk_check_id where k.walk_id = p_walk and not w.carried;
  delete from public.walks where id = p_walk;
  perform public.pass_on_marks(v_marks, p_walk);
  -- An item other walks marked too keeps only what they found.
  perform public.refresh_walk_items(v_marks);

  -- Another walk of this aisle on the same day still owns that day's marks.
  if exists (select 1 from public.walks where aisle_id = v_aisle and walked_on = v_on) then return; end if;
  with gone as (
    delete from public.flags f
    where f.spot_id = any (v_spots) and f.place ~ '^(shelf|strip|stack):' and (f.created_at at time zone p_zone)::date = v_on
    returning f.spot_id, f.absorbed, f.fixed_at
  )
  select coalesce(jsonb_agg(jsonb_build_object('spot', spot_id, 'absorbed', absorbed)) filter (where fixed_at is null), '[]') into v_gone from gone;
  -- What such marks had taken over from walks still there goes back to them.
  perform public.give_back((g->>'spot')::uuid, g->'absorbed') from jsonb_array_elements(v_gone) g;
end $$;
revoke execute on function public.delete_bay_walk from public, anon;
grant execute on function public.delete_bay_walk to authenticated;
