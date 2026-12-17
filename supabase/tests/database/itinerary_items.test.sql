-- Itinerary items: any member can add, edit, delete and view them (US-09 to US-12).
begin;
\ir _setup.psql

select plan(46);

-- Adding
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b', 'bob@example.com');

select lives_ok(
  $$ insert into public.itinerary_items (id, trip_id, kind, title, item_date, start_time, end_time, location, note, url)
     values ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'activity', 'Museum',
             current_date + 31, '10:00', '12:00', 'Old town', 'Buy tickets online', 'https://example.com') $$,
  'A member can add an item with a note and a link (US-09, US-14)'
);
select is(
  (select created_by from public.itinerary_items where id = '30000000-0000-0000-0000-000000000001'),
  '00000000-0000-0000-0000-00000000000b'::uuid,
  'The item records who added it'
);
select throws_ok(
  $$ insert into public.itinerary_items (trip_id, kind, title, item_date, start_time, end_time, created_by)
     values ('10000000-0000-0000-0000-000000000001', 'activity', 'Spoof', current_date + 31, '10:00', '11:00',
             '00000000-0000-0000-0000-00000000000a') $$,
  '42501', null,
  'A member cannot add an item in someone else''s name'
);
select throws_ok(
  $$ insert into public.itinerary_items (trip_id, kind, title, item_date, start_time, end_time)
     values ('10000000-0000-0000-0000-000000000001', 'activity', 'Backwards', current_date + 31, '12:00', '10:00') $$,
  '23514', null,
  'An item cannot end before it starts'
);
select throws_ok(
  $$ insert into public.itinerary_items (trip_id, kind, title, item_date, start_time, end_time)
     values ('10000000-0000-0000-0000-000000000001', 'activity', 'Zero', current_date + 31, '10:00', '10:00') $$,
  '23514', null,
  'An item cannot end at the moment it starts'
);
select throws_ok(
  $$ insert into public.itinerary_items (trip_id, kind, title, item_date, start_time, end_time)
     values ('10000000-0000-0000-0000-000000000001', 'party', 'Wrong kind', current_date + 31, '10:00', '11:00') $$,
  '23514', null,
  'The kind must be transport, lodging or activity'
);
select throws_ok(
  $$ insert into public.itinerary_items (trip_id, kind, title, item_date, start_time, end_time)
     values ('10000000-0000-0000-0000-000000000001', 'lodging', '', current_date + 31, '10:00', '11:00') $$,
  '23514', null,
  'An item needs a title'
);

