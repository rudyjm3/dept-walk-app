-- On-hands changes, per SKU. An associate records what they changed, and it waits for the supervisor,
-- who finds it right or changes it back. The supervisor's own corrections are kept in the same history.
-- A new table and functions only. Needs 20261231000031_stock_per_sku.
create table public.onhands_changes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  flag_id uuid not null references public.flags on delete cascade,
  sku text not null check (sku ~ '^([0-9]{6}|[0-9]{10})$'),
  -- No associate means the supervisor made the change, who gives no counts.
  by_associate uuid references public.associates on delete set null,
  was integer check (was between -99999 and 99999),
  became integer check (became between -99999 and 99999),
  note text not null default '' check (length(note) <= 500),
  status text not null default 'pending' check (status in ('pending', 'ok', 'changed_back', 'past')),
  back_to integer check (back_to between -99999 and 99999),
  back_note text not null default '' check (length(back_note) <= 500),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);
create index onhands_changes_flag on public.onhands_changes (flag_id);
create unique index onhands_changes_one_waiting on public.onhands_changes (flag_id, sku) where status = 'pending';

alter table public.onhands_changes enable row level security;
create policy owner_only on public.onhands_changes for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy not_while_locked on public.onhands_changes as restrictive for all
  to authenticated using (not public.session_locked()) with check (not public.session_locked());
grant select, insert, update, delete on public.onhands_changes to authenticated;
revoke all on public.onhands_changes from anon;

-- What an associate changed. Sending it again before it is checked replaces it. 'ok' | 'gone'
create function public.associate_onhands(p_token text, p_flag uuid, p_sku text, p_was integer, p_became integer, p_note text)
returns text language plpgsql security definer set search_path = '' as $$
declare l public.associate_logins := public.associate_of(p_token); f public.flags;
begin
  f := public.associate_flag(l.associate_id, p_flag);
  if f.id is null or f.fixed_at is not null or not ('Out of stock' = any (f.issues)) then return 'gone'; end if;
  if p_was is null or p_became is null
    or not exists (select 1 from jsonb_array_elements(public.associate_stock_skus(f)) k where k->>'sku' = p_sku)
    or exists (select 1 from public.onhands_changes c where c.flag_id = f.id and c.sku = p_sku and c.status = 'ok')
  then return 'gone'; end if;
  insert into public.onhands_changes (owner_id, flag_id, sku, by_associate, was, became, note)
  values (l.owner_id, f.id, p_sku, l.associate_id, p_was, p_became, left(btrim(coalesce(p_note, '')), 500))
  on conflict (flag_id, sku) where status = 'pending' do update
    set by_associate = excluded.by_associate, was = excluded.was, became = excluded.became, note = excluded.note, created_at = now();
  return 'ok';
end $$;
revoke execute on function public.associate_onhands(text, uuid, text, integer, integer, text) from public;
grant execute on function public.associate_onhands(text, uuid, text, integer, integer, text) to anon, authenticated;

-- An item as an associate reads it, now with its on-hands changes.
create or replace function public.associate_flag_json(f public.flags) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', f.id, 'place', f.place, 'issues', f.issues, 'note', f.note,
    'sku', f.sku, 'skus', f.skus, 'created_at', f.created_at, 'open_since', f.open_since,
    'fixed_at', f.fixed_at, 'fixed_by', f.fixed_by, 'fixed_by_associate', f.fixed_by_associate,
    'by_name', (select name from public.associates where id = f.fixed_by_associate),
    'stock_due', f.stock_due, 'stock_no_due', f.stock_no_due, 'stock_comment', f.stock_comment,
    'onhands_changes', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'sku', c.sku, 'was', c.was,
        'became', c.became, 'note', c.note, 'status', c.status, 'back_to', c.back_to, 'back_note', c.back_note,
        'created_at', c.created_at) order by c.created_at), '[]')
      from public.onhands_changes c where c.flag_id = f.id),
    'spots', jsonb_build_object('id', s.id, 'kind', s.kind, 'num', s.num, 'active', s.active,
      'aisles', jsonb_build_object('id', a.id, 'label', a.label)))
  from public.spots s join public.aisles a on a.id = s.aisle_id where s.id = f.spot_id $$;
