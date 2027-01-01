-- Associates can fill in a past month that was never finished, which can be older than the 70 days allowed
-- until now. Replaces one function; no data changes.
create or replace function public.associate_save_review(
  p_token text, p_aisle uuid, p_kind text, p_start date, p_as_of date, p_bays jsonb, p_skus jsonb
) returns text language plpgsql security definer set search_path = '' as $$
declare l public.associate_logins := public.associate_of(p_token); v_id uuid;
begin
  -- Only their own aisle: a recent week or month, or a month since December 2026 on the past months list.
  if not exists (select 1 from public.associate_aisles(l.associate_id) where aisle_id = p_aisle and role = 'main')
    or p_start > current_date
    or (p_start < current_date - 70
      and (p_kind <> 'monthly' or p_start < greatest(date '2026-12-01', current_date - 460))) then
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
