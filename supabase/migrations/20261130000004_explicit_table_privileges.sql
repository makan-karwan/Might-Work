-- Make table privileges explicit, so they are the same on every database.
--
-- The earlier migrations relied on the platform's default privileges: the hosted project grants
-- the API roles almost nothing on new tables, but a local or CI database grants them everything.
-- This migration removes all API-role privileges on our tables and views, then grants exactly what
-- the access rules need. On the hosted project the end result is unchanged.

-- Start from nothing, now and for tables added later.
revoke all on all tables in schema public from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;

grant select on public.destinations to authenticated;

-- Users may change their name, but not their id or email.
grant select on public.profiles to authenticated;
grant update (name) on public.profiles to authenticated;

-- Trips are created through create_trip(); the organizer may edit the details.
grant select on public.trips to authenticated;
grant update (title, destination_id, start_date, end_date) on public.trips to authenticated;

-- Members are added through create_trip() and accept_invitation().
grant select on public.trip_members to authenticated;

-- Invitations are accepted through accept_invitation(), so they cannot be updated directly.
grant select, delete on public.invitations to authenticated;
grant insert (trip_id, email, invited_by) on public.invitations to authenticated;

grant select, insert, update, delete on public.itinerary_items to authenticated;
grant select, insert, update, delete on public.expenses to authenticated;

-- The change log is append-only.
grant select on public.change_log to authenticated;
grant insert (trip_id, user_id, action, item_id, item_title) on public.change_log to authenticated;

grant select on public.trip_overview to authenticated;
