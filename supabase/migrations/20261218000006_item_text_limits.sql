-- Issue #116: limits on the free text of itinerary items. Members can write to the table directly,
-- so without these a multi-megabyte note or a "javascript:" link could be stored. The app already
-- applies the same limits (apps/web/lib/itinerary.ts); this makes the database enforce them too.
--
-- not valid: rows saved before this change are not checked, so a long note or an odd link already
-- on the hosted database cannot make this migration fail. New rows and edits are checked.

alter table public.itinerary_items
  add constraint itinerary_items_location_length check (char_length(location) <= 200) not valid,
  add constraint itinerary_items_note_length check (char_length(note) <= 2000) not valid,
  add constraint itinerary_items_url_length check (char_length(url) <= 2048) not valid,
  -- Only web links: http or https, in any letter case.
  add constraint itinerary_items_url_scheme check (url ~* '^https?://') not valid;
