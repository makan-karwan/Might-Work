-- Issue #56 / US-04: a photo of each destination city, with the credit its licence asks for.
--
-- The server looks the photo up on Wikimedia Commons the first time a trip goes to a city, and
-- saves it here so every later trip to the city reuses it (lib/city-photos.ts). Users cannot
-- change destinations; the server saves the photo with the secret key (service_role).

alter table public.destinations
  -- "Jane Doe, CC BY-SA 4.0": the author and licence, to show next to the photo.
  add column image_credit text,
  -- The photo's page on Wikimedia Commons, for the credit to link to.
  add column image_source_url text,
  -- When the server last looked for a photo, so a city without one is not looked up on every trip.
  add column image_checked_at timestamptz;

-- Only what the photo look-up needs: read the city, and save its photo. A local or CI database
-- grants service_role everything and the hosted project nothing, so start from nothing on both.
revoke all on public.destinations from service_role;
grant select on public.destinations to service_role;
grant update (image_url, image_credit, image_source_url, image_checked_at)
  on public.destinations to service_role;

-- Trips return the photo's credit with the photo.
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
  (select count(*) from public.itinerary_items i where i.trip_id = t.id) as item_count,
  d.image_credit,
  d.image_source_url
from public.trips t
join public.destinations d on d.id = t.destination_id;
