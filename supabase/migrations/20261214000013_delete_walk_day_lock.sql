-- Review fix: two walks of the same day deleted at once must not both leave that
-- day's marks behind, so deletes of one aisle and day take turns.
create or replace function public.delete_walk_day(p_walk uuid, p_zone text)
returns void language plpgsql security invoker set search_path = '' as $$
declare v_aisle uuid; v_on date;
begin
  select aisle_id, walked_on into v_aisle, v_on from public.walks where id = p_walk;
  perform pg_advisory_xact_lock(hashtextextended(v_aisle::text || ':' || v_on::text, 0));
  perform public.delete_walk(p_walk);  -- raises if the walk is gone

  -- Another walk of this aisle on the same day still owns that day's marks.
  if exists (select 1 from public.walks where aisle_id = v_aisle and walked_on = v_on) then return; end if;

  delete from public.flags f using public.spots s
  where s.id = f.spot_id and s.aisle_id = v_aisle and f.place ~ '^(shelf|strip|stack):'
    and (f.created_at at time zone p_zone)::date = v_on;
end $$;
