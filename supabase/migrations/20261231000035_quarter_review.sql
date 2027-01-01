-- Quarterly mapped items. End caps can be marked quarterly and list their products, and a record is kept of
-- what was reviewed for each fiscal quarter. Additive only.
alter table public.spots
  add column quarterly boolean not null default false,
  add column cap_skus jsonb not null default '[]' check (jsonb_typeof(cap_skus) = 'array');

create table public.quarter_reviews (
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  item_kind text not null check (item_kind in ('strip', 'stack', 'cap')),
  item_id uuid not null,
  quarter_start date not null,
  reviewed_at timestamptz not null default now(),
  primary key (owner_id, item_kind, item_id, quarter_start)
);
alter table public.quarter_reviews enable row level security;
create policy owner_only on public.quarter_reviews for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy not_while_locked on public.quarter_reviews as restrictive for all
  to authenticated using (not public.session_locked()) with check (not public.session_locked());
grant select, insert, update, delete on public.quarter_reviews to authenticated;
revoke all on public.quarter_reviews from anon;
