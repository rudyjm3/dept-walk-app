-- A bay view mark can cover a whole shelf or overhead: 'shelf:s2:all'.
-- Apply only once the app that understands it is deployed: an older app cannot list such a mark.
alter table public.flags drop constraint flags_place_check;
alter table public.flags add constraint flags_place_check check (
  place ~ '^(shelf:(oh|s)[0-9]{1,2}:([0-3]|all)|(strip|stack):[0-9a-f-]{36}|walk:[a-z_]{1,40}|audit:tags)$');
