-- A supervisor can turn sales numbers (top and bottom, sales review) off for a department.
-- On by default, so the app in use keeps working. Saved figures are kept while it is off.

alter table public.departments add column sales_on boolean not null default true;

-- For associates: their aisles with sales numbers off, and whether to show the Top/Bottom tab.
-- The tab goes only when they have main aisles and every one of them is off.
create function public.associate_sales(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare l public.associate_logins := public.associate_of(p_token);
begin
  return (
    select jsonb_build_object(
      'off', coalesce(jsonb_agg(a.id) filter (where not d.sales_on), '[]'),
      'tab', coalesce(bool_or(d.sales_on) filter (where m.role = 'main'), true))
    from public.associate_aisles(l.associate_id) m
    join public.aisles a on a.id = m.aisle_id
    join public.departments d on d.id = a.department_id);
end $$;

revoke execute on function public.associate_sales(text) from public;
grant execute on function public.associate_sales(text) to anon, authenticated;
