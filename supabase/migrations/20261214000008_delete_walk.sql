-- Deletes a walk and undoes what it did to the open-items list.
create function public.delete_walk(p_walk uuid)
returns void language plpgsql security invoker set search_path = '' as $$
declare v_aisle uuid; v_at timestamptz;
begin
  select aisle_id, created_at into v_aisle, v_at from public.walks where id = p_walk;
  if not found then raise exception 'Walk not found'; end if;

  -- Drop open items this walk marked, unless another walk's mark still stands
  -- (no later OK or N/A answer for that check).
  delete from public.flags f
  using public.walk_checks c, public.walk_check_spots s
  where c.walk_id = p_walk and s.walk_check_id = c.id
    and f.spot_id = s.spot_id and f.place = 'walk:' || c.check_key and f.fixed_at is null
    and not exists (
      select 1 from public.walk_check_spots w
      join public.walk_checks k on k.id = w.walk_check_id
      join public.walks x on x.id = k.walk_id
      where w.spot_id = f.spot_id and k.check_key = c.check_key and x.id <> p_walk
        and not exists (
          select 1 from public.walk_checks ok join public.walks y on y.id = ok.walk_id
          where y.aisle_id = v_aisle and y.id <> p_walk and y.created_at > x.created_at
            and ok.check_key = c.check_key and ok.status in ('ok', 'na')));

  -- Reopen what this walk closed by answering OK or N/A, unless a later walk did too.
  update public.flags f set fixed_at = null, fixed_by = null
  from public.walk_checks c
  where c.walk_id = p_walk and c.status in ('ok', 'na')
    and f.fixed_by = 'walk' and f.fixed_at = v_at and f.place = 'walk:' || c.check_key
    and f.spot_id in (select id from public.spots where aisle_id = v_aisle)
    and not exists (
      select 1 from public.walk_checks k join public.walks x on x.id = k.walk_id
      where x.aisle_id = v_aisle and x.created_at > v_at
        and k.check_key = c.check_key and k.status in ('ok', 'na'))
    and not exists (select 1 from public.flags o
      where o.spot_id = f.spot_id and o.place = f.place and o.fixed_at is null)
    -- only if an earlier walk that marked it still exists
    and exists (
      select 1 from public.walk_check_spots w
      join public.walk_checks k on k.id = w.walk_check_id
      join public.walks x on x.id = k.walk_id
      where w.spot_id = f.spot_id and k.check_key = c.check_key and x.id <> p_walk and x.created_at < v_at);

  delete from public.walks where id = p_walk;
end $$;

revoke execute on function public.delete_walk from public, anon;
grant execute on function public.delete_walk to authenticated;
