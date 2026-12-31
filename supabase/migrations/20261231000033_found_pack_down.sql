-- Stock the supervisor found after a count was changed to none: that SKU waits to be packed down on its
-- own, whether or not others on the item are still out. Needs 20261231000032_onhands_review.
alter table public.onhands_changes add column pack_down boolean not null default false;

-- Ones changed back before this, on items still waiting on a pack down.
update public.onhands_changes c set pack_down = true from public.flags f
where f.id = c.flag_id and f.fixed_at is null and c.status = 'changed_back' and 'Needs pack down' = any (f.issues)
  and not exists (select 1 from jsonb_array_elements(f.skus) k where k->>'sku' = c.sku);

-- SKUs left listed on an item that has gone back to being only a pack down. Their history stays.
update public.flags f set skus = x.skus, sku = coalesce(x.skus->0->>'sku', '')
from (
  select g.id, coalesce(jsonb_agg(k order by n) filter (where not exists (
    select 1 from public.onhands_changes c where c.flag_id = g.id and c.sku = k->>'sku' and c.status = 'past')), '[]') as skus
  from public.flags g, jsonb_array_elements(g.skus) with ordinality as t(k, n)
  where g.fixed_at is null and not ('Out of stock' = any (g.issues))
    and exists (select 1 from public.onhands_changes c where c.flag_id = g.id and c.status = 'past')
  group by g.id
) x
where f.id = x.id and f.skus is distinct from x.skus;

-- A SKU listed as out again is no longer one to pack down.
create function public.onhands_out_again() returns trigger language plpgsql set search_path = '' as $$
begin
  update public.onhands_changes c set pack_down = false
  where c.flag_id = new.id and c.pack_down
    and exists (select 1 from jsonb_array_elements(new.skus) k where k->>'sku' = c.sku);
  return new;
end $$;
create trigger onhands_out_again after update of skus on public.flags
  for each row execute function public.onhands_out_again();

-- As in 20261231000032, keeping "Needs pack down" while another found SKU still waits for it.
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
      -- A pack down stays for one already out, or where another found SKU still waits for it.
      and (i <> 'Needs pack down' or 'Out of stock' = any (f.issues) or exists (
        select 1 from public.onhands_changes c where c.flag_id = f.id and c.pack_down and c.sku <> v_sku))
    group by i) x;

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
      -- Its on-hands history goes with it, ahead of the list, so a SKU out again is no longer one to pack down.
      update public.onhands_changes set flag_id = v_other.id where flag_id = f.id;
      update public.flags set skus = v_skus, sku = coalesce(v_skus->0->>'sku', ''),
        issues = case when 'Needs pack down' = any (v_issues) and not ('Needs pack down' = any (issues))
          then issues || 'Needs pack down'::text else issues end,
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

-- An item as an associate reads it, now saying which found SKUs wait to be packed down.
create or replace function public.associate_flag_json(f public.flags) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', f.id, 'place', f.place, 'issues', f.issues, 'note', f.note,
    'sku', f.sku, 'skus', f.skus, 'created_at', f.created_at, 'open_since', f.open_since,
    'fixed_at', f.fixed_at, 'fixed_by', f.fixed_by, 'fixed_by_associate', f.fixed_by_associate,
    'by_name', (select name from public.associates where id = f.fixed_by_associate),
    'stock_due', f.stock_due, 'stock_no_due', f.stock_no_due, 'stock_comment', f.stock_comment,
    'onhands_changes', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'sku', c.sku, 'was', c.was,
        'became', c.became, 'note', c.note, 'status', c.status, 'back_to', c.back_to, 'back_note', c.back_note,
        'created_at', c.created_at, 'pack_down', c.pack_down) order by c.created_at), '[]')
      from public.onhands_changes c where c.flag_id = f.id),
    'spots', jsonb_build_object('id', s.id, 'kind', s.kind, 'num', s.num, 'active', s.active,
      'aisles', jsonb_build_object('id', a.id, 'label', a.label)))
  from public.spots s join public.aisles a on a.id = s.aisle_id where s.id = f.spot_id $$;

-- An associate packed down a found SKU. The last one finishes the pack down: the item is done, or, with
-- something else still out, stays as out of stock. 'ok' | 'gone'
create function public.associate_pack(p_token text, p_change uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare l public.associate_logins := public.associate_of(p_token); f public.flags; v_more boolean;
begin
  f := public.associate_flag(l.associate_id, (select flag_id from public.onhands_changes where id = p_change));
  if f.id is null or f.fixed_at is not null
    or not exists (select 1 from public.onhands_changes c where c.id = p_change and c.flag_id = f.id and c.pack_down)
  then return 'gone'; end if;
  v_more := exists (select 1 from public.onhands_changes c where c.flag_id = f.id and c.pack_down and c.id <> p_change);
  if not v_more and not ('Out of stock' = any (f.issues)) then
    -- Left marked, so Undo brings the pack down back.
    update public.flags set fixed_at = now(), fixed_by = 'associate', fixed_by_associate = l.associate_id where id = f.id;
    return 'ok';
  end if;
  update public.onhands_changes set pack_down = false where id = p_change;
  if not v_more then
    update public.flags set issues = array_remove(issues, 'Needs pack down') where id = f.id;
  end if;
  return 'ok';
end $$;
revoke execute on function public.associate_pack(text, uuid) from public;
grant execute on function public.associate_pack(text, uuid) to anon, authenticated;
