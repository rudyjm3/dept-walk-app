-- One walk, however it was marked: deleting it also removes what was marked in bay
-- view in that aisle that day. A new function, so the live delete_walk keeps working.
create function public.delete_walk_day(p_walk uuid, p_zone text)
returns void language plpgsql security invoker set search_path = '' as $$
declare v_aisle uuid; v_on date;
begin
  select aisle_id, walked_on into v_aisle, v_on from public.walks where id = p_walk;
  perform public.delete_walk(p_walk);  -- raises if the walk is gone

  -- Another walk of this aisle on the same day still owns that day's marks.
  if exists (select 1 from public.walks where aisle_id = v_aisle and walked_on = v_on) then return; end if;

  delete from public.flags f using public.spots s
  where s.id = f.spot_id and s.aisle_id = v_aisle and f.place ~ '^(shelf|strip|stack):'
    and (f.created_at at time zone p_zone)::date = v_on;
end $$;

revoke execute on function public.delete_walk_day from public, anon;
grant execute on function public.delete_walk_day to authenticated;