-- Limits on the free text (issue #116)
select throws_ok(
  $$ insert into public.itinerary_items (trip_id, kind, title, item_date, start_time, end_time, location)
     values ('10000000-0000-0000-0000-000000000001', 'activity', 'Limits', current_date + 31, '10:00', '11:00', repeat('x', 201)) $$,
  '23514', null,
  'A location cannot be longer than 200 characters'
);
select lives_ok(
  $$ insert into public.itinerary_items (trip_id, kind, title, item_date, start_time, end_time, location)
     values ('10000000-0000-0000-0000-000000000001', 'activity', 'Limits', current_date + 31, '10:00', '11:00', repeat('x', 200)) $$,
  'A location of 200 characters is allowed'
);
select throws_ok(
  $$ insert into public.itinerary_items (trip_id, kind, title, item_date, start_time, end_time, note)
     values ('10000000-0000-0000-0000-000000000001', 'activity', 'Limits', current_date + 31, '10:00', '11:00', repeat('x', 2001)) $$,
  '23514', null,
  'A note cannot be longer than 2000 characters'
);
select lives_ok(
  $$ insert into public.itinerary_items (trip_id, kind, title, item_date, start_time, end_time, note)
     values ('10000000-0000-0000-0000-000000000001', 'activity', 'Limits', current_date + 31, '10:00', '11:00', repeat('x', 2000)) $$,
  'A note of 2000 characters is allowed'
);
select throws_ok(
  $$ insert into public.itinerary_items (trip_id, kind, title, item_date, start_time, end_time, url)
     values ('10000000-0000-0000-0000-000000000001', 'activity', 'Limits', current_date + 31, '10:00', '11:00', 'ftp://example.com/file') $$,
  '23514', null,
  'A link must start with http or https (ftp is refused)'
);
select throws_ok(
  $$ insert into public.itinerary_items (trip_id, kind, title, item_date, start_time, end_time, url)
     values ('10000000-0000-0000-0000-000000000001', 'activity', 'Limits', current_date + 31, '10:00', '11:00', 'javascript:alert(1)') $$,
  '23514', null,
  'A javascript: link is refused'
);
select throws_ok(
  $$ insert into public.itinerary_items (trip_id, kind, title, item_date, start_time, end_time, url)
     values ('10000000-0000-0000-0000-000000000001', 'activity', 'Limits', current_date + 31, '10:00', '11:00', 'https://example.com/' || repeat('x', 2029)) $$,
  '23514', null,
  'A link cannot be longer than 2048 characters'
);
select lives_ok(
  $$ insert into public.itinerary_items (trip_id, kind, title, item_date, start_time, end_time, url)
     values ('10000000-0000-0000-0000-000000000001', 'activity', 'Limits', current_date + 31, '10:00', '11:00', 'https://example.com/' || repeat('x', 2028)) $$,
  'A link of 2048 characters is allowed'
);
select lives_ok(
  $$ insert into public.itinerary_items (trip_id, kind, title, item_date, start_time, end_time, url)
     values ('10000000-0000-0000-0000-000000000001', 'activity', 'Limits', current_date + 31, '10:00', '11:00', 'HTTPS://Example.com/Booking') $$,
  'The link scheme can be in capital letters'
);
select throws_ok(
  $$ update public.itinerary_items set url = 'mailto:a@example.com' where id = '30000000-0000-0000-0000-000000000001' $$,
  '23514', null,
  'An edit cannot save a link that is not http or https'
);
delete from public.itinerary_items where title = 'Limits';

-- Transport items keep their form of transport and route (issue #64).
select lives_ok(
  $$ insert into public.itinerary_items (id, trip_id, kind, title, item_date, start_time, end_time,
                                         transport_mode, depart_from, arrive_at)
     values ('30000000-0000-0000-0000-000000000005', '10000000-0000-0000-0000-000000000001', 'transport',
             'Flight to the coast', current_date + 32, '06:00', '07:30', 'flight', 'Erbil', 'Antalya') $$,
  'A member can add a transport item with its form of transport and route'
);
select throws_ok(
  $$ insert into public.itinerary_items (trip_id, kind, title, item_date, start_time, end_time, transport_mode)
     values ('10000000-0000-0000-0000-000000000001', 'transport', 'Bus', current_date + 32, '06:00', '07:00', 'bus') $$,
  '23514', null,
  'A transport item needs where it leaves from and where it goes'
);
select throws_ok(
  $$ insert into public.itinerary_items (trip_id, kind, title, item_date, start_time, end_time,
                                         transport_mode, depart_from, arrive_at)
     values ('10000000-0000-0000-0000-000000000001', 'transport', 'Rocket', current_date + 32, '06:00', '07:00',
             'rocket', 'A', 'B') $$,
  '23514', null,
  'The form of transport must be one of the known kinds'
);
select throws_ok(
  $$ insert into public.itinerary_items (trip_id, kind, title, item_date, start_time, end_time, transport_mode)
     values ('10000000-0000-0000-0000-000000000001', 'activity', 'Tour', current_date + 32, '06:00', '07:00', 'bus') $$,
  '23514', null,
  'Only transport items have a form of transport'
);

-- Lodging also records a check-out date (US-09). The trip is 30 to 40 days from now.
select lives_ok(
  $$ insert into public.itinerary_items (id, trip_id, kind, title, item_date, start_time, end_time, check_out_date)
     values ('30000000-0000-0000-0000-000000000006', '10000000-0000-0000-0000-000000000001', 'lodging', 'Hotel',
             current_date + 31, '14:00', '15:00', current_date + 34) $$,
  'A member can add lodging with a check-out date'
);
select lives_ok(
  $$ update public.itinerary_items set check_out_date = current_date + 40
     where id = '30000000-0000-0000-0000-000000000006' $$,
  'The check-out date can be changed, up to the last day of the trip'
);
select throws_ok(
  $$ update public.itinerary_items set check_out_date = current_date + 30
     where id = '30000000-0000-0000-0000-000000000006' $$,
  '23514', null,
  'The check-out date cannot be before the check-in date'
);
select throws_like(
  $$ update public.itinerary_items set check_out_date = current_date + 41
     where id = '30000000-0000-0000-0000-000000000006' $$,
  'The check-out date must be within the trip dates%',
  'The check-out date cannot be after the trip ends'
);
select throws_ok(
  $$ insert into public.itinerary_items (trip_id, kind, title, item_date, start_time, end_time, check_out_date)
     values ('10000000-0000-0000-0000-000000000001', 'activity', 'Tour', current_date + 31, '14:00', '15:00',
             current_date + 32) $$,
  '23514', null,
  'Only lodging has a check-out date'
);
select lives_ok(
  $$ update public.itinerary_items set check_out_date = null where id = '30000000-0000-0000-0000-000000000006' $$,
  'Lodging without a check-out date, saved before it existed, stays valid'
);
delete from public.itinerary_items where id = '30000000-0000-0000-0000-000000000006';

-- Dates must be within the trip (30 to 40 days from now).
select throws_ok(
  $$ insert into public.itinerary_items (trip_id, kind, title, item_date, start_time, end_time)
     values ('10000000-0000-0000-0000-000000000001', 'activity', 'Too early', current_date + 29, '10:00', '11:00') $$,
  '23514', null,
  'An item cannot be before the trip starts'
);
select throws_ok(
  $$ insert into public.itinerary_items (trip_id, kind, title, item_date, start_time, end_time)
     values ('10000000-0000-0000-0000-000000000001', 'activity', 'Too late', current_date + 41, '10:00', '11:00') $$,
  '23514', null,
  'An item cannot be after the trip ends'
);
select lives_ok(
  $$ insert into public.itinerary_items (trip_id, kind, title, item_date, start_time, end_time)
     values ('10000000-0000-0000-0000-000000000001', 'activity', 'Overlapping visit', current_date + 31,
             '11:00', '13:00') $$,
  'Overlapping items are allowed (the page only warns)'
);
delete from public.itinerary_items where title = 'Overlapping visit';

-- Viewing
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a', 'alice@example.com');
select results_eq(
  $$ select title, transport_mode, depart_from, arrive_at from public.itinerary_items
     order by item_date, start_time $$,
  $$ values ('Museum'::text, null::text, null::text, null::text),
            ('Flight to the coast', 'flight', 'Erbil', 'Antalya') $$,
  'Other members see the items, with transport details'
);

select pg_temp.act_as('00000000-0000-0000-0000-00000000000c', 'carol@example.com');
select is_empty('select * from public.itinerary_items', 'Someone invited but not yet joined cannot see items');

select pg_temp.act_as('00000000-0000-0000-0000-00000000000e', 'eve@example.com');
select is_empty('select * from public.itinerary_items', 'A stranger cannot see items');

select pg_temp.act_as(null);
select throws_ok('select * from public.itinerary_items', '42501', null, 'Visitors cannot read items');

-- A stranger cannot change anything
select pg_temp.act_as('00000000-0000-0000-0000-00000000000e', 'eve@example.com');
select throws_ok(
  $$ insert into public.itinerary_items (trip_id, kind, title, item_date, start_time, end_time)
     values ('10000000-0000-0000-0000-000000000001', 'activity', 'Intruder', current_date + 31, '10:00', '11:00') $$,
  '42501', null,
  'A stranger cannot add items'
);
update public.itinerary_items set title = 'Hacked';
delete from public.itinerary_items;

-- Editing
select pg_temp.act_as_admin();
select results_eq(
  'select title from public.itinerary_items order by title',
  array['Flight to the coast', 'Museum'],
  'A stranger cannot edit or delete items'
);
update public.itinerary_items set updated_at = '2000-01-01' where id = '30000000-0000-0000-0000-000000000001';

select pg_temp.act_as('00000000-0000-0000-0000-00000000000a', 'alice@example.com');
select lives_ok(
  $$ update public.itinerary_items set title = 'Art museum', start_time = '09:00'
     where id = '30000000-0000-0000-0000-000000000001' $$,
  'Any member can edit an item, not only the one who added it (US-10)'
);
select results_eq(
  $$ select title, start_time from public.itinerary_items where id = '30000000-0000-0000-0000-000000000001' $$,
  $$ values ('Art museum'::text, '09:00'::time) $$,
  'The edit is saved'
);
select ok(
  (select updated_at > '2000-01-01' from public.itinerary_items where id = '30000000-0000-0000-0000-000000000001'),
  'Editing an item updates updated_at'
);
select throws_ok(
  $$ update public.itinerary_items set end_time = '08:00' where id = '30000000-0000-0000-0000-000000000001' $$,
  '23514', null,
  'An edit cannot make the item end before it starts'
);
select throws_ok(
  $$ update public.itinerary_items set item_date = current_date + 50 where id = '30000000-0000-0000-0000-000000000001' $$,
  '23514', null,
  'An edit cannot move the item outside the trip dates'
);
select lives_ok(
  $$ update public.itinerary_items set transport_mode = 'train', arrive_at = 'Istanbul'
     where id = '30000000-0000-0000-0000-000000000005' $$,
  'A transport item''s form of transport and route can be edited'
);
select throws_ok(
  $$ update public.itinerary_items set created_by = '00000000-0000-0000-0000-00000000000a'
     where id = '30000000-0000-0000-0000-000000000001' $$,
  '42501', null,
  'Who added an item cannot be changed'
);

-- An item cannot be moved to a trip the member is not on.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000e', 'eve@example.com');
select set_config('test.eve_trip', public.create_trip(
  (select id from public.destinations where city = 'Test City'), current_date + 1, current_date + 2)::text, true);
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a', 'alice@example.com');
select throws_ok(
  $$ update public.itinerary_items set trip_id = current_setting('test.eve_trip')::uuid
     where id = '30000000-0000-0000-0000-000000000001' $$,
  '42501', null,
  'An item cannot be moved to a trip the member is not on'
);

-- Deleting
select lives_ok(
  $$ delete from public.itinerary_items where id = '30000000-0000-0000-0000-000000000001' $$,
  'Any member can delete an item (US-11)'
);
select is_empty(
  $$ select * from public.itinerary_items where id = '30000000-0000-0000-0000-000000000001' $$,
  'The deleted item is gone'
);

select * from finish();
rollback;
