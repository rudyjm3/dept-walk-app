-- The map for associates: they can see every aisle of the departments they work in, and mark
-- done or out of stock on any bay there, not only their own and supported aisles. Their name is
-- kept on what they complete, as before. No table or data changes; the app in use keeps working.

-- The departments they are listed in, and those of their aisles. With neither, all of their supervisor's.
create function public.associate_departments(p_associate uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  with theirs as (
    select a.department_id as id from public.associate_aisles(p_associate) m
    join public.aisles a on a.id = m.aisle_id
    union
    select x.department_id from public.department_associates x where x.associate_id = p_associate)
  select id from theirs
  union all
  select d.id from public.departments d
  join public.associate_logins l on l.owner_id = d.owner_id and l.associate_id = p_associate
  where not exists (select 1 from theirs) $$;

-- A bay or cap they may open: in one of those departments and not another department's.
create function public.associate_can_reach(p_associate uuid, p_spot uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.spots s
    join public.aisles a on a.id = s.aisle_id and a.active
    join public.associate_logins l on l.owner_id = s.owner_id and l.associate_id = p_associate
    where s.id = p_spot and s.active and s.other_department = ''
      and a.department_id in (select public.associate_departments(p_associate))) $$;

-- Done, Undo, No stock, on-hands and pack down all find their item through this.
create or replace function public.associate_flag(p_associate uuid, p_flag uuid) returns public.flags
language sql security definer set search_path = '' as $$
  select f from public.flags f
  where f.id = p_flag and f.place <> 'audit:tags' and public.associate_can_reach(p_associate, f.spot_id)
  for update of f $$;

create or replace function public.associate_undo(p_token text, p_flag uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare l public.associate_logins := public.associate_of(p_token); f public.flags; v_spot uuid;
begin
  f := public.associate_flag(l.associate_id, p_flag);
  if f.id is null or f.fixed_at is null or f.fixed_by_associate is distinct from l.associate_id then return 'gone'; end if;
  if exists (select 1 from public.onhands_changes c where c.flag_id = f.id and c.status = 'ok' and c.was is not null) then
    return 'gone';
  end if;
  -- A clip strip or wing stack may have been moved since.
  v_spot := f.spot_id;
  if f.place like 'strip:%' then
    select spot_id into v_spot from public.clip_strips where id = split_part(f.place, ':', 2)::uuid and active;
  elsif f.place like 'stack:%' then
    select spot_id into v_spot from public.wing_stacks where id = split_part(f.place, ':', 2)::uuid and active;
  end if;
  if v_spot is null or not public.associate_can_reach(l.associate_id, v_spot) then return 'gone'; end if;
  begin
    update public.flags set fixed_at = null, fixed_by = null, spot_id = v_spot where id = f.id;
  exception when unique_violation then return 'taken';
  end;
  return 'ok';
end $$;

-- Everything the department and aisle maps draw. Open items carry only what marks a bay.
create function public.associate_map(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare l public.associate_logins := public.associate_of(p_token); v_departments uuid[]; v_spots uuid[];
begin
  select coalesce(array_agg(d), '{}') into v_departments from public.associate_departments(l.associate_id) d;
  select coalesce(array_agg(s.id), '{}') into v_spots from public.spots s
  join public.aisles a on a.id = s.aisle_id and a.active
  where s.active and s.owner_id = l.owner_id and a.department_id = any (v_departments);
  return jsonb_build_object(
    'departments', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'number', d.number, 'name', d.name) order by d.number), '[]')
      from public.departments d where d.id = any (v_departments)),
    'mine', (select coalesce(jsonb_agg(jsonb_build_object('aisle_id', m.aisle_id, 'role', m.role)), '[]')
      from public.associate_aisles(l.associate_id) m),
    'aisles', (select coalesce(jsonb_agg((to_jsonb(a) - 'owner_id' - 'note') || jsonb_build_object('spots', (
        select coalesce(jsonb_agg(to_jsonb(s) - 'owner_id'), '[]') from public.spots s
        where s.aisle_id = a.id and s.id = any (v_spots)))), '[]')
      from public.aisles a where a.active and a.owner_id = l.owner_id and a.department_id = any (v_departments)),
    'strips', (select coalesce(jsonb_agg(to_jsonb(c) - 'owner_id' order by c.id), '[]')
      from public.clip_strips c where c.active and c.spot_id = any (v_spots)),
    'stacks', (select coalesce(jsonb_agg((to_jsonb(w) - 'owner_id') || jsonb_build_object('wing_stack_skus', (
        select coalesce(jsonb_agg(jsonb_build_object('sku', k.sku, 'description', k.description,
          'other_department', k.other_department)), '[]')
        from public.wing_stack_skus k where k.wing_stack_id = w.id)) order by w.id), '[]')
      from public.wing_stacks w where w.active and w.spot_id = any (v_spots)),
    'types', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'color', t.color)), '[]')
      from public.wing_stack_types t where t.owner_id = l.owner_id),
    'flags', (select coalesce(jsonb_agg(jsonb_build_object('spot_id', f.spot_id, 'place', f.place, 'issues', f.issues)), '[]')
      from public.flags f
      where f.fixed_at is null and f.place <> 'audit:tags' and f.spot_id = any (v_spots)
        and exists (select 1 from public.spots s where s.id = f.spot_id and s.other_department = '')));
