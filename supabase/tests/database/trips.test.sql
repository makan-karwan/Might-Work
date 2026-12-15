-- Trips: created with create_trip (US-05, P4 sequence diagram), visible only to members (NFR-03),
-- and edited only by the organizer.
begin;
\ir _setup.psql

select plan(39);

-- create_trip
select pg_temp.act_as('00000000-0000-0000-0000-00000000000e', 'eve@example.com');

select lives_ok(
  $$ select set_config('test.trip_id', public.create_trip(
       (select id from public.destinations where city = 'Test City'),
       current_date + 5, current_date + 9, 'Eve''s trip')::text, true) $$,
  'A logged-in user can create a trip'
);
select is(
  (select organizer_id from public.trips where id = current_setting('test.trip_id')::uuid),
  '00000000-0000-0000-0000-00000000000e'::uuid,
  'The creator is recorded as the organizer'
);
select results_eq(
  $$ select user_id, role from public.trip_members where trip_id = current_setting('test.trip_id')::uuid $$,
  $$ values ('00000000-0000-0000-0000-00000000000e'::uuid, 'organizer'::text) $$,
  'The creator is the only member, with the organizer role'
);
select is(
  (select title from public.trips where id = current_setting('test.trip_id')::uuid),
  'Eve''s trip',
  'The title is saved'
);
select lives_ok(
  $$ select public.create_trip((select id from public.destinations where city = 'Test City'), current_date, current_date) $$,
  'A one-day trip (start = end) without a title is allowed'
);
select throws_ok(
  $$ select public.create_trip((select id from public.destinations where city = 'Test City'), current_date + 9, current_date + 5) $$,
  '23514', 'The end date cannot be before the start date',
  'A trip cannot end before it starts'
);
select throws_ok(
  $$ select public.create_trip((select id from public.destinations where city = 'Test City'), current_date - 1, current_date + 5) $$,
  '23514', 'The start date cannot be in the past',
  'A trip cannot start in the past'
);
select is(
  (select title from public.trips where id = public.create_trip(
     (select id from public.destinations where city = 'Test City'), current_date + 1, current_date + 2, '   ')),
  null,
  'A blank title is saved as no title'
);
select results_eq(
  $$ select action, user_id from public.change_log where trip_id = current_setting('test.trip_id')::uuid $$,
  $$ values ('trip_created'::text, '00000000-0000-0000-0000-00000000000e'::uuid) $$,
  'Creating a trip is recorded in the change log as the creator'
);
select results_eq(
  $$ select city, member_count, item_count from public.trip_overview where id = current_setting('test.trip_id')::uuid $$,
  $$ values ('Test City'::text, 1::bigint, 0::bigint) $$,
  'The new trip appears in the creator''s overview'
);
select throws_ok(
  $$ select public.create_trip(-1, current_date, current_date + 1) $$,
  '23503', null,
  'A trip needs a destination that exists'
);
select throws_ok(
  $$ select public.create_trip((select id from public.destinations where city = 'Test City'), current_date, current_date + 1, repeat('x', 101)) $$,
  '23514', null,
  'A title longer than 100 characters is rejected'
);

select pg_temp.act_as_admin();
select throws_ok(
  $$ select public.create_trip((select id from public.destinations where city = 'Test City'), current_date, current_date + 1) $$,
  '42501', 'Not logged in',
  'create_trip refuses a caller with no user id'
);

select pg_temp.act_as(null);
select throws_ok(
  $$ select public.create_trip(1, current_date, current_date + 1) $$,
  '42501', null,
  'Visitors cannot create trips'
);

-- Who can see the test trip
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a', 'alice@example.com');
select results_eq(
  'select title from public.trips', array['Test trip'], 'The organizer sees the trip'
);
select results_eq(
  'select count(*)::int from public.trip_members', array[2], 'The organizer sees both members'
);

select pg_temp.act_as('00000000-0000-0000-0000-00000000000b', 'bob@example.com');
select results_eq('select title from public.trips', array['Test trip'], 'A member sees the trip');

