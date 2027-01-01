-- An item closed by the supervisor approving an associate's count is not theirs to undo.
-- Replaces one function. No table or data changes.
create or replace function public.associate_undo(p_token text, p_flag uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare l public.associate_logins := public.associate_of(p_token); f public.flags; v_spot uuid;
begin
  f := public.associate_flag(l.associate_id, p_flag);
  if f.id is null or f.fixed_at is null or f.fixed_by_associate is distinct from l.associate_id then return 'gone'; end if;
  if exists (select 1 from public.onhands_changes c where c.flag_id = f.id and c.status = 'ok' and c.was is not null) then
    return 'gone';
  end if;
  -- A clip strip or wing stack may have been moved since.
  v_spot := f.spot_id;
  if f.place like 'strip:%' then
    select spot_id into v_spot from public.clip_strips where id = split_part(f.place, ':', 2)::uuid and active;
  elsif f.place like 'stack:%' then
    select spot_id into v_spot from public.wing_stacks where id = split_part(f.place, ':', 2)::uuid and active;
  end if;
  -- Where it is now must still be one of their aisles.
  if not exists (select 1 from public.spots s join public.associate_aisles(l.associate_id) m on m.aisle_id = s.aisle_id
    where s.id = v_spot and s.active and s.other_department = '') then
    return 'gone';
  end if;
  begin
    update public.flags set fixed_at = null, fixed_by = null, spot_id = v_spot where id = f.id;
  exception when unique_violation then return 'taken';
  end;
  return 'ok';
end $$;
