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
