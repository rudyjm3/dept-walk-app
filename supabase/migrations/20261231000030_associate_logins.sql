-- Associate logins: LDAP and a 4-digit PIN, for a view limited to their own aisles.
--
-- Associates are not Supabase users and get no access to any table. The browser holds a
-- random token, and everything an associate can read or change goes through the functions
-- below, each of which works out who is asking from that token and checks the aisle.
-- The owner's row-level security is unchanged. Everything here only adds to the database.

create table public.associate_logins (
  associate_id uuid primary key,
  owner_id uuid not null,
  ldap text not null unique check (ldap ~ '^[a-z0-9._-]{2,32}$'),
  pin_hash text not null,
  -- Set by the supervisor, and to be replaced by the associate at the next sign-in.
  temporary boolean not null default true,
  failed int not null default 0,
  foreign key (associate_id, owner_id) references public.associates (id, owner_id) on delete cascade
);

create table public.associate_sessions (
  token_hash bytea primary key,
  associate_id uuid not null references public.associate_logins on delete cascade,
  own_device boolean not null,
  expires_at timestamptz not null
);

-- No policies or grants: only reachable through functions.
alter table public.associate_logins enable row level security;
alter table public.associate_sessions enable row level security;
revoke all on public.associate_logins, public.associate_sessions from anon, authenticated;

-- What an associate says about something out of stock, and who completed an item.
alter table public.flags add column stock_due date;
alter table public.flags add column stock_no_due boolean not null default false;
alter table public.flags add column stock_comment text not null default '' check (length(stock_comment) <= 500);
alter table public.flags add column fixed_by_associate uuid references public.associates on delete set null;

create function public.keep_completer_in_step() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if new.fixed_at is null or new.fixed_by is distinct from 'associate' then
    new.fixed_by_associate := null;
  end if;
  return new;
end $$;
create trigger flags_completer before insert or update on public.flags
for each row execute function public.keep_completer_in_step();

-- Someone made inactive loses their login.
create function public.drop_inactive_login() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.associate_logins where associate_id = new.id;
  return new;
end $$;
create trigger associates_drop_login after update of active on public.associates
for each row when (not new.active) execute function public.drop_inactive_login();

---------------------------------------------------------------------------
-- The supervisor's side.

create function public.require_owner() returns uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or public.session_locked() then raise exception 'Unlock first'; end if;
  return auth.uid();
end $$;

create function public.associate_login_list()
returns table (associate_id uuid, ldap text, temporary boolean, locked boolean)
language sql stable security definer set search_path = '' as $$
  select l.associate_id, l.ldap, l.temporary, l.failed >= 5
  from public.associate_logins l where l.owner_id = public.require_owner() $$;

-- Adds a login, or gives an existing one a new LDAP or temporary PIN. Signs them out.
-- Returns 'ok' or 'taken'.
create function public.save_associate_login(p_associate uuid, p_ldap text, p_pin text) returns text
language plpgsql security definer set search_path = '' as $$
declare v_owner uuid := public.require_owner(); v_ldap text := lower(btrim(p_ldap));
begin
  if not exists (select 1 from public.associates where id = p_associate and owner_id = v_owner and active) then
    raise exception 'No such associate';
  end if;
  if p_pin !~ '^[0-9]{4}$' then raise exception 'The PIN must be 4 digits'; end if;
  if exists (select 1 from public.associate_logins where ldap = v_ldap and associate_id <> p_associate) then
    return 'taken';
  end if;
  insert into public.associate_logins (associate_id, owner_id, ldap, pin_hash)
  values (p_associate, v_owner, v_ldap, extensions.crypt(p_pin, extensions.gen_salt('bf')))
  on conflict (associate_id) do update
    set ldap = excluded.ldap, pin_hash = excluded.pin_hash, temporary = true, failed = 0;
  delete from public.associate_sessions where associate_id = p_associate;
  return 'ok';
end $$;

create function public.unlock_associate_login(p_associate uuid) returns void
language sql security definer set search_path = '' as $$
  update public.associate_logins set failed = 0
  where associate_id = p_associate and owner_id = public.require_owner() $$;

