-- Aisles whose two sides differ: each side can end on its own bay and start back from the front, with a
-- named landmark in the space or open floor. And the paint desk, an "aisle" labelled PD with three
-- locations. Everything is additive, so the app running now keeps working.
alter table public.aisles
  -- Set only where a side ends before bay_count says it does.
  add column last_odd int check (last_odd between 0 and 19 and last_odd % 2 = (last_odd > 0)::int),
  add column last_even int check (last_even between 0 and 20 and last_even % 2 = 0),
  -- How many bays back from the front each side starts, and what fills that space.
  add column odd_start int not null default 0 check (odd_start between 0 and 9),
  add column even_start int not null default 0 check (even_start between 0 and 9),
  add column odd_space text not null default '' check (length(odd_space) <= 24),
  add column even_space text not null default '' check (length(even_space) <= 24),
  drop constraint aisles_label_check,
  add constraint aisles_label_check check (label ~ '^[0-9]{1,2}(/[0-9]{1,2})?$' or (label = 'PD' and layout = 'desk')),
  drop constraint aisles_layout_check,
  add constraint aisles_layout_check check (layout in ('odd_even', 'one_run', 'desk'));

-- On the paint desk: a wing stack or a floor stack-out, and its place in the line.
alter table public.wing_stacks
  add column stand text not null default 'wing' check (stand in ('wing', 'stack_out')),
  add column line_no int check (line_no between 1 and 99);

-- save_aisle, with a last bay, a start and a landmark for each side.
create function public.save_aisle_layout(
  p_id uuid, p_department uuid, p_label text, p_note text, p_bay_count int, p_layout text,
  p_walk_side text, p_walk_after int, p_clip boolean, p_end_caps int[], p_side_caps int[],
  p_last_odd int, p_last_even int, p_odd_start int, p_even_start int, p_odd_space text, p_even_space text
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare v_id uuid;
begin
  if p_layout not in ('odd_even', 'one_run') then raise exception 'layout'; end if;
  v_id := public.save_aisle(p_id, p_department, p_label, p_note, p_bay_count, p_layout,
    p_walk_side, p_walk_after, p_clip, p_end_caps, p_side_caps);
  update public.aisles set last_odd = p_last_odd, last_even = p_last_even,
    odd_start = p_odd_start, even_start = p_even_start, odd_space = p_odd_space, even_space = p_even_space
  where id = v_id;
  if p_layout = 'odd_even' then
    update public.spots set active = false where aisle_id = v_id and kind = 'bay'
      and num > case when num % 2 = 1 then coalesce(p_last_odd, 20) else coalesce(p_last_even, 20) end;
  end if;
  return v_id;
end $$;

-- Adds a department's paint desk: PD-001 along the outside, PD-002 the spin-around, PD-003 behind it.
create function public.add_paint_desk(p_department uuid)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare v_id uuid;
begin
  insert into public.aisles (department_id, label, bay_count, layout, has_clip_strips)
  values (p_department, 'PD', 3, 'desk', false) returning id into v_id;
  insert into public.spots (aisle_id, kind, num, overhead_shelves, selling_shelves)
  values (v_id, 'bay', 1, 0, 0), (v_id, 'bay', 2, 0, 3), (v_id, 'bay', 3, 0, 4);
  return v_id;
end $$;

revoke execute on function public.save_aisle_layout, public.add_paint_desk from public, anon;
grant execute on function public.save_aisle_layout, public.add_paint_desk to authenticated;
