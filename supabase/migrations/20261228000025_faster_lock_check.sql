-- The lock check gives one answer for a whole request, but as a bare function call it ran again
-- for every row read. Inside a select it runs once per query, as owner_only already does.
-- The rule itself is unchanged, and altering it in place leaves no moment without it.
do $$
declare p record;
begin
  for p in select tablename from pg_policies
    where schemaname = 'public' and policyname = 'not_while_locked'
  loop
    execute format('alter policy not_while_locked on public.%I
      using (not (select public.session_locked())) with check (not (select public.session_locked()))', p.tablename);
  end loop;
end $$;

-- Completed items are never deleted, so this list only grows; lists and maps read it by bay.
create index if not exists flags_by_spot on public.flags (spot_id, fixed_at);
