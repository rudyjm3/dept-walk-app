-- Printed shelf labels hold a 10 digit store code starting 98, not the UPC printed under the bars.
alter table public.barcode_items drop constraint barcode_items_barcode_check;
alter table public.barcode_items add constraint barcode_items_barcode_check
  check (barcode ~ '^([0-9]{8}|98[0-9]{8}|[0-9]{12,14})$');
