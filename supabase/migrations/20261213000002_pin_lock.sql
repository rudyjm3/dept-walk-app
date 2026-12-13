-- Quick-unlock PIN. The password signs a device in; after that the app can be
-- locked and reopened with a 4-digit PIN. While a sign-in is locked the database
-- returns nothing to it, and 5 wrong PINs lock it for good (use the password).
create extension if not exists pgcrypto with schema extensions;

-- No policies or grants: these two tables are only reachable through the functions below.
create table public.user_pins (
  owner_id uuid primary key references auth.users on delete cascade,
  pin_hash text not null
);
create table public.session_locks (
  session_id uuid primary key,
  owner_id uuid not null references auth.users on delete cascade,
  failed int not null default 0
);
alter table public.user_pins enable row level security;
alter table public.session_locks enable row level security;
revoke all on public.user_pins, public.session_locks from anon, authenticated;

create function public.current_session() returns uuid
language sql stable set search_path = '' as $$
  select nullif(auth.jwt() ->> 'session_id', '')::uuid $$;

create function public.session_locked() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.session_locks
    where session_id = public.current_session() and owner_id = auth.uid()) $$;

create function public.has_pin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_pins where owner_id = auth.uid()) $$;

create function public.set_pin(p_pin text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or public.session_locked() then raise exception 'Unlock first'; end if;
  if p_pin !~ '^[0-9]{4}$' then raise exception 'The PIN must be 4 digits'; end if;
  insert into public.user_pins (owner_id, pin_hash)
  values (auth.uid(), extensions.crypt(p_pin, extensions.gen_salt('bf')))
  on conflict (owner_id) do update set pin_hash = excluded.pin_hash;
end $$;

create function public.remove_pin() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or public.session_locked() then raise exception 'Unlock first'; end if;
  delete from public.user_pins where owner_id = auth.uid();
end $$;

create function public.lock_session() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.has_pin() and public.current_session() is not null then
    insert into public.session_locks (session_id, owner_id)
    values (public.current_session(), auth.uid()) on conflict do nothing;
  end if;
end $$;

-- Returns 'ok', 'wrong' or 'password_required'. Wrong tries are counted per
-- sign-in and survive a later lock.
create function public.unlock_session(p_pin text) returns text
language plpgsql security definer set search_path = '' as $$
declare v_failed int; v_hash text;
begin
  select failed into v_failed from public.session_locks
  where session_id = public.current_session() and owner_id = auth.uid() for update;
  if not found then return 'ok'; end if;
  if v_failed >= 5 then return 'password_required'; end if;
  select pin_hash into v_hash from public.user_pins where owner_id = auth.uid();
  if v_hash is not null and extensions.crypt(p_pin, v_hash) = v_hash then
    delete from public.session_locks where session_id = public.current_session();
    return 'ok';
  end if;
  update public.session_locks set failed = failed + 1
  where session_id = public.current_session();
  return case when v_failed + 1 >= 5 then 'password_required' else 'wrong' end;
end $$;

-- Called on each page request: locks first if the app sat idle, then reports.
create function public.check_lock(p_idle boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if p_idle then perform public.lock_session(); end if;
  return public.session_locked();
end $$;

do $$
declare t text;
begin
  foreach t in array array['departments','associates','department_associates','aisles',
    'spots','assignments','walks','walk_checks','walk_check_spots']
  loop
    execute format('create policy not_while_locked on public.%I as restrictive for all
      to authenticated using (not public.session_locked()) with check (not public.session_locked())', t);
  end loop;
end $$;

revoke execute on function public.current_session, public.session_locked, public.has_pin,
  public.set_pin, public.remove_pin, public.lock_session, public.unlock_session,
  public.check_lock from public, anon;
grant execute on function public.current_session, public.session_locked, public.has_pin,
  public.set_pin, public.remove_pin, public.lock_session, public.unlock_session,
  public.check_lock to authenticated;
