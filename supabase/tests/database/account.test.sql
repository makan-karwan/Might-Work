-- Deleting an account (US-03, NFR-04), destinations, and the health check.
begin;
\ir _setup.psql

select plan(33);

-- Give Bob some data on the test trip, so we can check what happens to it.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b', 'bob@example.com');
-- The hike has text at the length limits (issue #116): clearing created_by updates the item, which
-- must not trip over the limits.
insert into public.itinerary_items (id, trip_id, kind, title, item_date, start_time, end_time, location, note, url)
values ('30000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', 'activity', 'Hike',
        current_date + 32, '07:00', '11:00', repeat('x', 200), repeat('y', 2000),
        'https://example.com/' || repeat('z', 2028));
insert into public.expenses (id, trip_id, amount, description)
values ('40000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 20, 'Snacks');

-- Bob joined from an invitation, which is in the log with his email. Sam is invited too.
select pg_temp.act_as_admin();
insert into public.invitations (trip_id, email, invited_by, status) values
  ('10000000-0000-0000-0000-000000000001', 'bob@example.com', '00000000-0000-0000-0000-00000000000a', 'accepted'),
  ('10000000-0000-0000-0000-000000000001', 'sam@example.com', '00000000-0000-0000-0000-00000000000a', 'pending');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b', 'bob@example.com');

-- Bob deletes his account.
select lives_ok('select public.delete_account()', 'A logged-in user can delete their account');

select pg_temp.act_as_admin();
select is_empty(
  $$ select * from auth.users where id = '00000000-0000-0000-0000-00000000000b' $$,
  'The login is removed, so they can no longer log in'
);
select is_empty(
  $$ select * from public.profiles where id = '00000000-0000-0000-0000-00000000000b' $$,
  'Their name and email are erased (NFR-04)'
);
select is_empty(
  $$ select * from public.trip_members where user_id = '00000000-0000-0000-0000-00000000000b' $$,
  'They are removed from their trips'
);
select results_eq(
  $$ select title, created_by is null from public.itinerary_items where id = '30000000-0000-0000-0000-000000000003' $$,
  $$ values ('Hike'::text, true) $$,
  'Items they added stay on the trip without their name'
);
select results_eq(
  $$ select char_length(location), char_length(note), char_length(url) from public.itinerary_items
     where id = '30000000-0000-0000-0000-000000000003' $$,
  $$ values (200, 2000, 2048) $$,
  'Deleting the account of someone who added an item with long text works, and the text stays'
);
select results_eq(
  $$ select amount, paid_by is null from public.expenses where id = '40000000-0000-0000-0000-000000000002' $$,
  $$ values (20::numeric, true) $$,
  'Expenses they paid stay on the trip without their name'
);
select results_eq(
  $$ select item_title, user_id is null from public.change_log where action = 'item_added' $$,
  $$ values ('Hike'::text, true) $$,
  'Log entries stay without their name'
);
select is_empty(
  $$ select * from public.invitations where email = 'bob@example.com' $$,
  'Invitations to their email are erased (NFR-04)'
);
select is_empty(
  $$ select * from public.change_log
     where item_title ilike '%bob%' or summary ilike '%bob%' $$,
  'No log entry keeps their name or email (NFR-04)'
);
select results_eq(
  $$ select summary from public.change_log where action = 'member_invited' order by summary $$,
  $$ values ('invited a former member'::text), ('invited carol@example.com'), ('invited sam@example.com') $$,
  'Their invitation stays in the log without the email, and other invitations are untouched'
);
select results_eq(
  $$ select summary, item_title from public.change_log
     where action = 'member_joined' and item_id = '00000000-0000-0000-0000-00000000000b' $$,
  $$ values ('joined the trip'::text, 'a former member'::text) $$,
  'Their "joined the trip" entry stays without their name'
);

-- The organizer deletes their account: the trip survives for the remaining members.
insert into public.trip_members (trip_id, user_id, role)
values ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000c', 'member');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a', 'alice@example.com');
select lives_ok('select public.delete_account()', 'The organizer can delete their account');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c', 'carol@example.com');
select results_eq(
  'select title, organizer_id is null from public.trips',
  $$ values ('Test trip'::text, true) $$,
  'The trip stays for the other members, with no organizer'
);
select results_eq(
  $$ select invited_by is null from public.invitations where email = 'carol@example.com' $$,
  array[true],
  'Invitations they sent stay without their name'
);

-- Deleting needs a logged-in user.
select pg_temp.act_as_admin();
select throws_ok('select public.delete_account()', '42501', 'Not logged in', 'delete_account refuses a caller with no user id');
select pg_temp.act_as(null);
select throws_ok('select public.delete_account()', '42501', null, 'Visitors cannot call delete_account');
select pg_temp.act_as_admin();
select results_eq(
  'select count(*)::int from auth.users where id in (''00000000-0000-0000-0000-00000000000c'', ''00000000-0000-0000-0000-00000000000e'')',
  array[2],
  'Other accounts are untouched'
);

-- Destinations
select pg_temp.act_as('00000000-0000-0000-0000-00000000000e', 'eve@example.com');
select results_eq(
  $$ select country from public.destinations where lower(city) like 'test%' $$,
  array['Testland'],
  'Logged-in users can search destinations by city name (US-04)'
);
select throws_ok(
  $$ insert into public.destinations (city, country) values ('Atlantis', 'Nowhere') $$,
  '42501', null,
  'Users cannot add destinations'
);
select throws_ok(
  $$ update public.destinations set city = 'Renamed' $$, '42501', null, 'Users cannot change destinations'
);
select throws_ok(
  $$ delete from public.destinations $$, '42501', null, 'Users cannot delete destinations'
);
select pg_temp.act_as(null);
select results_eq(
  $$ select country from public.destinations where lower(city) like 'test%' $$,
  array['Testland'],
  'Visitors can search destinations before they log in (US-04)'
);
select pg_temp.act_as_admin();
select lives_ok(
  $$ insert into public.destinations (city, country, geonames_id) values
       ('Springfield', 'Testland', 900000001), ('Springfield', 'Testland', 900000002) $$,
  'One country can have several cities with the same name'
);
select throws_ok(
  $$ insert into public.destinations (city, country, geonames_id) values ('Springfield', 'Testland', 900000001) $$,
  '23505', null,
  'The same GeoNames city cannot be added twice'
);

-- City search (US-04)
insert into public.destinations (city, country, ascii_name, population) values
  ('Qzxópolis', 'Testland', 'Qzxopolis', 10),
  ('Qzxa', 'Testland', 'Qzxa', 1),
  ('Bigqzxville', 'Testland', 'Bigqzxville', 1000);
select pg_temp.act_as(null);
select results_eq(
  $$ select city from public.search_cities('QZX') $$,
  array['Qzxópolis', 'Qzxa', 'Bigqzxville'],
  'Visitors can search; names that start with the text come first, then bigger cities'
);
select results_eq(
  $$ select city from public.search_cities(' qzxopolis ') $$,
  array['Qzxópolis'],
  'The search matches names typed without accents'
);
select is_empty(
  $$ select city from public.search_cities('q_x%') $$,
  'The search matches % and _ literally'
);

-- City photos (issue #56): the server saves them with the secret key (service_role).
select pg_temp.act_as_admin();
set local role service_role;
select lives_ok(
  $$ update public.destinations
     set image_url = 'https://upload.wikimedia.org/wikipedia/commons/a/ab/Test.jpg',
         image_credit = 'Jane Doe, CC BY-SA 4.0',
         image_source_url = 'https://commons.wikimedia.org/wiki/File:Test.jpg',
         image_checked_at = now()
     where city = 'Test City' $$,
  'The server can save a city''s photo'
);
select throws_ok(
  $$ update public.destinations set city = 'Renamed' where city = 'Test City' $$,
  '42501', null,
  'The server cannot change anything else about a city'
);
select pg_temp.act_as(null);
select results_eq(
  $$ select image_credit from public.destinations where city = 'Test City' $$,
  array['Jane Doe, CC BY-SA 4.0'],
  'Visitors see the photo''s credit with the city'
);

-- Health check
select pg_temp.act_as(null);
select ok(public.health_check(), 'Visitors can call the health check');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000e', 'eve@example.com');
select ok(public.health_check(), 'Logged-in users can call the health check');

select * from finish();
rollback;
