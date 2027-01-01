-- The number an end cap carries on the quarter's map, like a clip strip's CS number. Additive only.
alter table public.spots
  add column cap_number int check (cap_number between 1 and 999);
