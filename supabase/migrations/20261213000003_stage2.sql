-- Stage 2: clip strips, wing stacks and bay flags.
create table public.wing_stack_types (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null check (length(trim(name)) between 1 and 40),
  color text not null check (color ~ '^#[0-9a-fA-F]{6}$'),
  unique (owner_id, name),
  unique (id, owner_id)
);

create table public.clip_strips (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid(),
  spot_id uuid not null,
  post text not null check (post in ('left', 'right')),
  mapped boolean not null default false,
  cs_number int check (cs_number between 1 and 999),
  sku text not null default '' check (sku ~ '^([0-9]{6}|[0-9]{10})?$'),
  item text not null default '' check (length(item) <= 120),
  other_department text not null default '' check (length(other_department) <= 6),
  active boolean not null default true,
  unique (id, owner_id),
  foreign key (spot_id, owner_id) references public.spots (id, owner_id) on delete cascade
);
create unique index one_strip_per_post on public.clip_strips (spot_id, post) where active;

create table public.wing_stacks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid(),
  spot_id uuid not null,
  type_id uuid not null,
  map_code int check (map_code between 1 and 999),
  location text not null default 'none' check (location in ('home', 'secondary', 'none')),
  start_date date,
  end_date date check (end_date >= start_date),
  active boolean not null default true,
  unique (id, owner_id),
  foreign key (spot_id, owner_id) references public.spots (id, owner_id) on delete cascade,
  foreign key (type_id, owner_id) references public.wing_stack_types (id, owner_id) on delete restrict
);
create unique index one_stack_per_bay on public.wing_stacks (spot_id) where active;

create table public.wing_stack_skus (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid(),
  wing_stack_id uuid not null,
  sku text not null check (sku ~ '^([0-9]{6}|[0-9]{10})$'),
  description text not null default '' check (length(description) <= 120),
  other_department text not null default '' check (length(other_department) <= 6),
  foreign key (wing_stack_id, owner_id) references public.wing_stacks (id, owner_id) on delete cascade
);

-- One open flag per place; it can carry several problems and stays until fixed.
create table public.flags (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid(),
  spot_id uuid not null,
  -- 'shelf:<level>:<zone>', 'strip:<clip strip id>' or 'stack:<wing stack id>'
  place text not null check (place ~ '^(shelf:(oh|s)[0-9]{1,2}:[0-3]|(strip|stack):[0-9a-f-]{36})$'),
  issues text[] not null check (cardinality(issues) between 1 and 12),
  sku text not null default '' check (sku ~ '^([0-9]{6}|[0-9]{10})?$'),
  note text not null default '' check (length(note) <= 1000),
  created_at timestamptz not null default now(),
  fixed_at timestamptz,
  foreign key (spot_id, owner_id) references public.spots (id, owner_id) on delete cascade
);
create unique index one_open_flag_per_place on public.flags (spot_id, place) where fixed_at is null;

do $$
declare t text;
begin
  foreach t in array array['wing_stack_types','clip_strips','wing_stacks','wing_stack_skus','flags']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy owner_only on public.%I for all to authenticated
      using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()))', t);
    execute format('create policy not_while_locked on public.%I as restrictive for all
      to authenticated using (not public.session_locked()) with check (not public.session_locked())', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
end $$;

-- Saves a wing stack and its list of SKUs together.
-- p_skus looks like [{"sku":"456987","description":"","other_department":""}].
create function public.save_wing_stack(
  p_spot uuid, p_type uuid, p_code int, p_location text, p_start date, p_end date, p_skus jsonb
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare v_id uuid;
begin
  select id into v_id from public.wing_stacks where spot_id = p_spot and active;
  if v_id is null then
    insert into public.wing_stacks (spot_id, type_id, map_code, location, start_date, end_date)
    values (p_spot, p_type, p_code, p_location, p_start, p_end) returning id into v_id;
  else
    update public.wing_stacks set type_id = p_type, map_code = p_code, location = p_location,
      start_date = p_start, end_date = p_end where id = v_id;
  end if;
  delete from public.wing_stack_skus where wing_stack_id = v_id;
  insert into public.wing_stack_skus (wing_stack_id, sku, description, other_department)
  select v_id, x->>'sku', coalesce(x->>'description', ''), coalesce(x->>'other_department', '')
  from jsonb_array_elements(p_skus) x;
  return v_id;
end $$;
revoke execute on function public.save_wing_stack from public, anon;
grant execute on function public.save_wing_stack to authenticated;
