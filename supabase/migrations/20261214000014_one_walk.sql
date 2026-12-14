-- Review fixes: one walk per aisle per day even when two saves arrive together, and a
-- form's answers and its resend id are stored in one step. Both take the same
-- aisle-and-day lock as delete_walk_day.

-- Bay view: start that day's walk if the aisle has none.
create function public.start_day_walk(p_spot uuid, p_day date)
returns void language plpgsql security invoker set search_path = '' as $$
declare v_aisle uuid;
begin
  select aisle_id into v_aisle from public.spots where id = p_spot;
  if not found then return; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_aisle::text || ':' || p_day::text, 0));
  insert into public.walks (aisle_id, walked_on)
  select v_aisle, p_day
  where not exists (select 1 from public.walks where aisle_id = v_aisle and walked_on = p_day);
end $$;

-- Walk form: fill in the walk bay view started, or save a new one.
create function public.save_day_walk(p_client uuid, p_aisle uuid, p_on date, p_checks jsonb, p_at timestamptz)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare v_id uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_aisle::text || ':' || p_on::text, 0));
  select id into v_id from public.walks where client_id = p_client;
  if found then return v_id; end if;

  select w.id into v_id from public.walks w
  where w.aisle_id = p_aisle and w.walked_on = p_on
  order by w.created_at desc limit 1;
  if v_id is null or exists (
    select 1 from public.walk_checks c where c.walk_id = v_id and c.status <> 'not_checked') then
    return public.save_walk_once(p_client, p_aisle, p_on, p_checks, p_at);
  end if;

  perform public.update_walk(v_id, p_checks);
  update public.walks set client_id = p_client where id = v_id;
  return v_id;
end $$;

revoke execute on function public.start_day_walk, public.save_day_walk from public, anon;
grant execute on function public.start_day_walk, public.save_day_walk to authenticated;