create function public.remove_associate_login(p_associate uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.associate_logins
  where associate_id = p_associate and owner_id = public.require_owner() $$;

---------------------------------------------------------------------------
-- Signing in and out.

-- A shared device forgets someone after 5 idle minutes; their own phone after 30 idle days.
create function public.associate_session_length(p_own boolean) returns interval
language sql immutable set search_path = '' as $$
  select case when p_own then interval '30 days' else interval '5 minutes' end $$;

-- {status: 'ok', token, temporary} | {status: 'wrong'} | {status: 'locked'}
create function public.associate_login(p_ldap text, p_pin text, p_own boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare l public.associate_logins; v_token text;
begin
  select * into l from public.associate_logins where ldap = lower(btrim(p_ldap)) for update;
  if not found then
    -- Takes as long as a wrong PIN.
    perform extensions.crypt(coalesce(p_pin, ''), extensions.gen_salt('bf'));
    return jsonb_build_object('status', 'wrong');
  end if;
  if l.failed >= 5 then return jsonb_build_object('status', 'locked'); end if;
  if extensions.crypt(coalesce(p_pin, ''), l.pin_hash) <> l.pin_hash then
    update public.associate_logins set failed = failed + 1 where associate_id = l.associate_id;
    return jsonb_build_object('status', case when l.failed + 1 >= 5 then 'locked' else 'wrong' end);
  end if;
  update public.associate_logins set failed = 0 where associate_id = l.associate_id;
  delete from public.associate_sessions where expires_at < now();
  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.associate_sessions (token_hash, associate_id, own_device, expires_at)
  values (extensions.digest(v_token, 'sha256'), l.associate_id, coalesce(p_own, false),
    now() + public.associate_session_length(coalesce(p_own, false)));
  return jsonb_build_object('status', 'ok', 'token', v_token, 'temporary', l.temporary);
end $$;

-- Who a token belongs to, keeping the session alive. Raises 'associate_signed_out'.
-- A temporary PIN allows nothing but choosing a new one.
create function public.associate_of(p_token text, p_temporary_ok boolean default false)
returns public.associate_logins
language plpgsql security definer set search_path = '' as $$
declare l public.associate_logins; s public.associate_sessions;
begin
  select * into s from public.associate_sessions
  where token_hash = extensions.digest(coalesce(p_token, ''), 'sha256') and expires_at > now();
  if not found then raise exception 'associate_signed_out'; end if;
  select x.* into l from public.associate_logins x
  join public.associates a on a.id = x.associate_id and a.active
  where x.associate_id = s.associate_id;
  if not found then raise exception 'associate_signed_out'; end if;
  if l.temporary and not p_temporary_ok then raise exception 'associate_temporary_pin'; end if;
  update public.associate_sessions set expires_at = now() + public.associate_session_length(s.own_device)
  where token_hash = s.token_hash;
  return l;
end $$;

create function public.associate_me(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare l public.associate_logins := public.associate_of(p_token, true);
begin
  return (select jsonb_build_object('id', a.id, 'name', a.name, 'ldap', l.ldap, 'temporary', l.temporary,
      'own', (select s.own_device from public.associate_sessions s
        where s.token_hash = extensions.digest(p_token, 'sha256')))
    from public.associates a where a.id = l.associate_id);
end $$;

-- Returns 'ok' or 'same' (the temporary PIN again).
create function public.associate_change_pin(p_token text, p_pin text) returns text
language plpgsql security definer set search_path = '' as $$
declare l public.associate_logins := public.associate_of(p_token, true);
begin
  if p_pin !~ '^[0-9]{4}$' then raise exception 'The PIN must be 4 digits'; end if;
  if extensions.crypt(p_pin, l.pin_hash) = l.pin_hash then return 'same'; end if;
  update public.associate_logins set pin_hash = extensions.crypt(p_pin, extensions.gen_salt('bf')), temporary = false
  where associate_id = l.associate_id;
  delete from public.associate_sessions
  where associate_id = l.associate_id and token_hash <> extensions.digest(p_token, 'sha256');
  return 'ok';
end $$;

create function public.associate_logout(p_token text) returns void
language sql security definer set search_path = '' as $$
  delete from public.associate_sessions where token_hash = extensions.digest(coalesce(p_token, ''), 'sha256') $$;

---------------------------------------------------------------------------
-- What an associate sees.

-- The aisles that are theirs now, as main or support.
create function public.associate_aisles(p_associate uuid)
returns table (aisle_id uuid, role text)
language sql stable security definer set search_path = '' as $$
  select s.aisle_id, s.role from public.assignments s
  join public.aisles a on a.id = s.aisle_id and a.active
  where s.associate_id = p_associate and s.end_date is null $$;

create function public.associate_flag_json(f public.flags) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', f.id, 'place', f.place, 'issues', f.issues, 'note', f.note,
    'sku', f.sku, 'skus', f.skus, 'created_at', f.created_at, 'open_since', f.open_since,
    'fixed_at', f.fixed_at, 'fixed_by', f.fixed_by, 'fixed_by_associate', f.fixed_by_associate,
    'by_name', (select name from public.associates where id = f.fixed_by_associate),
    'stock_due', f.stock_due, 'stock_no_due', f.stock_no_due, 'stock_comment', f.stock_comment,
    'spots', jsonb_build_object('id', s.id, 'kind', s.kind, 'num', s.num, 'active', s.active,
      'aisles', jsonb_build_object('id', a.id, 'label', a.label)))
  from public.spots s join public.aisles a on a.id = s.aisle_id where s.id = f.spot_id $$;

-- Everything behind the home screen and the lists. p_since is the start of the work week.
create function public.associate_data(p_token text, p_since timestamptz) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare l public.associate_logins := public.associate_of(p_token); v_flags jsonb; v_spots uuid[];
begin
  select coalesce(jsonb_agg(public.associate_flag_json(f) order by f.created_at), '[]'), array_agg(f.spot_id)
  into v_flags, v_spots
  from public.flags f
  join public.spots s on s.id = f.spot_id and s.active and s.other_department = ''
  join public.associate_aisles(l.associate_id) m on m.aisle_id = s.aisle_id
  where f.place <> 'audit:tags' and (f.fixed_at is null or f.fixed_at >= p_since);

  return jsonb_build_object(
    'me', public.associate_me(p_token),
    'aisles', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', a.id, 'label', a.label, 'role', m.role,
        'department', jsonb_build_object('number', d.number, 'name', d.name),
        'main', (select p.name from public.assignments x join public.associates p on p.id = x.associate_id
          where x.aisle_id = a.id and x.role = 'main' and x.end_date is null),
        'supports', (select coalesce(jsonb_agg(p.name order by p.name), '[]')
          from public.assignments x join public.associates p on p.id = x.associate_id
          where x.aisle_id = a.id and x.role = 'support' and x.end_date is null))), '[]')
      from public.associate_aisles(l.associate_id) m
      join public.aisles a on a.id = m.aisle_id
      join public.departments d on d.id = a.department_id),
    'flags', v_flags,
    'strips', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'sku', c.sku, 'item', c.item,
        'other_department', c.other_department, 'more_skus', c.more_skus)), '[]')
      from public.clip_strips c where c.spot_id = any (v_spots)),
    'stacks', (select coalesce(jsonb_agg(jsonb_build_object('id', w.id, 'stand', w.stand,
        'wing_stack_skus', (select coalesce(jsonb_agg(jsonb_build_object('sku', k.sku, 'description', k.description,
          'other_department', k.other_department)), '[]') from public.wing_stack_skus k where k.wing_stack_id = w.id))), '[]')
      from public.wing_stacks w where w.spot_id = any (v_spots)),
    'walks', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'label', a.label, 'walks', (
        select coalesce(jsonb_agg(jsonb_build_object('walked_on', w.walked_on, 'walk_checks', (
            select coalesce(jsonb_agg(jsonb_build_object('check_key', k.check_key, 'status', k.status,
              'note', k.note, 'note_open', k.note_open, 'walk_check_spots', (
                select coalesce(jsonb_agg(jsonb_build_object('spot_id', ks.spot_id)), '[]')
                from public.walk_check_spots ks where ks.walk_check_id = k.id))), '[]')
            from public.walk_checks k where k.walk_id = w.id)) order by w.created_at desc), '[]')
        from (select * from public.walks x where x.aisle_id = a.id order by x.created_at desc limit 60) w))), '[]')
      from public.associate_aisles(l.associate_id) m join public.aisles a on a.id = m.aisle_id));
