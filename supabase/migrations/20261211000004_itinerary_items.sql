-- Issue #64: add, edit, delete and list itinerary items (US-09 to US-14, T4).
--
-- Transport items now keep their form of transport and their route, and every item's date must be
-- within its trip's dates. "added / edited / deleted ..." is logged by the change log triggers.
-- Overlapping items are allowed: the page warns about them but still saves (US-13).

alter table public.itinerary_items
  add column transport_mode text
    check (transport_mode in ('flight', 'train', 'bus', 'car', 'taxi', 'ferry', 'walk')),
  add column depart_from text check (char_length(depart_from) between 1 and 200),
  add column arrive_at text check (char_length(arrive_at) between 1 and 200);

-- Transport items need all three; lodging and activities have none.
-- not valid: transport items saved before this change have no route yet, so only check new rows
-- and edits.
alter table public.itinerary_items add constraint itinerary_items_transport_details check (
  case
    when kind = 'transport'
      then transport_mode is not null and depart_from is not null and arrive_at is not null
    else transport_mode is null and depart_from is null and arrive_at is null
  end
) not valid;

-- An item's date must be within its trip's dates. Runs as the caller, so for a trip they cannot
-- see it does nothing and the access rules refuse the change instead.
create function public.check_item_date()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  trip public.trips;
begin
  select * into trip from public.trips where id = new.trip_id;
  if found and new.item_date not between trip.start_date and trip.end_date then
    raise exception 'The date must be within the trip dates (% to %)', trip.start_date, trip.end_date
      using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke execute on function public.check_item_date() from public, anon, authenticated;

create trigger itinerary_items_check_date
  before insert or update of item_date, trip_id on public.itinerary_items
  for each row execute function public.check_item_date();

-- Members edit an item's details, but not which trip it is on or who added it.
revoke update on public.itinerary_items from authenticated;
grant update (
  kind, title, item_date, start_time, end_time, location, note, url,
  transport_mode, depart_from, arrive_at
) on public.itinerary_items to authenticated;
