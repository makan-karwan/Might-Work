-- Issue #61: create trips and list my trips (US-05, US-08, T3).

-- create_trip now also refuses a start date in the past, and explains bad dates in words the
-- form can show. "Trip created" is logged by the change log trigger on trips.
create or replace function public.create_trip(
  p_destination_id bigint,
  p_start_date date,
  p_end_date date,
  p_title text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_trip_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Not logged in' using errcode = '42501';
  end if;

  if p_start_date < current_date then
    raise exception 'The start date cannot be in the past' using errcode = '23514';
  end if;

  if p_end_date < p_start_date then
    raise exception 'The end date cannot be before the start date' using errcode = '23514';
  end if;

  insert into public.trips (title, destination_id, organizer_id, start_date, end_date)
  values (nullif(trim(p_title), ''), p_destination_id, auth.uid(), p_start_date, p_end_date)
  returning id into new_trip_id;

  insert into public.trip_members (trip_id, user_id, role)
  values (new_trip_id, auth.uid(), 'organizer');

  return new_trip_id;
end;
$$;

-- The My trips cards also show how many itinerary items each trip has.
create or replace view public.trip_overview
with (security_invoker = true)
as
select
  t.id,
  t.title,
  t.start_date,
  t.end_date,
  t.organizer_id,
  t.created_at,
  d.id as destination_id,
  d.city,
  d.country,
  d.image_url,
  (select count(*) from public.trip_members m where m.trip_id = t.id) as member_count,
  case
    when current_date > t.end_date then 'completed'
    when current_date >= t.start_date then 'ongoing'
    when (select count(*) from public.trip_members m where m.trip_id = t.id) > 1 then 'planning'
    when exists (select 1 from public.invitations i where i.trip_id = t.id) then 'inviting'
    else 'draft'
  end as status,
  (select count(*) from public.itinerary_items i where i.trip_id = t.id) as item_count
from public.trips t
join public.destinations d on d.id = t.destination_id;