end $$;

-- One bay of theirs, to draw it.
create function public.associate_bay(p_token text, p_spot uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare l public.associate_logins := public.associate_of(p_token);
begin
  return (select jsonb_build_object(
      'spot', jsonb_build_object('id', s.id, 'kind', s.kind, 'num', s.num,
        'overhead_shelves', s.overhead_shelves, 'selling_shelves', s.selling_shelves,
        'aisle', a.label, 'aisle_id', a.id),
      'strips', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'post', c.post) order by c.id), '[]')
        from public.clip_strips c where c.spot_id = s.id and c.active),
      'stacks', (select coalesce(jsonb_agg(jsonb_build_object('id', w.id, 'side', w.side) order by w.id), '[]')
        from public.wing_stacks w where w.spot_id = s.id and w.active))
    from public.spots s
    join public.aisles a on a.id = s.aisle_id
    join public.associate_aisles(l.associate_id) m on m.aisle_id = s.aisle_id
    where s.id = p_spot and s.active and s.other_department = '');
end $$;

-- Their own assists and pack down logged by week, with where that placed them. No names.
create function public.associate_numbers(p_token text, p_before date) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare l public.associate_logins := public.associate_of(p_token);
begin
  return (
    with ranked as (
      select w.department_id, w.associate_id, w.week_start, w.assists, w.packdowns,
        rank() over (partition by w.department_id, w.week_start order by w.assists desc nulls last) as assist_rank,
        count(w.assists) over (partition by w.department_id, w.week_start) as assist_of,
        rank() over (partition by w.department_id, w.week_start order by w.packdowns desc nulls last) as packdown_rank,
        count(w.packdowns) over (partition by w.department_id, w.week_start) as packdown_of
      from public.associate_weeks w where w.owner_id = l.owner_id and w.week_start < p_before
    )
    select coalesce(jsonb_agg(to_jsonb(x) order by x.week_start desc, x.department), '[]') from (
      select r.week_start, d.number as department, r.assists, r.assist_rank, r.assist_of,
        r.packdowns, r.packdown_rank, r.packdown_of
      from ranked r join public.departments d on d.id = r.department_id
      where r.associate_id = l.associate_id and (r.assists is not null or r.packdowns is not null)
      order by r.week_start desc limit 12
    ) x);
