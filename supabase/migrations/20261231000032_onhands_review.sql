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
  using (owner_id = (select auth.uid()))
  -- Only onto one's own item. The inner read is itself limited to the caller's flags.
  with check (owner_id = (select auth.uid()) and exists (select 1 from public.flags f where f.id = flag_id));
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

-- As in 20261231000031, keeping "Needs pack down" on an item already out of stock.
create or replace function public.associate_no_stock(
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
  v_said jsonb;
  v_whole jsonb;
  v_due date := case when coalesce(p_no_due, false) then null else p_due end;
begin
  f := public.associate_flag(l.associate_id, p_flag);
  if f.id is null or f.fixed_at is not null then return 'gone'; end if;
  -- Locked and read again, so a count being changed back at the same moment is not undone.
  select * into f from public.flags where id = f.id and fixed_at is null for update;
  if not found then return 'gone'; end if;
  if v_sku !~ '^([0-9]{6}|[0-9]{10})?$' then return 'sku'; end if;
  -- A clip strip or wing stack already says what it holds, and one already out may have its SKU.
  if v_sku = '' and f.place !~ '^(strip|stack):|^walk:(clip_strips|wing_stacks)$'
    and not ('Out of stock' = any (f.issues)) then return 'sku'; end if;

  select coalesce(array_agg(i order by n), '{}') into v_issues from (
    select i, min(n) as n from unnest(f.issues || 'Out of stock'::text) with ordinality as t(i, n)
    where i not in ('Needs filling', 'In stock / needs filling')
      -- One already out keeps a pack down it also has, from stock that turned up.
      and (i <> 'Needs pack down' or 'Out of stock' = any (f.issues)) group by i) x;

  v_said := jsonb_build_object('due', v_due, 'no_due', coalesce(p_no_due, false), 'comment', v_comment);
  v_skus := public.associate_stock_skus(f);
  if v_sku <> '' then
    if exists (select 1 from jsonb_array_elements(v_skus) k where k->>'sku' = v_sku) then
      select jsonb_agg(case when k->>'sku' = v_sku
        then k || v_said || case when v_description = '' then '{}' else jsonb_build_object('description', v_description) end
        else k end order by n)
      into v_skus from jsonb_array_elements(v_skus) with ordinality as t(k, n);
    elsif jsonb_array_length(v_skus) < 20 then
      v_skus := v_skus || (jsonb_build_object('sku', v_sku, 'description', v_description) || v_said);
    end if;
    if coalesce(p_barcode, '') ~ '^([0-9]{8}|[0-9]{12,14})$' then
      -- A barcode the supervisor has already saved is left as it is.
      insert into public.barcode_items (owner_id, barcode, sku, description)
      values (l.owner_id, p_barcode, v_sku, v_description) on conflict (owner_id, barcode) do nothing;
    end if;
  end if;

  if v_sku = '' then
    select coalesce(jsonb_agg(k || v_said order by n), '[]') into v_skus from jsonb_array_elements(v_skus) with ordinality as t(k, n);
  end if;

  if f.place = 'walk:needs_filling' then
    perform public.associate_move_marks(l.owner_id, f.spot_id);
    select * into v_other from public.flags
    where spot_id = f.spot_id and place = 'walk:out_of_stock' and fixed_at is null for update;
    if found then
      -- What is new about a SKU replaces what the older item said of it.
      v_whole := public.associate_stock_skus(v_other);
      select coalesce(jsonb_agg(k order by n), '[]') into v_skus from (
        select k, n from (
          select o || coalesce((select x from jsonb_array_elements(v_skus) x where x->>'sku' = o->>'sku' limit 1), '{}') as k, n
          from jsonb_array_elements(v_whole) with ordinality as a(o, n)
          union all
          select x, 100 + n from jsonb_array_elements(v_skus) with ordinality as b(x, n)
          where not exists (select 1 from jsonb_array_elements(v_whole) o where o->>'sku' = x->>'sku')
        ) both_lists order by n limit 20
      ) y;
      update public.flags set skus = v_skus, sku = coalesce(v_skus->0->>'sku', ''),
        stock_due = v_due, stock_no_due = coalesce(p_no_due, false), stock_comment = v_comment
      where id = v_other.id;
      -- Its on-hands history goes with it.
      update public.onhands_changes set flag_id = v_other.id where flag_id = f.id;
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

-- The supervisor changes a count back: the change and the item's SKU list move together, or not at all.
-- False when the counts were sent again, or the item changed, since they were read. Runs as the caller.
create function public.onhands_change_back(
  p_flag uuid, p_change uuid, p_seen timestamptz, p_to integer, p_note text, p_was_skus jsonb, p_skus jsonb, p_issues text[]
) returns boolean language plpgsql set search_path = '' as $$
declare f public.flags;
begin
  select * into f from public.flags where id = p_flag and fixed_at is null for update;
  if not found or f.skus is distinct from p_was_skus then return false; end if;
  update public.onhands_changes set status = 'changed_back', back_to = p_to, back_note = left(coalesce(p_note, ''), 500), reviewed_at = now()
  where id = p_change and flag_id = p_flag and status = 'pending' and created_at = p_seen;
  if not found then return false; end if;
  update public.flags set skus = p_skus, sku = coalesce(p_skus->0->>'sku', ''), issues = p_issues where id = p_flag;
  return true;
end $$;
revoke execute on function public.onhands_change_back(uuid, uuid, timestamptz, integer, text, jsonb, jsonb, text[]) from public, anon;
grant execute on function public.onhands_change_back(uuid, uuid, timestamptz, integer, text, jsonb, jsonb, text[]) to authenticated;
