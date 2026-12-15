-- A details form that was opened before its wing stack was moved must not create a second stack
-- in the old bay: an id that no longer matches an active stack in that bay is rejected.
create or replace function public.save_wing_stack(
  p_spot uuid, p_type uuid, p_code int, p_location text, p_start date, p_end date, p_skus jsonb,
  p_side text default null, p_id uuid default null
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare v_id uuid;
begin
  if p_id is not null then
    select id into v_id from public.wing_stacks where id = p_id and spot_id = p_spot and active;
    if v_id is null then raise exception 'This wing stack was changed or moved. Reopen it and try again.'; end if;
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