end $$;

---------------------------------------------------------------------------
-- What an associate can change. Each returns 'ok' or a short reason.

-- One of their aisles' open items, locked for the change.
create function public.associate_flag(p_associate uuid, p_flag uuid) returns public.flags
language sql security definer set search_path = '' as $$
  select f from public.flags f
  join public.spots s on s.id = f.spot_id and s.active and s.other_department = ''
  join public.associate_aisles(p_associate) m on m.aisle_id = s.aisle_id
  where f.id = p_flag and f.place <> 'audit:tags'
  for update of f $$;

-- 'ok' | 'gone' | 'out' (out of stock waits for the on-hands to be corrected)
create function public.associate_done(p_token text, p_flag uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare l public.associate_logins := public.associate_of(p_token); f public.flags;
begin
  f := public.associate_flag(l.associate_id, p_flag);
  if f.id is null or f.fixed_at is not null then return 'gone'; end if;
  if 'Out of stock' = any (f.issues) then return 'out'; end if;
  update public.flags set fixed_at = now(), fixed_by = 'associate', fixed_by_associate = l.associate_id where id = f.id;
  return 'ok';
end $$;

-- Only what they completed themselves. 'ok' | 'gone' | 'taken'
create function public.associate_undo(p_token text, p_flag uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare l public.associate_logins := public.associate_of(p_token); f public.flags; v_spot uuid;
begin
  f := public.associate_flag(l.associate_id, p_flag);
  if f.id is null or f.fixed_at is null or f.fixed_by_associate is distinct from l.associate_id then return 'gone'; end if;
  -- A clip strip or wing stack may have been moved since.
  v_spot := f.spot_id;
  if f.place like 'strip:%' then
    select spot_id into v_spot from public.clip_strips where id = split_part(f.place, ':', 2)::uuid and active;
  elsif f.place like 'stack:%' then
    select spot_id into v_spot from public.wing_stacks where id = split_part(f.place, ':', 2)::uuid and active;
  end if;
  -- Where it is now must still be one of their aisles.
  if not exists (select 1 from public.spots s join public.associate_aisles(l.associate_id) m on m.aisle_id = s.aisle_id
    where s.id = v_spot and s.active and s.other_department = '') then
    return 'gone';
  end if;
  begin
    update public.flags set fixed_at = null, fixed_by = null, spot_id = v_spot where id = f.id;
  exception when unique_violation then return 'taken';
  end;
  return 'ok';
end $$;

-- The walk marks behind the open item at a bay's walk tag: those made since it was last done.
create function public.associate_open_marks(p_spot uuid, p_key text)
returns table (walk_check_id uuid, walk_id uuid, issues text[], carried boolean)
language sql stable security definer set search_path = '' as $$
  select ks.walk_check_id, k.walk_id, ks.issues, ks.carried
  from public.walk_check_spots ks
  join public.walk_checks k on k.id = ks.walk_check_id and k.check_key = p_key
  join public.walks w on w.id = k.walk_id
  where ks.spot_id = p_spot and w.created_at >= coalesce((
    select max(fixed_at) from public.flags where spot_id = p_spot and place = 'walk:' || p_key), '-infinity') $$;

-- Walks that marked a bay as needing a pack down now mark it out of stock, so that correcting
-- or deleting one still finds its item.
create function public.associate_move_marks(p_owner uuid, p_spot uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare m record; v_check uuid;
begin
  for m in select * from public.associate_open_marks(p_spot, 'needs_filling') loop
    select id into v_check from public.walk_checks where walk_id = m.walk_id and check_key = 'out_of_stock';
    if v_check is null then
      insert into public.walk_checks (owner_id, walk_id, check_key, status)
      values (p_owner, m.walk_id, 'out_of_stock', 'needs_work') returning id into v_check;
    else
      update public.walk_checks set status = 'needs_work' where id = v_check;
    end if;
    insert into public.walk_check_spots (owner_id, walk_check_id, spot_id, issues, carried)
    values (p_owner, v_check, p_spot, '{}', m.carried) on conflict (walk_check_id, spot_id) do nothing;
    delete from public.walk_check_spots where walk_check_id = m.walk_check_id and spot_id = p_spot;
    update public.walk_checks k set status = 'ok'
    where k.id = m.walk_check_id and k.note = '' and not k.note_open
      and not exists (select 1 from public.walk_check_spots x where x.walk_check_id = k.id);
  end loop;
end $$;

-- No stock to pack down, or more about something already out. The item stays open until the
-- on-hands are corrected. 'ok' | 'gone' | 'sku'
create function public.associate_no_stock(
  p_token text, p_flag uuid, p_sku text, p_description text, p_barcode text,
  p_due date, p_no_due boolean, p_comment text
) returns text language plpgsql security definer set search_path = '' as $$
declare
  l public.associate_logins := public.associate_of(p_token);
  f public.flags;
  v_sku text := coalesce(p_sku, '');
  v_description text := left(btrim(coalesce(p_description, '')), 120);
  v_comment text := left(btrim(coalesce(p_comment, '')), 500);
  v_skus jsonb;
  v_issues text[];
  v_other public.flags;
  v_due date := case when coalesce(p_no_due, false) then null else p_due end;
begin
  f := public.associate_flag(l.associate_id, p_flag);
  if f.id is null or f.fixed_at is not null then return 'gone'; end if;
  if v_sku !~ '^([0-9]{6}|[0-9]{10})?$' then return 'sku'; end if;
  -- A clip strip or wing stack already says what it holds, and one already out may have its SKU.
  if v_sku = '' and f.place !~ '^(strip|stack):|^walk:(clip_strips|wing_stacks)$'
    and not ('Out of stock' = any (f.issues)) then return 'sku'; end if;

  select coalesce(array_agg(i order by n), '{}') into v_issues from (
    select i, min(n) as n from unnest(f.issues || 'Out of stock'::text) with ordinality as t(i, n)
    where i not in ('Needs pack down', 'Needs filling', 'In stock / needs filling') group by i) x;

  v_skus := case when jsonb_array_length(f.skus) > 0 then f.skus
    when f.sku <> '' then jsonb_build_array(jsonb_build_object('sku', f.sku, 'description', ''))
    else '[]'::jsonb end;
  if v_sku <> '' then
    if not exists (select 1 from jsonb_array_elements(v_skus) k where k->>'sku' = v_sku) then
      if jsonb_array_length(v_skus) < 20 then
        v_skus := v_skus || jsonb_build_object('sku', v_sku, 'description', v_description);
      end if;
    elsif v_description <> '' then
      select jsonb_agg(case when k->>'sku' = v_sku and coalesce(k->>'description', '') = ''
        then k || jsonb_build_object('description', v_description) else k end order by n)
      into v_skus from jsonb_array_elements(v_skus) with ordinality as t(k, n);
    end if;
    if coalesce(p_barcode, '') ~ '^([0-9]{8}|[0-9]{12,14})$' then
      -- A barcode the supervisor has already saved is left as it is.
      insert into public.barcode_items (owner_id, barcode, sku, description)
      values (l.owner_id, p_barcode, v_sku, v_description) on conflict (owner_id, barcode) do nothing;
    end if;
  end if;

  if f.place = 'walk:needs_filling' then
    perform public.associate_move_marks(l.owner_id, f.spot_id);
    select * into v_other from public.flags
    where spot_id = f.spot_id and place = 'walk:out_of_stock' and fixed_at is null for update;
    if found then
      -- An older item may keep its one SKU outside the list.
      if jsonb_array_length(v_other.skus) = 0 and v_other.sku <> '' then
        v_other.skus := jsonb_build_array(jsonb_build_object('sku', v_other.sku, 'description', ''));
      end if;
      select coalesce(jsonb_agg(k), '[]') into v_skus from (
        select k from jsonb_array_elements(v_other.skus || (
          select coalesce(jsonb_agg(n), '[]') from jsonb_array_elements(v_skus) n
          where not exists (select 1 from jsonb_array_elements(v_other.skus) o where o->>'sku' = n->>'sku'))) k
        limit 20) x;
      update public.flags set skus = v_skus, sku = coalesce(v_skus->0->>'sku', ''),
        stock_due = v_due, stock_no_due = coalesce(p_no_due, false), stock_comment = v_comment
      where id = v_other.id;
      delete from public.flags where id = f.id;
      return 'ok';
    end if;
    f.place := 'walk:out_of_stock';
  end if;

  update public.flags set place = f.place, issues = v_issues, skus = v_skus, sku = coalesce(v_skus->0->>'sku', ''),
    stock_due = v_due, stock_no_due = coalesce(p_no_due, false), stock_comment = v_comment
  where id = f.id;

  if f.place in ('walk:clip_strips', 'walk:wing_stacks') then
    update public.walk_check_spots ks
    set issues = array_replace(ks.issues, 'Needs pack down', 'Out of stock')
    from public.associate_open_marks(f.spot_id, substr(f.place, 6)) m
    where ks.walk_check_id = m.walk_check_id and ks.spot_id = f.spot_id;
  end if;
  return 'ok';
end $$;

-- What a scanned barcode was saved as before.
create function public.associate_find_barcode(p_token text, p_barcode text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare l public.associate_logins := public.associate_of(p_token);
begin
  return coalesce((select jsonb_build_object('sku', sku, 'description', description)
    from public.barcode_items where owner_id = l.owner_id and barcode = p_barcode),
    jsonb_build_object('sku', '', 'description', ''));
end $$;

-- The description saved for a SKU, given in each of the ways it can be written.
create function public.associate_find_description(p_token text, p_skus text[]) returns text
language plpgsql security definer set search_path = '' as $$
declare l public.associate_logins := public.associate_of(p_token);
begin
  return coalesce(
    (select description from public.barcode_items
      where owner_id = l.owner_id and sku = any (p_skus) and description <> '' order by updated_at desc limit 1),
    (select description from public.skus where owner_id = l.owner_id and sku = any (p_skus) limit 1),
    (select item from public.clip_strips where owner_id = l.owner_id and sku = any (p_skus) and item <> '' limit 1),
    (select description from public.wing_stack_skus
      where owner_id = l.owner_id and sku = any (p_skus) and description <> '' limit 1),
    '');
end $$;

---------------------------------------------------------------------------
-- Top and bottom bays and SKUs, for their main aisle.

create function public.associate_review(p_token text, p_aisle uuid, p_kind text, p_start date) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare l public.associate_logins := public.associate_of(p_token);
begin
  if not exists (select 1 from public.associate_aisles(l.associate_id) where aisle_id = p_aisle and role = 'main') then
    return null;
  end if;
  return jsonb_build_object(
    'spots', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'kind', kind, 'num', num)), '[]')
      from public.spots where aisle_id = p_aisle and active and other_department = ''),
    'review', (select jsonb_build_object('data_as_of', r.data_as_of,
        'sales_bays', (select coalesce(jsonb_agg(to_jsonb(b) - 'owner_id' - 'review_id'), '[]')
          from public.sales_bays b where b.review_id = r.id),
        'sales_skus', (select coalesce(jsonb_agg(to_jsonb(k) - 'owner_id' - 'review_id'), '[]')
          from public.sales_skus k where k.review_id = r.id))
      from public.sales_reviews r where r.aisle_id = p_aisle and r.kind = p_kind and r.period_start = p_start),
    'known', (select coalesce(jsonb_object_agg(sku, description), '{}')
      from (select sku, description from public.skus where owner_id = l.owner_id limit 1000) x));
