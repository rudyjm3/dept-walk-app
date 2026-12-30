-- Stored issue names follow the new tag names, so an item opened before still matches what is tagged now.
-- Apply after the app with the new names is deployed.
create function public.new_issue_names(p text[]) returns text[]
language sql immutable set search_path = '' as $$
  select coalesce(array_agg(n order by first), '{}') from (
    select case i
    when 'Shelf maintenance and signage' then 'Shelf maintenance'
    when 'Not striped' then 'Shelf maintenance'
    when 'Needs fixing' then 'Shelf maintenance'
    when 'Signage' then 'Sign or price label issue'
    when 'Price sign missing' then 'Sign or price label issue'
    when 'Sign missing' then 'Sign or price label issue'
    when 'Needs filling' then 'Needs pack down'
    when 'In stock / needs filling' then 'Needs pack down'
    when 'Overhead: different product behind' then 'Different product behind'
    when 'Overhead: tags missing' then 'Missing inventory tag'
    when 'Overhead condition' then 'Overhead maintenance'
    when 'Pull forward to show SKU' then 'Pull overstock forward'
    when 'Home and secondary locations' then 'Wrong location'
    when 'Wrong or no location' then 'Wrong location'
    when 'Old secondary location' then 'Wrong location'
    when 'Not where mapped' then 'Wrong location'
    when 'No location' then 'Home location needed'
    when 'Not found on floor' then 'Not located'
    when 'Needs to be removed' then 'Remove'
    when 'Clip strips' then 'Clip strip'
    when 'Wing stacks' then 'Wing stack'
    when 'Clean and clear' then 'Clean-up needed'
    else i end as n, min(o) as first
    from unnest(p) with ordinality as u(i, o) group by 1) x $$;

update public.flags set issues = public.new_issue_names(issues) where issues <> public.new_issue_names(issues);
update public.walk_check_spots set issues = public.new_issue_names(issues) where issues <> public.new_issue_names(issues);
update public.flags f set absorbed = (
  select jsonb_agg(jsonb_set(a, '{issues}', to_jsonb(public.new_issue_names(array(select jsonb_array_elements_text(a->'issues'))))) order by o)
  from jsonb_array_elements(f.absorbed) with ordinality as e(a, o))
where jsonb_array_length(f.absorbed) > 0;

drop function public.new_issue_names(text[]);
