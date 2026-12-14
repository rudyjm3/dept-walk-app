-- Walks saved on the tablet can be sent more than once (a reply can get lost), so
-- each carries its own id and is only ever stored once.
alter table public.walks add column client_id uuid unique;

create function public.save_walk_once(p_client uuid, p_aisle uuid, p_on date, p_checks jsonb)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare v_id uuid;
begin
  select id into v_id from public.walks where client_id = p_client;
  if found then return v_id; end if;
  v_id := public.save_walk(p_aisle, p_on, p_checks);
  update public.walks set client_id = p_client where id = v_id;
  return v_id;
end $$;

revoke execute on function public.save_walk_once from public, anon;
grant execute on function public.save_walk_once to authenticated;
