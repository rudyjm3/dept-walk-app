-- A wing stack can be tagged on a bay before its type is known.
alter table public.wing_stacks alter column type_id drop not null;

-- Tags many bays at once: a clip strip on a post and/or a wing stack on a side, with no details yet.
-- Bays that already have one there are left as they are. Returns how many were added.
create function public.tag_bays(p_spots uuid[], p_strip text default null, p_stack text default null)
returns int language plpgsql security invoker set search_path = '' as $$
declare n int := 0; k int;
begin
  if p_strip in ('left', 'right') then
    insert into public.clip_strips (spot_id, post)
    select s.id, p_strip from public.spots s
    where s.id = any (p_spots) and s.kind = 'bay' and s.active
      and not exists (select 1 from public.clip_strips c where c.spot_id = s.id and c.post = p_strip and c.active);
    get diagnostics k = row_count; n := n + k;
  end if;
  if p_stack in ('left', 'right') then
    insert into public.wing_stacks (spot_id, side)
    select s.id, p_stack from public.spots s
    where s.id = any (p_spots) and s.kind = 'bay' and s.active
      and not exists (select 1 from public.wing_stacks w where w.spot_id = s.id and w.active);
    get diagnostics k = row_count; n := n + k;
  end if;
  return n;
end $$;
revoke execute on function public.tag_bays from public, anon;
grant execute on function public.tag_bays to authenticated;
