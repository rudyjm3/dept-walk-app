-- A bay or cap that belongs to another department (for example Millwork in the last bays of a shared aisle).
-- It stays on the maps for orientation but is left out of walks, the bear tag audit and reports.
-- Empty means the spot is ours, so the app that is running now keeps working.
alter table public.spots add column other_department text not null default '' check (char_length(other_department) <= 24);
