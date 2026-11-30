-- Database tests for T1: sign-up trigger, trip creation, invitations and row level security
-- (NFR-03). Run with `pnpm db:test`. Everything runs in a transaction and is rolled back.
begin;
create extension if not exists pgtap with schema extensions;
-- On a hosted project the runner logs in as cli_login_postgres, which cannot use the extensions
-- schema where pgTAP lives. Run as postgres so the pgTAP functions are found.
set local role postgres;
set local search_path = public, extensions;

select plan(17);

-- Three users: Alice organizes a trip, Bob is invited, Eve is a stranger.
insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-0000-0000-00000000000a', 'Alice@example.com', '{"name": "Alice"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000000b', 'bob@example.com', '{"name": "Bob"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000000e', 'eve@example.com', '{}', 'authenticated', 'authenticated');

insert into public.destinations (city, country) values ('Test City', 'Testland');

-- Sign-up creates a profile with the name from the metadata and a lower-case email.
select is(
  (select name || ' ' || email from public.profiles where id = '00000000-0000-0000-0000-00000000000a'),
  'Alice alice@example.com',
  'Sign-up creates a profile with name and lower-case email'
);
select is(
  (select name from public.profiles where id = '00000000-0000-0000-0000-00000000000e'),
  'eve',
  'A missing name falls back to the start of the email'
);

-- Act as Alice.
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-00000000000a", "email": "alice@example.com", "role": "authenticated"}';

select throws_ok(
  $$ select public.create_trip((select id from public.destinations where city = 'Test City'), '2030-05-10', '2030-05-01') $$,
  '23514',
  null,
  'A trip cannot end before it starts'
);

select lives_ok(
  $$ select public.create_trip((select id from public.destinations where city = 'Test City'), '2030-05-01', '2030-05-10', 'Spring trip') $$,
  'A logged-in user can create a trip'
);

select is(
  (select role from public.trip_members where user_id = '00000000-0000-0000-0000-00000000000a'),
  'organizer',
  'The creator is added as the organizer'
);
select is((select status from public.trip_overview), 'draft', 'A new trip is in Draft');

select lives_ok(
  $$ insert into public.invitations (trip_id, email) values ((select id from public.trips), 'bob@example.com') $$,
  'The organizer can invite by email'
);
-- Remember the invitation id for later, when acting as users who cannot see it.
do $$ begin perform set_config('test.invitation_id', (select id::text from public.invitations), true); end $$;
select is((select status from public.trip_overview), 'inviting', 'After an invitation the trip is Inviting');

select throws_ok(
  $$ insert into public.invitations (trip_id, email) values ((select id from public.trips), 'bob@example.com') $$,
  '23505',
  null,
  'The same email cannot be invited twice to a trip'
);

select lives_ok(
  $$ insert into public.itinerary_items (trip_id, kind, title, item_date, start_time, end_time)
     values ((select id from public.trips), 'activity', 'Museum', '2030-05-02', '10:00', '12:00') $$,
  'A member can add an itinerary item'
);

-- Act as Eve, who is not on the trip.
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-00000000000e", "email": "eve@example.com", "role": "authenticated"}';

select is_empty('select * from public.trips', 'A stranger cannot see the trip');
select is_empty('select * from public.itinerary_items', 'A stranger cannot see its items');
select throws_ok(
  $$ insert into public.itinerary_items (trip_id, kind, title, item_date, start_time, end_time)
     values ('00000000-0000-0000-0000-000000000000', 'activity', 'Hack', '2030-05-02', '10:00', '12:00') $$,
  '42501',
  null,
  'A stranger cannot add items'
);
select throws_ok(
  $$ select public.accept_invitation(current_setting('test.invitation_id')::uuid) $$,
  'P0002',
  null,
  'A stranger cannot accept someone else''s invitation'
);

-- Act as Bob, who was invited.
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-00000000000b", "email": "bob@example.com", "role": "authenticated"}';

select lives_ok(
  $$ select public.accept_invitation(current_setting('test.invitation_id')::uuid) $$,
  'The invited person can accept'
);
select is((select status from public.trip_overview), 'planning', 'After someone joins the trip is Planning');
select is(
  (select count(*)::int from public.itinerary_items),
  1,
  'A new member sees the existing items'
);

select * from finish();
rollback;
