-- Lets a saved walk be corrected. The open-items list follows the correction, but
-- never overrides what a later walk has answered.
create function public.update_walk(p_walk uuid, p_checks jsonb)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  v_aisle uuid; v_at timestamptz; v_check uuid; c jsonb;
  v_key text; v_status text; v_note text; v_old uuid[]; v_new uuid[];
begin
  select aisle_id, created_at into v_aisle, v_at from public.walks where id = p_walk;
  if not found then raise exception 'Walk not found'; end if;

  for c in select * from jsonb_array_elements(p_checks) loop
    v_key := c->>'key';
    v_status := c->>'status';
    v_note := coalesce(c->>'note', '');

    insert into public.walk_checks (walk_id, check_key, status, note)
    values (p_walk, v_key, v_status, v_note)
    on conflict (walk_id, check_key) do update set status = excluded.status, note = excluded.note
    returning id into v_check;

    select coalesce(array_agg(spot_id), '{}') into v_old
    from public.walk_check_spots where walk_check_id = v_check;
    select coalesce(array_agg(s.id), '{}') into v_new from public.spots s
    where s.aisle_id = v_aisle
      and s.id in (select x::uuid from jsonb_array_elements_text(coalesce(c->'spots', '[]')) x);
    delete from public.walk_check_spots where walk_check_id = v_check;
    insert into public.walk_check_spots (walk_check_id, spot_id) select v_check, unnest(v_new);

    -- A bay taken off was a mistake, unless a later walk marked it too.
    delete from public.flags f
    where f.fixed_at is null and f.place = 'walk:' || v_key
      and f.spot_id = any(v_old) and not f.spot_id = any(v_new)
      and not exists (
        select 1 from public.walk_check_spots w
        join public.walk_checks k on k.id = w.walk_check_id
        join public.walks x on x.id = k.walk_id
        where w.spot_id = f.spot_id and k.check_key = v_key and x.created_at > v_at);

    continue when exists (
      select 1 from public.walk_checks k join public.walks x on x.id = k.walk_id
      where x.aisle_id = v_aisle and x.created_at > v_at
        and k.check_key = v_key and k.status <> 'not_checked');

    if v_status in ('ok', 'na') then
      update public.flags f set fixed_at = v_at, fixed_by = 'walk'
      where f.fixed_at is null and f.place = 'walk:' || v_key
        and f.spot_id in (select id from public.spots where aisle_id = v_aisle);
    else
      -- Reopen what this walk had closed by answering OK or N/A.
      update public.flags f set fixed_at = null, fixed_by = null
      where f.fixed_by = 'walk' and f.fixed_at = v_at and f.place = 'walk:' || v_key
        and f.spot_id in (select id from public.spots where aisle_id = v_aisle)
        and not exists (select 1 from public.flags o
          where o.spot_id = f.spot_id and o.place = f.place and o.fixed_at is null);
    end if;

    if v_status = 'needs_work' then
      update public.flags f set note = v_note
      where f.fixed_at is null and f.place = 'walk:' || v_key and f.spot_id = any(v_new);
      -- Only newly picked bays get an item, so finished ones stay finished.
      insert into public.flags (spot_id, place, issues, note)
      select s, 'walk:' || v_key, array[coalesce(c->>'label', v_key)], v_note
      from unnest(v_new) s where not s = any(v_old)
      on conflict (spot_id, place) where fixed_at is null do nothing;
    end if;
  end loop;
  return p_walk;
end $$;

revoke execute on function public.update_walk from public, anon;
grant execute on function public.update_walk to authenticated;
