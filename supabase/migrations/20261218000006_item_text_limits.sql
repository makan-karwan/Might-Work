-- Issue #116: limits on the free text of itinerary items. Members can write to the table directly,
-- so without these a multi-megabyte note or a "javascript:" link could be stored. The app already
-- applies the same limits (apps/web/lib/itinerary.ts); this makes the database enforce them too.
--
-- First fix rows saved before this change, so the constraints can be added as normal (validated)
-- ones. A "not valid" constraint would still be checked every time an old row is updated, so one
-- old long note would make its creator's account deletion (which sets created_by to null) fail.
-- Text over a limit is cut; a link that is too long or is not http(s) is removed.

update public.itinerary_items
set location = left(location, 200),
    note = left(note, 2000),
    url = case when char_length(url) > 2048 or url !~* '^https?://' then null else url end
where char_length(location) > 200
   or char_length(note) > 2000
   or char_length(url) > 2048
   or url !~* '^https?://';

alter table public.itinerary_items
  add constraint itinerary_items_location_length check (char_length(location) <= 200),
  add constraint itinerary_items_note_length check (char_length(note) <= 2000),
  add constraint itinerary_items_url_length check (char_length(url) <= 2048),
  -- Only web links: http or https, in any letter case.
  add constraint itinerary_items_url_scheme check (url ~* '^https?://');
