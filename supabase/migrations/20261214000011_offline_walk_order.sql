-- Review fixes for offline walks: a walk that arrives late takes its place by the time
-- it was walked and never overrides newer answers, and two sends at once store one walk.
drop function public.save_walk_once(uuid, uuid, date, jsonb);

-- p_at is null for a walk sent straight away.
create function public.save_walk_once(p_client uuid, p_aisle uuid, p_on date, p_checks jsonb, p_at timestamptz)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare v_id uuid;
begin
  -- A second send of the same walk waits here, then finds the first.
  perform pg_advisory_xact_lock(hashtextextended(p_client::text, 0));
  select id into v_id from public.walks where client_id = p_client;
  if found then return v_id; end if;

  if p_at is null then
    v_id := public.save_walk(p_aisle, p_on, p_checks);
    update public.walks set client_id = p_client where id = v_id;
    return v_id;
  end if;

  insert into public.walks (aisle_id, walked_on, created_at, client_id)
  values (p_aisle, p_on, least(p_at, now()), p_client) returning id into v_id;
  -- update_walk applies answers only where no later walk has answered.
  perform public.update_walk(v_id, p_checks);

  -- Bays marked done by hand after the walk stay done.
  delete from public.flags f
  using public.walk_checks c, public.walk_check_spots s
  where c.walk_id = v_id and s.walk_check_id = c.id
    and f.spot_id = s.spot_id and f.place = 'walk:' || c.check_key and f.fixed_at is null
    and exists (select 1 from public.flags d
      where d.spot_id = f.spot_id and d.place = f.place
        and d.fixed_by is distinct from 'walk' and d.fixed_at > p_at)
    and not exists (
      select 1 from public.walk_checks k join public.walks x on x.id = k.walk_id
      where x.aisle_id = p_aisle and x.created_at > p_at
        and k.check_key = c.check_key and k.status <> 'not_checked');
  return v_id;
end $$;

revoke execute on function public.save_walk_once from public, anon;
grant execute on function public.save_walk_once to authenticated;
