-- Deleting an account (US-03, NFR-04), destinations, and the health check.
begin;
\ir _setup.psql

select plan(21);

-- Give Bob some data on the test trip, so we can check what happens to it.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b', 'bob@example.com');
insert into public.itinerary_items (id, trip_id, kind, title, item_date, start_time, end_time)
values ('30000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', 'activity', 'Hike',
        current_date + 32, '07:00', '11:00');
insert into public.expenses (id, trip_id, amount, description)
values ('40000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 20, 'Snacks');
insert into public.change_log (trip_id, action, item_id, item_title)
values ('10000000-0000-0000-0000-000000000001', 'add', '30000000-0000-0000-0000-000000000003', 'Hike');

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
  $$ select amount, paid_by is null from public.expenses where id = '40000000-0000-0000-0000-000000000002' $$,
  $$ values (20::numeric, true) $$,
  'Expenses they paid stay on the trip without their name'
);
select results_eq(
  $$ select item_title, user_id is null from public.change_log $$,
  $$ values ('Hike'::text, true) $$,
  'Log entries stay without their name'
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
select throws_ok('select * from public.destinations', '42501', null, 'Visitors cannot read destinations');
select pg_temp.act_as_admin();
select throws_ok(
  $$ insert into public.destinations (city, country) values ('Test City', 'Testland') $$,
  '23505', null,
  'The same city and country cannot be added twice'
);

-- Health check
select pg_temp.act_as(null);
select ok(public.health_check(), 'Visitors can call the health check');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000e', 'eve@example.com');
select ok(public.health_check(), 'Logged-in users can call the health check');

select * from finish();
rollback;