end $$;

-- One bay or cap with what is on it and what needs fixing there. p_since is the start of the work week.
create function public.associate_bay_view(p_token text, p_spot uuid, p_since timestamptz) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare l public.associate_logins := public.associate_of(p_token);
begin
  if not public.associate_can_reach(l.associate_id, p_spot) then return null; end if;
  return (select jsonb_build_object(
      'spot', jsonb_build_object('id', s.id, 'kind', s.kind, 'num', s.num,
        'overhead_shelves', s.overhead_shelves, 'selling_shelves', s.selling_shelves,
        'aisle', a.label, 'aisle_id', a.id),
      'role', (select m.role from public.associate_aisles(l.associate_id) m where m.aisle_id = a.id limit 1),
      'strips', (select coalesce(jsonb_agg(to_jsonb(c) - 'owner_id' order by c.id), '[]')
        from public.clip_strips c where c.spot_id = s.id and c.active),
      'stacks', (select coalesce(jsonb_agg((to_jsonb(w) - 'owner_id') || jsonb_build_object('wing_stack_skus', (
          select coalesce(jsonb_agg(jsonb_build_object('sku', k.sku, 'description', k.description,
            'other_department', k.other_department)), '[]')
          from public.wing_stack_skus k where k.wing_stack_id = w.id)) order by w.id), '[]')
        from public.wing_stacks w where w.spot_id = s.id and w.active),
      'types', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'color', t.color)), '[]')
        from public.wing_stack_types t where t.owner_id = l.owner_id),
      'flags', (select coalesce(jsonb_agg(public.associate_flag_json(f) order by f.created_at), '[]')
        from public.flags f
        where f.spot_id = s.id and f.place <> 'audit:tags' and (f.fixed_at is null or f.fixed_at >= p_since)))
    from public.spots s join public.aisles a on a.id = s.aisle_id where s.id = p_spot);
end $$;

-- Which bay an item is on, for opening its No stock page from any aisle.
create function public.associate_flag_spot(p_token text, p_flag uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare l public.associate_logins := public.associate_of(p_token);
begin
  return (select f.spot_id from public.flags f
    where f.id = p_flag and f.place <> 'audit:tags' and public.associate_can_reach(l.associate_id, f.spot_id));
end $$;

revoke execute on function public.associate_departments(uuid) from public, anon, authenticated;
revoke execute on function public.associate_can_reach(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.associate_map(text) from public;
revoke execute on function public.associate_bay_view(text, uuid, timestamptz) from public;
revoke execute on function public.associate_flag_spot(text, uuid) from public;
grant execute on function public.associate_map(text) to anon, authenticated;
grant execute on function public.associate_bay_view(text, uuid, timestamptz) to anon, authenticated;
grant execute on function public.associate_flag_spot(text, uuid) to anon, authenticated;
