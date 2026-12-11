-- Only trip members can access a trip's data (issue #60, NFR-03).
-- Eve is logged in but not on the test trip; a visitor is not logged in at all. Neither may read or
-- change anything about the trip: the trip, its members, invitations, itinerary, expenses or log.
begin;
\ir _setup.psql

select plan(24);

-- Give the trip some data to hide.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b', 'bob@example.com');
insert into public.itinerary_items (id, trip_id, kind, title, item_date, start_time, end_time)
values ('30000000-0000-0000-0000-000000000009', '10000000-0000-0000-0000-000000000001', 'activity', 'Museum',
        current_date + 31, '10:00', '12:00');
insert into public.expenses (id, trip_id, amount, description)
values ('40000000-0000-0000-0000-000000000009', '10000000-0000-0000-0000-000000000001', 30, 'Tickets');

-- A logged-in stranger sees nothing.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000e', 'eve@example.com');
select is_empty('select * from public.trips', 'A stranger cannot see the trip');
select is_empty('select * from public.trip_overview', 'A stranger cannot see the trip overview');
select is_empty('select * from public.trip_members', 'A stranger cannot see the members');
select is_empty('select * from public.invitations', 'A stranger cannot see the invitations');
select is_empty('select * from public.itinerary_items', 'A stranger cannot see the itinerary');
select is_empty('select * from public.expenses', 'A stranger cannot see the expenses');
select is_empty('select * from public.change_log', 'A stranger cannot see the change log');
select results_eq(
  'select email from public.profiles', array['eve@example.com'],
  'A stranger can only see their own profile, not the members'''
);

-- ...and cannot change anything.
select throws_ok(
  $$ insert into public.itinerary_items (trip_id, kind, title, item_date, start_time, end_time)
     values ('10000000-0000-0000-0000-000000000001', 'activity', 'Spam', current_date + 31, '10:00', '11:00') $$,
  '42501', null, 'A stranger cannot add an item'
);
select throws_ok(
  $$ insert into public.expenses (trip_id, amount, description)
     values ('10000000-0000-0000-0000-000000000001', 5, 'Spam') $$,
  '42501', null, 'A stranger cannot record an expense'
);
select throws_ok(
  $$ insert into public.invitations (trip_id, email, invited_by)
     values ('10000000-0000-0000-0000-000000000001', 'friend@example.com', '00000000-0000-0000-0000-00000000000e') $$,
  '42501', null, 'A stranger cannot invite people'
);
update public.trips set title = 'Hijacked';
update public.itinerary_items set title = 'Hijacked';
delete from public.itinerary_items;
delete from public.expenses;
delete from public.invitations;
select throws_ok(
  $$ select public.accept_invitation('20000000-0000-0000-0000-000000000001') $$,
  'P0002', 'Invitation not found', 'A stranger cannot accept someone else''s invitation'
);

select pg_temp.act_as_admin();
select is((select title from public.trips), 'Test trip', 'The stranger''s trip update changed nothing');
select is(
  (select title from public.itinerary_items where id = '30000000-0000-0000-0000-000000000009'),
  'Museum', 'The stranger''s item update changed nothing'
);
select isnt_empty(
  $$ select 1 from public.itinerary_items where id = '30000000-0000-0000-0000-000000000009' $$,
  'The stranger could not delete items'
);
select isnt_empty(
  $$ select 1 from public.expenses where id = '40000000-0000-0000-0000-000000000009' $$,
  'The stranger could not delete expenses'
);
select isnt_empty('select 1 from public.invitations', 'The stranger could not delete invitations');
select is_empty(
  $$ select 1 from public.trip_members where user_id = '00000000-0000-0000-0000-00000000000e' $$,
  'The stranger did not become a member'
);

-- A visitor who is not logged in is refused outright.
select pg_temp.act_as(null);
select throws_ok('select * from public.trips', '42501', null, 'A visitor cannot read trips');
select throws_ok('select * from public.trip_members', '42501', null, 'A visitor cannot read members');
select throws_ok('select * from public.itinerary_items', '42501', null, 'A visitor cannot read the itinerary');
select throws_ok('select * from public.expenses', '42501', null, 'A visitor cannot read expenses');
select throws_ok('select * from public.invitations', '42501', null, 'A visitor cannot read invitations');
select throws_ok(
  $$ select public.create_trip(1, current_date + 1, current_date + 2) $$,
  '42501', null, 'A visitor cannot create trips'
);

select * from finish();
rollback;
