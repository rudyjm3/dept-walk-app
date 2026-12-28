-- A clip strip holds everything a wing stack does: a type, a location in the system, dates and several
-- products. The first product stays in sku, item and other_department, so the app running now keeps
-- working; any more are in more_skus as [{sku, description, other_department}].
alter table public.clip_strips
  add column type_id uuid,
  add column location text not null default 'none' check (location in ('home', 'secondary', 'none')),
  add column start_date date,
  add column end_date date,
  add column more_skus jsonb not null default '[]' check (jsonb_typeof(more_skus) = 'array'),
  add constraint clip_strips_dates_check check (end_date >= start_date),
  add constraint clip_strips_type_id_owner_id_fkey foreign key (type_id, owner_id)
    references public.wing_stack_types (id, owner_id) on delete restrict;

-- Saves a new or changed clip strip or wing stack, moving it if the form names another place. Returns its
-- id, or null, with nothing saved, when it would join another of its kind on that post and p_confirm is
-- false. One that already shares its post is not asked about again.
create function public.save_fixture(
  p_kind text, p_id uuid, p_from uuid, p_to uuid, p_side text, p_type uuid, p_code int, p_location text,
  p_start date, p_end date, p_skus jsonb, p_confirm boolean
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare v_id uuid := p_id; v_spot uuid; v_side text; v_taken boolean; v_mapped boolean;
begin
  if p_kind not in ('strip', 'stack') then raise exception 'kind'; end if;
  if p_side not in ('left', 'right') then raise exception 'side'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_kind || ':' || p_to, 0));
  if p_id is not null then
    if p_kind = 'strip' then
      select spot_id, post into v_spot, v_side from public.clip_strips where id = p_id and active for update;
    else
      select spot_id, side into v_spot, v_side from public.wing_stacks where id = p_id and active for update;
    end if;
    if v_spot is distinct from p_from then raise exception 'changed or moved'; end if;
  end if;
  if not exists (
    select 1 from public.spots a join public.aisles aa on aa.id = a.aisle_id,
                  public.spots b join public.aisles bb on bb.id = b.aisle_id
    where a.id = p_from and b.id = p_to and b.active and b.other_department = ''
      -- One already on a side cap can be changed there, or moved off it.
      and (b.kind in ('bay', 'end_cap') or b.id = v_spot) and aa.department_id = bb.department_id
  ) then raise exception 'That spot is not in the same department.'; end if;

  if p_kind = 'strip' then
    v_taken := exists (select 1 from public.clip_strips where spot_id = p_to and post = p_side and active and id is distinct from p_id);
  else
    v_taken := exists (select 1 from public.wing_stacks where spot_id = p_to and side = p_side and active and id is distinct from p_id);
  end if;
  if v_taken and not p_confirm and (p_id is null or v_spot <> p_to or v_side <> p_side) then return null; end if;

  if p_kind = 'strip' then
    if p_id is null then
      insert into public.clip_strips (spot_id, post) values (p_to, p_side) returning id into v_id;
    end if;
    select name ilike 'CMAP%' into v_mapped from public.wing_stack_types where id = p_type;
    update public.clip_strips set
      post = p_side, type_id = p_type, mapped = coalesce(v_mapped, mapped), cs_number = p_code,
      location = p_location, start_date = p_start, end_date = p_end,
      sku = coalesce(p_skus->0->>'sku', ''), item = coalesce(p_skus->0->>'description', ''),
      other_department = coalesce(p_skus->0->>'other_department', ''), more_skus = p_skus - 0
    where id = v_id;
  else
    if p_id is null then
      insert into public.wing_stacks (spot_id, side) values (p_to, p_side) returning id into v_id;
    end if;
    update public.wing_stacks set side = p_side, type_id = p_type, map_code = p_code, location = p_location,
      start_date = p_start, end_date = p_end where id = v_id;
    delete from public.wing_stack_skus where wing_stack_id = v_id;
    insert into public.wing_stack_skus (wing_stack_id, sku, description, other_department)
    select v_id, x->>'sku', coalesce(x->>'description', ''), coalesce(x->>'other_department', '')
    from jsonb_array_elements(p_skus) x;
  end if;
  if p_id is not null and v_spot <> p_to then perform public.move_fixture(p_kind, p_id, p_to, p_side); end if;
  return v_id;
end $$;
revoke execute on function public.save_fixture from public, anon;
grant execute on function public.save_fixture to authenticated;
