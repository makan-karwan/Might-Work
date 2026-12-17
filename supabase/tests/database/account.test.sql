-- Deleting an account (US-03, NFR-04), destinations, and the health check.
begin;
\ir _setup.psql

select plan(47);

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
  $$ select summary, item_title, item_id is null from public.change_log
     where action = 'member_joined' and item_title = 'a former member' $$,
  $$ values ('joined the trip'::text, 'a former member'::text, true) $$,
  'Their "joined the trip" entry stays without their name or id'
);

-- The organizer deletes their account: the trip survives for the remaining members.
insert into public.trip_members (trip_id, user_id, role)
values ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000c', 'member');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a', 'alice@example.com');
select lives_ok('select public.delete_account()', 'The organizer can delete their account');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c', 'carol@example.com');
select results_eq(
  $$ select t.title, t.organizer_id, m.user_id, m.role
     from public.trips t join public.trip_members m on m.trip_id = t.id $$,
  $$ values ('Test trip'::text, '00000000-0000-0000-0000-00000000000c'::uuid,
             '00000000-0000-0000-0000-00000000000c'::uuid, 'organizer'::text) $$,
  'The trip stays for the other members, and the remaining member becomes its organizer'
);
select results_eq(
  $$ select invited_by is null from public.invitations where email = 'carol@example.com' $$,
  array[true],
  'Invitations they sent stay without their name'
);

