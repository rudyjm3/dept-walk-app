-- One open-items list: what a walk marks "Needs work" becomes a flag, next to the
-- flags made in bay view. Also records who finished each item.
alter table public.flags add column fixed_by text check (fixed_by in ('associate', 'me', 'walk'));
alter table public.flags drop constraint flags_place_check;
alter table public.flags add constraint flags_place_check check (
  place ~ '^(shelf:(oh|s)[0-9]{1,2}:[0-3]|(strip|stack):[0-9a-f-]{36}|walk:[a-z_]{1,40})$');

-- p_checks looks like [{"key":"clean","label":"Clean and clear","status":"ok","note":"","spots":["<spot id>"]}].
create or replace function public.save_walk(p_aisle uuid, p_on date, p_checks jsonb)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare v_walk uuid; v_check uuid; c jsonb;
begin
  insert into public.walks (aisle_id, walked_on) values (p_aisle, p_on) returning id into v_walk;
  for c in select * from jsonb_array_elements(p_checks) loop
    insert into public.walk_checks (walk_id, check_key, status, note)
    values (v_walk, c->>'key', c->>'status', coalesce(c->>'note', ''))
    returning id into v_check;
    insert into public.walk_check_spots (walk_check_id, spot_id)
    select v_check, s.id from public.spots s
    where s.aisle_id = p_aisle
      and s.id in (select x::uuid from jsonb_array_elements_text(coalesce(c->'spots', '[]')) x);

    if c->>'status' = 'needs_work' then
      insert into public.flags (spot_id, place, issues, note)
      select w.spot_id, 'walk:' || (c->>'key'), array[coalesce(c->>'label', c->>'key')], coalesce(c->>'note', '')
      from public.walk_check_spots w where w.walk_check_id = v_check
      on conflict (spot_id, place) where fixed_at is null
      do update set issues = excluded.issues,
        note = case when excluded.note = '' then public.flags.note else excluded.note end;
    elsif c->>'status' in ('ok', 'na') then
      update public.flags f set fixed_at = now(), fixed_by = 'walk'
      where f.fixed_at is null and f.place = 'walk:' || (c->>'key')
        and f.spot_id in (select id from public.spots where aisle_id = p_aisle);
    end if;
  end loop;
  return v_walk;
end $$;

-- Bring walks saved before this change into the list: each check's latest answer.
with latest as (
  select distinct on (w.aisle_id, c.check_key) c.id, c.owner_id, c.check_key, c.status, c.note, w.created_at
  from public.walk_checks c join public.walks w on w.id = c.walk_id
  where c.status <> 'not_checked'
  order by w.aisle_id, c.check_key, w.created_at desc
)
insert into public.flags (owner_id, spot_id, place, issues, note, created_at)
select l.owner_id, s.spot_id, 'walk:' || l.check_key, array[case l.check_key
    when 'overhead_tags' then 'Overhead: tags missing'
    when 'overhead_mismatch' then 'Overhead: different product behind'
    when 'overhead_condition' then 'Overhead condition'
    when 'shelf_maintenance' then 'Shelf maintenance and signage'
    when 'stock' then 'In stock / needs filling'
    when 'locations' then 'Home and secondary locations'
    when 'wing_stacks' then 'Wing stacks'
    when 'clip_strips' then 'Clip strips'
    when 'caps' then 'Side caps and end caps'
    when 'clean' then 'Clean and clear'
    when 'safety' then 'Safety issue'
    else l.check_key end], l.note, l.created_at
from latest l join public.walk_check_spots s on s.walk_check_id = l.id
where l.status = 'needs_work'
on conflict (spot_id, place) where fixed_at is null do nothing;
