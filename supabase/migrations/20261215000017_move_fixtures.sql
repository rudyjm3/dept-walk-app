-- Two clip strips on a post, or two wing stacks in a bay, are allowed (a moved one can land on
-- another); the app shows a warning for the bay instead.
drop index public.one_strip_per_post;
drop index public.one_stack_per_bay;

-- save_wing_stack can now update a particular stack. The id is last and optional, so the
-- app that is running now, which does not send it, keeps working.
drop function public.save_wing_stack(uuid, uuid, int, text, date, date, jsonb, text);
create function public.save_wing_stack(
  p_spot uuid, p_type uuid, p_code int, p_location text, p_start date, p_end date, p_skus jsonb,
  p_side text default null, p_id uuid default null
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare v_id uuid;
begin
  if p_id is not null then
    select id into v_id from public.wing_stacks where id = p_id and spot_id = p_spot and active;
  else
    select id into v_id from public.wing_stacks where spot_id = p_spot and active order by id limit 1;
  end if;
  if v_id is null then
    insert into public.wing_stacks (spot_id, type_id, map_code, location, start_date, end_date, side)
    values (p_spot, p_type, p_code, p_location, p_start, p_end, coalesce(p_side, 'left')) returning id into v_id;
  else
    update public.wing_stacks set type_id = p_type, map_code = p_code, location = p_location,
      start_date = p_start, end_date = p_end, side = coalesce(p_side, side) where id = v_id;
  end if;
  delete from public.wing_stack_skus where wing_stack_id = v_id;
  insert into public.wing_stack_skus (wing_stack_id, sku, description, other_department)
  select v_id, x->>'sku', coalesce(x->>'description', ''), coalesce(x->>'other_department', '')
  from jsonb_array_elements(p_skus) x;
  return v_id;
end $$;
revoke execute on function public.save_wing_stack from public, anon;
grant execute on function public.save_wing_stack to authenticated;

-- Moves a clip strip or wing stack to another bay of the same department, with its open flags.
-- A stack needs a bay; a strip can also go on an end cap. The post or side is kept unless one is given.
create function public.move_fixture(p_kind text, p_id uuid, p_spot uuid, p_side text default null)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare v_from uuid;
begin
  if p_side is not null and p_side not in ('left', 'right') then raise exception 'side'; end if;
  if p_kind = 'strip' then select spot_id into v_from from public.clip_strips where id = p_id and active;
  elsif p_kind = 'stack' then select spot_id into v_from from public.wing_stacks where id = p_id and active;
  else raise exception 'kind'; end if;
  if v_from is null then raise exception 'not found'; end if;
  if not exists (
    select 1 from public.spots a join public.aisles aa on aa.id = a.aisle_id,
                  public.spots b join public.aisles bb on bb.id = b.aisle_id
    where a.id = v_from and b.id = p_spot and b.active and aa.department_id = bb.department_id
      and (b.kind = 'bay' or (p_kind = 'strip' and b.kind = 'end_cap'))
  ) then raise exception 'That spot is not in the same department.'; end if;
  if p_kind = 'strip' then
    update public.clip_strips set spot_id = p_spot, post = coalesce(p_side, post) where id = p_id;
  else
    update public.wing_stacks set spot_id = p_spot, side = coalesce(p_side, side) where id = p_id;
  end if;
  update public.flags set spot_id = p_spot where place = p_kind || ':' || p_id and fixed_at is null;
  return p_spot;
end $$;
revoke execute on function public.move_fixture from public, anon;
grant execute on function public.move_fixture to authenticated;
