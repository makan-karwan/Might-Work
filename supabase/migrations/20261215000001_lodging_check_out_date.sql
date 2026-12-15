-- US-09: a lodging item also records its check-out date. item_date is the check-in date.

-- Lodging saved before this change has no check-out date, so the column can be empty. The app asks
-- for it whenever lodging is added or edited.
alter table public.itinerary_items
  add column check_out_date date,
  add constraint itinerary_items_check_out_valid check (
    check_out_date is null or (kind = 'lodging' and check_out_date >= item_date)
  );

grant update (check_out_date) on public.itinerary_items to authenticated;

-- The check-out date must be within the trip's dates too.
create or replace function public.check_item_date()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  trip public.trips;
begin
  select * into trip from public.trips where id = new.trip_id;
  if not found then
    return new;
  end if;

  if new.item_date not between trip.start_date and trip.end_date then
    raise exception 'The date must be within the trip dates (% to %)', trip.start_date, trip.end_date
      using errcode = '23514';
  end if;
  if new.check_out_date not between trip.start_date and trip.end_date then
    raise exception 'The check-out date must be within the trip dates (% to %)',
      trip.start_date, trip.end_date
      using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger itinerary_items_check_date on public.itinerary_items;
create trigger itinerary_items_check_date
  before insert or update of item_date, check_out_date, trip_id on public.itinerary_items
  for each row execute function public.check_item_date();
