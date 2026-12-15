-- A bay that belongs to another department takes no new problems and none are reopened on it,
-- whichever path tries (a stale form, an edited or deleted walk, the audit).
create function public.keep_other_department_flags_closed() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if new.fixed_at is null and exists (
    select 1 from public.spots s where s.id = new.spot_id and s.other_department <> ''
  ) then
    if tg_op = 'INSERT' then raise exception 'That bay belongs to another department.'; end if;
    new.fixed_at := old.fixed_at;
    new.fixed_by := old.fixed_by;
  end if;
  return new;
end $$;

create trigger flags_other_department before insert or update on public.flags
for each row execute function public.keep_other_department_flags_closed();
