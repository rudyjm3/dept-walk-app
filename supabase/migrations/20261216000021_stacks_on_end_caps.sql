-- A wing stack can also be moved to an end cap, as a clip strip already can. Same signature,
-- so the app that is running now keeps working.
create or replace function public.move_fixture(p_kind text, p_id uuid, p_spot uuid, p_side text default null)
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
      and b.kind in ('bay', 'end_cap')
  ) then raise exception 'That spot is not in the same department.'; end if;
  if p_kind = 'strip' then
    update public.clip_strips set spot_id = p_spot, post = coalesce(p_side, post) where id = p_id;
  else
    update public.wing_stacks set spot_id = p_spot, side = coalesce(p_side, side) where id = p_id;
  end if;
  update public.flags set spot_id = p_spot where place = p_kind || ':' || p_id and fixed_at is null;
  return p_spot;
end $$;