select pg_temp.act_as('00000000-0000-0000-0000-00000000000c', 'carol@example.com');
select is_empty('select * from public.trips', 'Someone invited but not yet joined cannot see the trip');
select is_empty('select * from public.trip_members', 'Nor its member list');

select pg_temp.act_as(null);
select throws_ok('select * from public.trips', '42501', null, 'Visitors cannot read trips');

-- Editing the test trip
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b', 'bob@example.com');
update public.trips set title = 'Bob was here';
select results_eq('select title from public.trips', array['Test trip'], 'A member who is not the organizer cannot edit the trip');

select pg_temp.act_as('00000000-0000-0000-0000-00000000000a', 'alice@example.com');
select lives_ok(
  $$ update public.trips set title = 'Renamed', end_date = end_date + 1 $$,
  'The organizer can edit the trip'
);
select results_eq('select title from public.trips', array['Renamed'], 'The edit is saved');
select throws_ok(
  $$ update public.trips set end_date = start_date - 1 $$,
  '23514', null,
  'The organizer cannot make the trip end before it starts'
);
select throws_ok(
  $$ update public.trips set organizer_id = '00000000-0000-0000-0000-00000000000b' $$,
  '42501', null,
  'The organizer cannot be changed directly'
);
select throws_ok(
  $$ delete from public.trips $$,
  '42501', null,
  'Trips cannot be deleted directly (use delete_trip)'
);

-- Leaving and deleting trips
select pg_temp.act_as(null);
select throws_ok(
  $$ select public.leave_trip('10000000-0000-0000-0000-000000000001') $$,
  '42501', null,
  'Visitors cannot leave trips'
);
select throws_ok(
  $$ select public.delete_trip('10000000-0000-0000-0000-000000000001') $$,
  '42501', null,
  'Visitors cannot delete trips'
);

select pg_temp.act_as_admin();
select throws_ok(
  $$ select public.leave_trip('10000000-0000-0000-0000-000000000001') $$,
  '42501', 'Not logged in',
  'leave_trip refuses a caller with no user id'
);
select throws_ok(
  $$ select public.delete_trip('10000000-0000-0000-0000-000000000001') $$,
  '42501', 'Not logged in',
  'delete_trip refuses a caller with no user id'
);

select pg_temp.act_as('00000000-0000-0000-0000-00000000000e', 'eve@example.com');
select throws_ok(
  $$ select public.leave_trip('10000000-0000-0000-0000-000000000001') $$,
  'P0002', 'Trip not found',
  'A stranger cannot leave a trip they are not on'
);
select throws_ok(
  $$ select public.delete_trip('10000000-0000-0000-0000-000000000001') $$,
  'P0002', 'Trip not found',
  'A stranger cannot delete a trip they are not on'
);

select pg_temp.act_as('00000000-0000-0000-0000-00000000000b', 'bob@example.com');
select throws_ok(
  $$ select public.delete_trip('10000000-0000-0000-0000-000000000001') $$,
  '42501', 'Only the trip organizer can delete this trip',
  'A non-organizer member cannot delete the trip'
);
select lives_ok(
  $$ select public.leave_trip('10000000-0000-0000-0000-000000000001') $$,
  'A member can leave the trip'
);
select is_empty(
  $$ select 1 from public.trip_members where trip_id = '10000000-0000-0000-0000-000000000001' $$,
  'After leaving, the member no longer sees the trip membership'
);

select pg_temp.act_as('00000000-0000-0000-0000-00000000000a', 'alice@example.com');
select isnt_empty(
  $$ select 1 from public.trips where id = '10000000-0000-0000-0000-000000000001' $$,
  'The trip stays for the organizer after a member leaves'
);
select throws_ok(
  $$ select public.leave_trip('10000000-0000-0000-0000-000000000001') $$,
  '42501', 'The trip organizer cannot leave the trip',
  'The organizer cannot leave the trip'
);
select lives_ok(
  $$ select public.delete_trip('10000000-0000-0000-0000-000000000001') $$,
  'The organizer can delete the trip'
);
select is_empty(
  $$ select 1 from public.trips where id = '10000000-0000-0000-0000-000000000001' $$,
  'The deleted trip is gone'
);

select * from finish();
rollback;