-- A trip where the person is the only member is deleted with everything in it. Dan is alone on a trip
-- with an item, an expense and a pending invitation to Eve.
select pg_temp.act_as_admin();
insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-0000-0000-00000000000d', 'dan@example.com', '{"name": "Dan"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000000f', 'fay@example.com', '{"name": "Fay"}', 'authenticated', 'authenticated');
insert into public.trips (id, title, destination_id, organizer_id, start_date, end_date) values (
  '10000000-0000-0000-0000-000000000002', 'Dan''s trip',
  (select id from public.destinations where city = 'Test City'),
  '00000000-0000-0000-0000-00000000000d', current_date + 50, current_date + 55
);
insert into public.trip_members (trip_id, user_id, role)
values ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000d', 'organizer');
insert into public.itinerary_items (trip_id, kind, title, item_date, start_time, end_time, created_by)
values ('10000000-0000-0000-0000-000000000002', 'activity', 'Museum', current_date + 51, '10:00', '12:00',
        '00000000-0000-0000-0000-00000000000d');
insert into public.expenses (trip_id, amount, description, paid_by)
values ('10000000-0000-0000-0000-000000000002', 15, 'Tickets', '00000000-0000-0000-0000-00000000000d');
insert into public.invitations (trip_id, email, invited_by)
values ('10000000-0000-0000-0000-000000000002', 'eve@example.com', '00000000-0000-0000-0000-00000000000d');

select pg_temp.act_as('00000000-0000-0000-0000-00000000000d', 'dan@example.com');
select lives_ok('select public.delete_account()', 'The only member of a trip can delete their account');
select pg_temp.act_as_admin();
select is_empty(
  $$ select * from public.trips where id = '10000000-0000-0000-0000-000000000002' $$,
  'A trip with no members left is deleted'
);
select is_empty(
  $$ select * from public.itinerary_items where trip_id = '10000000-0000-0000-0000-000000000002' $$,
  'Its itinerary is deleted with it'
);
select is_empty(
  $$ select * from public.expenses where trip_id = '10000000-0000-0000-0000-000000000002' $$,
  'Its expenses are deleted with it'
);
select is_empty(
  $$ select * from public.invitations where trip_id = '10000000-0000-0000-0000-000000000002' $$,
  'Its invitations are deleted with it, so nobody can join a trip holding their content'
);
select is_empty(
  $$ select * from public.change_log where trip_id = '10000000-0000-0000-0000-000000000002' $$,
  'Its log is deleted with it'
);

-- The organizer role goes to the member who joined first. Fay organizes two trips with Carol and Eve:
-- on one Eve joined first, on the other they joined at the same moment.
insert into public.trips (id, title, destination_id, organizer_id, start_date, end_date)
select t.id, t.title, d.id, '00000000-0000-0000-0000-00000000000f', current_date + 60, current_date + 65
from public.destinations d,
     (values ('10000000-0000-0000-0000-000000000003'::uuid, 'Fay''s first trip'),
             ('10000000-0000-0000-0000-000000000004'::uuid, 'Fay''s second trip')) as t (id, title)
where d.city = 'Test City';
insert into public.trip_members (trip_id, user_id, role, joined_at) values
  ('10000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-00000000000f', 'organizer', now() - interval '3 days'),
  ('10000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-00000000000c', 'member', now() - interval '1 day'),
  ('10000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-00000000000e', 'member', now() - interval '2 days'),
  ('10000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-00000000000f', 'organizer', now() - interval '3 days'),
  ('10000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-00000000000e', 'member', now() - interval '1 day'),
  ('10000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-00000000000c', 'member', now() - interval '1 day');
update public.trip_members set joined_at = (
  select joined_at from public.trip_members
  where trip_id = '10000000-0000-0000-0000-000000000004' and user_id = '00000000-0000-0000-0000-00000000000e'
) where trip_id = '10000000-0000-0000-0000-000000000004' and user_id = '00000000-0000-0000-0000-00000000000c';

select pg_temp.act_as('00000000-0000-0000-0000-00000000000f', 'fay@example.com');
select lives_ok('select public.delete_account()', 'An organizer with other members on the trip can delete their account');
select pg_temp.act_as_admin();
select results_eq(
  $$ select t.id, t.organizer_id, m.user_id, m.role
     from public.trips t join public.trip_members m on m.trip_id = t.id
     where t.id in ('10000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000004')
       and m.role = 'organizer'
     order by t.id $$,
  $$ values ('10000000-0000-0000-0000-000000000003'::uuid, '00000000-0000-0000-0000-00000000000e'::uuid,
             '00000000-0000-0000-0000-00000000000e'::uuid, 'organizer'::text),
            ('10000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-00000000000c',
             '00000000-0000-0000-0000-00000000000c', 'organizer') $$,
  'The longest-standing member becomes organizer, and the lowest user id wins a tie'
);
select results_eq(
  $$ select count(*)::int from public.trip_members
     where trip_id in ('10000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000004') $$,
  array[4],
  'The other members stay on those trips, and only one of them is promoted each time'
);
select results_eq(
  $$ select t.title, t.start_date - current_date, t.end_date - current_date, t.organizer_id
     from public.trips t where t.id = '10000000-0000-0000-0000-000000000001' $$,
  $$ values ('Test trip'::text, 30, 40, '00000000-0000-0000-0000-00000000000c'::uuid) $$,
  'Other trips keep their title and dates'
);

-- The new organizer can manage the trip.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000e', 'eve@example.com');
select lives_ok(
  $$ select public.delete_trip('10000000-0000-0000-0000-000000000003') $$,
  'The new organizer can delete the trip'
);
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c', 'carol@example.com');
select lives_ok(
  $$ select public.delete_trip('10000000-0000-0000-0000-000000000004') $$,
  'The new organizer can delete the trip after a tie too'
);
select pg_temp.act_as_admin();
select is_empty(
  $$ select * from public.trips where id in ('10000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000004') $$,
  'Those trips are gone'
);

-- Nothing in the log points to anyone who deleted their account.
select is_empty(
  $$ select * from public.change_log
     where (action = 'member_joined' and item_id is not null and item_id not in (select id from public.profiles))
        or user_id in ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b',
                       '00000000-0000-0000-0000-00000000000d', '00000000-0000-0000-0000-00000000000f') $$,
  'No log entry keeps the id of someone who deleted their account (NFR-04)'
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
