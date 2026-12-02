-- Give logged-in users access to the tables. The hosted project does not grant this automatically
-- for new tables, so without these grants every request fails with "permission denied".
-- Row level security (initial schema) still decides which rows each user may touch; these grants
-- only decide which operations and columns are possible at all. Anonymous users get nothing.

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