end $$;

-- 'ok' | 'gone'
create function public.associate_save_review(
  p_token text, p_aisle uuid, p_kind text, p_start date, p_as_of date, p_bays jsonb, p_skus jsonb
) returns text language plpgsql security definer set search_path = '' as $$
declare l public.associate_logins := public.associate_of(p_token); v_id uuid;
begin
  -- Only their own aisle, and only a recent week or month.
  if not exists (select 1 from public.associate_aisles(l.associate_id) where aisle_id = p_aisle and role = 'main')
    or p_start < current_date - 70 or p_start > current_date then
    return 'gone';
  end if;
  insert into public.sales_reviews (owner_id, aisle_id, kind, period_start, data_as_of)
  values (l.owner_id, p_aisle, p_kind, p_start, p_as_of)
  on conflict (aisle_id, kind, period_start) do update set data_as_of = excluded.data_as_of
  returning id into v_id;

  delete from public.sales_bays where review_id = v_id;
  delete from public.sales_skus where review_id = v_id;

  insert into public.sales_bays (owner_id, review_id, rank, position, spot_id, sales, comp, units, unit_comp)
  select l.owner_id, v_id, x.rank, x.position, s.id, x.sales, x.comp, x.units, x.unit_comp
  from jsonb_to_recordset(p_bays) as x(rank text, position int, spot uuid,
    sales numeric, comp numeric, units numeric, unit_comp numeric)
  join public.spots s on s.id = x.spot and s.aisle_id = p_aisle;

  insert into public.sales_skus (owner_id, review_id, rank, position, spot_id, sku, sales, comp, units, unit_comp)
  select l.owner_id, v_id, x.rank, x.position, s.id, x.sku, x.sales, x.comp, x.units, x.unit_comp
  from jsonb_to_recordset(p_skus) as x(rank text, position int, spot uuid, sku text,
    sales numeric, comp numeric, units numeric, unit_comp numeric)
  join public.spots s on s.id = x.spot and s.aisle_id = p_aisle;

  -- A description the supervisor already has is left as it is.
  insert into public.skus (owner_id, sku, description)
  select distinct on (x.sku) l.owner_id, x.sku, left(x.description, 120)
  from jsonb_to_recordset(p_skus) as x(sku text, description text)
  where coalesce(x.description, '') <> ''
  on conflict (owner_id, sku) do nothing;
  return 'ok';
