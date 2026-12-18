-- Remembers what a shelf label's barcode (its UPC) stands for, so scanning it again fills in the
-- SKU and description. The barcode is not the SKU, so each is typed once and kept here.
create table public.barcode_items (
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  barcode text not null check (barcode ~ '^([0-9]{8}|[0-9]{12,14})$'),
  sku text not null check (sku ~ '^([0-9]{6}|[0-9]{10})$'),
  description text not null default '' check (length(description) <= 120),
  updated_at timestamptz not null default now(),
  primary key (owner_id, barcode)
);

alter table public.barcode_items enable row level security;
create policy owner_only on public.barcode_items for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy not_while_locked on public.barcode_items as restrictive for all
  to authenticated using (not public.session_locked()) with check (not public.session_locked());
grant select, insert, update, delete on public.barcode_items to authenticated;
revoke all on public.barcode_items from anon;
