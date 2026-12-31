-- Each SKU on an out of stock item keeps its own due date and comment, so that adding or changing one
-- does not overwrite another's. They are held in the SKU's entry in flags.skus. The item's own columns
-- still get the latest, for the app as it was. Only replaces one function and adds a helper.

-- An item's SKUs. Until one has its own date and comment, the item's go for each of them.
create function public.associate_stock_skus(f public.flags) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case
    when (f.stock_due is null and not f.stock_no_due and f.stock_comment = '')
      or exists (select 1 from jsonb_array_elements(l.list) k where k ? 'comment') then l.list
    else coalesce((select jsonb_agg(k || jsonb_build_object('due', f.stock_due, 'no_due', f.stock_no_due, 'comment', f.stock_comment) order by n)
      from jsonb_array_elements(l.list) with ordinality as t(k, n)), '[]')
  end
  from (select case when jsonb_array_length(f.skus) > 0 then f.skus
    when f.sku <> '' then jsonb_build_array(jsonb_build_object('sku', f.sku, 'description', ''))
    else '[]'::jsonb end as list) l $$;
revoke execute on function public.associate_stock_skus(public.flags) from public, anon, authenticated;

-- No stock to pack down, or more about something already out. The item stays open until the
-- on-hands are corrected. 'ok' | 'gone' | 'sku'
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
  if v_sku !~ '^([0-9]{6}|[0-9]{10})?$' then return 'sku'; end if;
  -- A clip strip or wing stack already says what it holds, and one already out may have its SKU.
  if v_sku = '' and f.place !~ '^(strip|stack):|^walk:(clip_strips|wing_stacks)$'
    and not ('Out of stock' = any (f.issues)) then return 'sku'; end if;

  select coalesce(array_agg(i order by n), '{}') into v_issues from (
    select i, min(n) as n from unnest(f.issues || 'Out of stock'::text) with ordinality as t(i, n)
    where i not in ('Needs pack down', 'Needs filling', 'In stock / needs filling') group by i) x;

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
