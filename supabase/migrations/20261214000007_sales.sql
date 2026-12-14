-- Stage 5: sales reviews per aisle. Monthly is required, weekly is optional.

-- A SKU description is typed once, then filled in from here.
create table public.skus (
  owner_id uuid not null default auth.uid(),
  sku text not null check (sku ~ '^([0-9]{6}|[0-9]{10})$'),
  description text not null check (length(description) between 1 and 120),
  primary key (owner_id, sku)
);

create table public.sales_reviews (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid(),
  aisle_id uuid not null,
  kind text not null check (kind in ('monthly', 'weekly')),
  period_start date not null,
  data_as_of date not null,
  unique (aisle_id, kind, period_start),
  unique (id, owner_id),
  foreign key (aisle_id, owner_id) references public.aisles (id, owner_id) on delete restrict,
  check (case kind when 'monthly' then extract(day from period_start) = 1
    else extract(isodow from period_start) = 1 end)
);

create table public.sales_bays (
  review_id uuid not null,
  owner_id uuid not null default auth.uid(),
  rank text not null check (rank in ('top', 'bottom')),
  position int not null check (position between 1 and 3),
  spot_id uuid not null,
  sales numeric(12,2), comp numeric(12,2), units numeric(12,2), unit_comp numeric(12,2),
  primary key (review_id, rank, position),
  foreign key (review_id, owner_id) references public.sales_reviews (id, owner_id) on delete cascade,
  foreign key (spot_id, owner_id) references public.spots (id, owner_id) on delete restrict
);

create table public.sales_skus (
  review_id uuid not null,
  owner_id uuid not null default auth.uid(),
  rank text not null check (rank in ('top', 'bottom')),
  position int not null check (position between 1 and 3),
  spot_id uuid not null,
  sku text not null check (sku ~ '^([0-9]{6}|[0-9]{10})$'),
  sales numeric(12,2), comp numeric(12,2), units numeric(12,2), unit_comp numeric(12,2),
  primary key (review_id, rank, position),
  foreign key (review_id, owner_id) references public.sales_reviews (id, owner_id) on delete cascade,
  foreign key (spot_id, owner_id) references public.spots (id, owner_id) on delete restrict
);

do $$
declare t text;
begin
  foreach t in array array['skus','sales_reviews','sales_bays','sales_skus']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy owner_only on public.%I for all to authenticated
      using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()))', t);
    execute format('create policy not_while_locked on public.%I as restrictive for all to authenticated
      using (not public.session_locked()) with check (not public.session_locked())', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
end $$;

-- Saves a whole review in one go, replacing what was there.
create function public.save_review(p_aisle uuid, p_kind text, p_start date, p_as_of date, p_bays jsonb, p_skus jsonb)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare v_id uuid;
begin
  insert into public.sales_reviews (aisle_id, kind, period_start, data_as_of)
  values (p_aisle, p_kind, p_start, p_as_of)
  on conflict (aisle_id, kind, period_start) do update set data_as_of = excluded.data_as_of
  returning id into v_id;

  delete from public.sales_bays where review_id = v_id;
  delete from public.sales_skus where review_id = v_id;

  insert into public.sales_bays (review_id, rank, position, spot_id, sales, comp, units, unit_comp)
  select v_id, x.rank, x.position, s.id, x.sales, x.comp, x.units, x.unit_comp
  from jsonb_to_recordset(p_bays) as x(rank text, position int, spot uuid,
    sales numeric, comp numeric, units numeric, unit_comp numeric)
  join public.spots s on s.id = x.spot and s.aisle_id = p_aisle;

  insert into public.sales_skus (review_id, rank, position, spot_id, sku, sales, comp, units, unit_comp)
  select v_id, x.rank, x.position, s.id, x.sku, x.sales, x.comp, x.units, x.unit_comp
  from jsonb_to_recordset(p_skus) as x(rank text, position int, spot uuid, sku text,
    sales numeric, comp numeric, units numeric, unit_comp numeric)
  join public.spots s on s.id = x.spot and s.aisle_id = p_aisle;

  insert into public.skus (sku, description)
  select distinct on (x.sku) x.sku, x.description
  from jsonb_to_recordset(p_skus) as x(sku text, description text)
  where coalesce(x.description, '') <> ''
  on conflict (owner_id, sku) do update set description = excluded.description;
  return v_id;
end $$;

revoke execute on function public.save_review from public, anon;
grant execute on function public.save_review to authenticated;