end $$;

---------------------------------------------------------------------------
-- Who may call what. Helpers are for the functions above only.
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname in (
      'keep_completer_in_step', 'drop_inactive_login', 'require_owner', 'associate_login_list', 'save_associate_login',
      'unlock_associate_login', 'remove_associate_login', 'associate_session_length', 'associate_login', 'associate_of',
      'associate_me', 'associate_change_pin', 'associate_logout', 'associate_aisles', 'associate_flag_json',
      'associate_data', 'associate_bay', 'associate_numbers', 'associate_flag', 'associate_done', 'associate_undo',
      'associate_open_marks', 'associate_move_marks', 'associate_no_stock', 'associate_find_barcode',
      'associate_find_description', 'associate_review', 'associate_save_review')
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    if f.proname in ('associate_login_list', 'save_associate_login', 'unlock_associate_login', 'remove_associate_login') then
      execute format('grant execute on function %s to authenticated', f.sig);
    elsif f.proname in ('associate_login', 'associate_me', 'associate_change_pin', 'associate_logout', 'associate_data',
      'associate_bay', 'associate_numbers', 'associate_done', 'associate_undo', 'associate_no_stock',
      'associate_find_barcode', 'associate_find_description', 'associate_review', 'associate_save_review') then
      execute format('grant execute on function %s to anon, authenticated', f.sig);
    end if;
  end loop;
end $$;
