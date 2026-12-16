-- trip_overview: each trip's destination, member count and status from the P4 state machine
-- (Draft, Inviting, Planning, Ongoing, Completed).
begin;
\ir _setup.psql

select plan(16);

-- Draft -> Inviting on a new trip
select pg_temp.act_as('00000000-0000-0000-0000-00000000000e', 'eve@example.com');
select set_config('test.eve_trip', public.create_trip(
  (select id from public.destinations where city = 'Test City'), current_date + 10, current_date + 12)::text, true);

select results_eq(
  'select status, member_count from public.trip_overview',
  $$ values ('draft'::text, 1::bigint) $$,
  'A new trip with only the organizer is Draft'
);
select public.invite_to_trip(current_setting('test.eve_trip')::uuid, 'zed@example.com');
select results_eq(
  'select status from public.trip_overview', array['inviting'], 'After an invitation is sent it is Inviting'
);
select results_eq(
  'select city, country from public.trip_overview',
  $$ values ('Test City'::text, 'Testland'::text) $$,
  'The overview includes the destination'
);

-- Planning on the shared test trip
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a', 'alice@example.com');
select results_eq(
  'select title, status, member_count from public.trip_overview',
  $$ values ('Test trip'::text, 'planning'::text, 2::bigint) $$,
  'Once someone has joined, the trip is Planning, and members see only their own trips'
);

-- Date-driven states. Dates are changed as admin, then read back as Alice.
select pg_temp.act_as_admin();
update public.trips set start_date = current_date, end_date = current_date + 3
where id = '10000000-0000-0000-0000-000000000001';
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a', 'alice@example.com');
select results_eq('select status from public.trip_overview', array['ongoing'], 'On the start date the trip is Ongoing');

select pg_temp.act_as_admin();
update public.trips set start_date = current_date - 3, end_date = current_date
where id = '10000000-0000-0000-0000-000000000001';
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a', 'alice@example.com');
select results_eq('select status from public.trip_overview', array['ongoing'], 'On the end date the trip is still Ongoing');

select pg_temp.act_as_admin();
update public.trips set start_date = current_date - 3, end_date = current_date - 1
where id = '10000000-0000-0000-0000-000000000001';
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a', 'alice@example.com');
select results_eq('select status from public.trip_overview', array['completed'], 'The day after the end date it is Completed');

select pg_temp.act_as_admin();
update public.trips set start_date = current_date + 1, end_date = current_date + 2
where id = '10000000-0000-0000-0000-000000000001';
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a', 'alice@example.com');
select results_eq('select status from public.trip_overview', array['planning'], 'The day before the start date it is not yet Ongoing');

-- Date states take priority over membership states (the Upcoming superstate exit).
select pg_temp.act_as('00000000-0000-0000-0000-00000000000e', 'eve@example.com');
select set_config('test.solo_trip', public.create_trip(
  (select id from public.destinations where city = 'Test City'), current_date, current_date + 1)::text, true);
select results_eq(
  $$ select status from public.trip_overview where id = current_setting('test.solo_trip')::uuid $$,
  array['ongoing'],
  'A trip with only the organizer still becomes Ongoing when it starts'
);
select pg_temp.act_as_admin();
update public.trips set start_date = current_date - 5, end_date = current_date - 2
where id = current_setting('test.solo_trip')::uuid;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000e', 'eve@example.com');
select results_eq(
  $$ select status from public.trip_overview where id = current_setting('test.solo_trip')::uuid $$,
  array['completed'],
  'A trip with only the organizer still becomes Completed when it ends'
);

-- Item count for the My trips cards.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b', 'bob@example.com');
insert into public.itinerary_items (trip_id, kind, title, item_date, start_time, end_time)
values ('10000000-0000-0000-0000-000000000001', 'activity', 'Walk', current_date + 1, '09:00', '10:00'),
       ('10000000-0000-0000-0000-000000000001', 'activity', 'Lunch', current_date + 1, '12:00', '13:00');
select results_eq(
  $$ select item_count from public.trip_overview where id = '10000000-0000-0000-0000-000000000001' $$,
  array[2::bigint],
  'The overview counts the trip''s itinerary items'
);
select pg_temp.act_as('00000000-0000-0000-0000-00000000000e', 'eve@example.com');

-- Visibility
select results_eq(
  'select count(*)::int from public.trip_overview', array[2], 'A user sees only the trips they are on'
);
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c', 'carol@example.com');
select is_empty('select * from public.trip_overview', 'Someone invited but not yet joined sees no trips');
select pg_temp.act_as(null);
select throws_ok('select * from public.trip_overview', '42501', null, 'Visitors cannot read the overview');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a', 'alice@example.com');
select ok(
  not has_table_privilege('authenticated', 'public.trip_overview', 'insert, update, delete'),
  'The overview is read-only'
);

-- City photo (issue #56)
select pg_temp.act_as_admin();
update public.destinations
set image_url = 'https://upload.wikimedia.org/wikipedia/commons/a/ab/Test.jpg',
    image_credit = 'Jane Doe, CC BY-SA 4.0',
    image_source_url = 'https://commons.wikimedia.org/wiki/File:Test.jpg'
where city = 'Test City';
select pg_temp.act_as('00000000-0000-0000-0000-00000000000e', 'eve@example.com');
select results_eq(
  $$ select distinct image_credit || ' | ' || image_source_url from public.trip_overview $$,
  array['Jane Doe, CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Test.jpg'],
  'Trips return their city''s photo credit and its source'
);

select * from finish();
rollback;
