-- Change log: the database records who changed what and when on each trip (US-16, issue #66).
begin;
\ir _setup.psql

select plan(39);

-- The set-up data was added by an admin, so start each check from an empty log.
delete from public.change_log;

-- Returns the newest log entry for the test trip as "action | user name | summary".
create function pg_temp.last_entry()
returns text
language sql
as $$
  select l.action || ' | ' || coalesce(p.name, '-') || ' | ' || l.summary
  from public.change_log l left join public.profiles p on p.id = l.user_id
  where l.trip_id = '10000000-0000-0000-0000-000000000001'
  order by l.id desc limit 1
$$;
grant execute on function pg_temp.last_entry() to authenticated;

-- Itinerary items.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b', 'bob@example.com');
insert into public.itinerary_items (id, trip_id, kind, title, item_date, start_time, end_time)
values ('30000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'activity', 'Museum',
        current_date + 31, '10:00', '12:00');
select is(pg_temp.last_entry(), 'item_added | Bob | added Museum', 'Adding an item is logged');

update public.itinerary_items set title = 'Art museum' where id = '30000000-0000-0000-0000-000000000002';
select is(pg_temp.last_entry(), 'item_edited | Bob | edited Art museum', 'Editing an item is logged');

select pg_temp.act_as('00000000-0000-0000-0000-00000000000a', 'alice@example.com');
delete from public.itinerary_items where id = '30000000-0000-0000-0000-000000000002';
select is(pg_temp.last_entry(), 'item_deleted | Alice | deleted Art museum', 'Deleting an item is logged');
select is(
  (select item_id from public.change_log order by id desc limit 1),
  '30000000-0000-0000-0000-000000000002'::uuid,
  'The entry keeps the id of the deleted item'
);

-- Expenses.
insert into public.expenses (id, trip_id, amount, description)
values ('40000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', 12.50, 'Taxi');
select is(pg_temp.last_entry(), 'expense_recorded | Alice | recorded expense Taxi (12.50)', 'Recording an expense is logged');
delete from public.expenses where id = '40000000-0000-0000-0000-000000000003';
select is(pg_temp.last_entry(), 'expense_removed | Alice | removed an expense: Taxi', 'Removing an expense is logged');

-- Invitations and members.
select pg_temp.act_as_admin();
insert into public.invitations (trip_id, email, invited_by)
values ('10000000-0000-0000-0000-000000000001', 'dave@example.com', '00000000-0000-0000-0000-00000000000a');
select is(pg_temp.last_entry(), 'member_invited | - | invited dave@example.com', 'Sending an invitation is logged');

select pg_temp.act_as('00000000-0000-0000-0000-00000000000c', 'carol@example.com');
select public.accept_invitation('20000000-0000-0000-0000-000000000001');
select is(pg_temp.last_entry(), 'member_joined | Carol | joined the trip', 'Joining the trip is logged');

-- Creating a trip.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000e', 'eve@example.com');
select set_config('test.trip_id', public.create_trip(
  (select id from public.destinations where city = 'Test City'), current_date + 5, current_date + 6
)::text, true);
select results_eq(
  'select action, summary from public.change_log',
  $$ values ('trip_created'::text, 'created the trip to Test City'::text) $$,
  'Creating a trip is logged once (the organizer joining is not logged separately)'
);

-- An edit that changes nothing visible is not logged.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b', 'bob@example.com');
insert into public.itinerary_items (id, trip_id, kind, title, item_date, start_time, end_time)
values ('30000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000001', 'lodging', 'Hotel',
        current_date + 30, '14:00', '15:00');
select pg_temp.act_as_admin();
update public.itinerary_items set created_by = null where id = '30000000-0000-0000-0000-000000000004';
select is(pg_temp.last_entry(), 'item_added | Bob | added Hotel', 'Clearing who added an item is not logged as an edit');

-- Entries record the time.
select ok(
  (select created_at = now() from public.change_log order by id desc limit 1),
  'Each entry records when the change was made'
);

-- Members read the log, newest first; nobody can write, edit or delete entries.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b', 'bob@example.com');
select results_eq(
  $$ select action from public.change_log where trip_id = '10000000-0000-0000-0000-000000000001'
     order by created_at desc, id desc limit 2 $$,
  array['item_added', 'member_joined'],
  'Members read the log, newest first'
);
select throws_ok(
  $$ insert into public.change_log (trip_id, action, item_title, summary)
     values ('10000000-0000-0000-0000-000000000001', 'item_added', 'Fake', 'added Fake') $$,
  '42501', null,
  'Members cannot write log entries themselves'
);
select throws_ok(
  $$ update public.change_log set summary = 'Changed' $$, '42501', null, 'Log entries cannot be edited'
);
select throws_ok(
  $$ delete from public.change_log $$, '42501', null, 'Log entries cannot be deleted'
);

select pg_temp.act_as('00000000-0000-0000-0000-00000000000e', 'eve@example.com');
select is(
  (select count(*)::int from public.change_log), 1,
  'A stranger only sees the log of their own trip'
);

select pg_temp.act_as(null);
select throws_ok('select * from public.change_log', '42501', null, 'Visitors cannot read the log');

-- The action must be one of the known kinds.
select pg_temp.act_as_admin();
select throws_ok(
  $$ insert into public.change_log (trip_id, action, item_title, summary)
     values ('10000000-0000-0000-0000-000000000001', 'rename', 'x', 'x') $$,
  '23514', null,
  'The action must be one of the known changes'
);
select throws_ok(
  $$ insert into public.change_log (trip_id, action, item_title)
     values ('10000000-0000-0000-0000-000000000001', 'item_added', 'x') $$,
  '23502', null,
  'Every entry has a summary'
);

-- Trip details. The organizer handing over the role changes nothing the members can see.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a', 'alice@example.com');
update public.trips set title = 'Renamed trip' where id = '10000000-0000-0000-0000-000000000001';
select is(pg_temp.last_entry(), 'trip_edited | Alice | changed the trip title', 'Renaming the trip is logged');

update public.trips set start_date = start_date + 1, end_date = end_date + 1
where id = '10000000-0000-0000-0000-000000000001';
select is(pg_temp.last_entry(), 'trip_edited | Alice | changed the trip dates', 'Changing the dates is logged');

select pg_temp.act_as_admin();
insert into public.destinations (city, country) values ('Other City', 'Testland');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a', 'alice@example.com');
update public.trips
set destination_id = (select id from public.destinations where city = 'Other City'), title = 'Third name'
where id = '10000000-0000-0000-0000-000000000001';
select is(
  pg_temp.last_entry(), 'trip_edited | Alice | changed the trip title, destination',
  'Changing several details is logged as one entry'
);

select pg_temp.act_as_admin();
select set_config('test.log_count', (select count(*) from public.change_log)::text, true);
update public.trips set organizer_id = '00000000-0000-0000-0000-00000000000b'
where id = '10000000-0000-0000-0000-000000000001';
update public.trips set title = title where id = '10000000-0000-0000-0000-000000000001';
update public.trip_members set role = 'organizer'
where trip_id = '10000000-0000-0000-0000-000000000001' and user_id = '00000000-0000-0000-0000-00000000000b';
update public.trip_members set role = 'member'
where trip_id = '10000000-0000-0000-0000-000000000001' and user_id = '00000000-0000-0000-0000-00000000000a';
select is(
  (select count(*) from public.change_log)::text, current_setting('test.log_count'),
  'Handing over the organizer role, or saving the trip unchanged, is not logged'
);
update public.trip_members set role = 'organizer'
where trip_id = '10000000-0000-0000-0000-000000000001' and user_id = '00000000-0000-0000-0000-00000000000a';
update public.trip_members set role = 'member'
where trip_id = '10000000-0000-0000-0000-000000000001' and user_id = '00000000-0000-0000-0000-00000000000b';
update public.trips set organizer_id = '00000000-0000-0000-0000-00000000000a'
where id = '10000000-0000-0000-0000-000000000001';

-- Leaving the trip.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c', 'carol@example.com');
select public.leave_trip('10000000-0000-0000-0000-000000000001');
select pg_temp.act_as_admin();
select is(pg_temp.last_entry(), 'member_left | Carol | left the trip', 'Leaving the trip is logged');

-- The other members can no longer read Carol's profile, so the entry itself must name her.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a', 'alice@example.com');
select results_eq(
  $$ select item_id, item_title from public.change_log where action = 'member_left' $$,
  $$ values ('00000000-0000-0000-0000-00000000000c'::uuid, 'Carol'::text) $$,
  'The other members can read who left'
);

-- Withdrawing a pending invitation. Dave's invitation was sent earlier.
delete from public.invitations
where trip_id = '10000000-0000-0000-0000-000000000001' and email = 'dave@example.com';
select is(
  pg_temp.last_entry(), 'invitation_withdrawn | Alice | withdrew an invitation',
  'Withdrawing a pending invitation is logged'
);
select is(
  (select count(*) from public.change_log where summary like '%dave@example.com%' and action <> 'member_invited')::int,
  0,
  'The withdrawal does not copy the email'
);

-- Inviting Carol again replaces her old accepted invitation, which is not a withdrawal.
select public.invite_to_trip('10000000-0000-0000-0000-000000000001', 'carol@example.com');
select is(pg_temp.last_entry(), 'member_invited | Alice | invited carol@example.com', 'Inviting someone again only logs the invitation');
select is(
  (select count(*) from public.change_log where action = 'invitation_withdrawn')::int, 1,
  'Replacing an accepted invitation is not logged as a withdrawal'
);

-- Deleting an account is not a withdrawal of the invitations sent to it.
select pg_temp.act_as_admin();
insert into public.invitations (trip_id, email, invited_by)
values ('10000000-0000-0000-0000-000000000001', 'eve@example.com', '00000000-0000-0000-0000-00000000000a');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000e', 'eve@example.com');
select public.delete_account();
select pg_temp.act_as_admin();
select is(
  pg_temp.last_entry(), 'member_invited | - | invited a former member',
  'Deleting an account does not log its invitations as withdrawn'
);
select is(
  (select count(*) from public.change_log where action = 'invitation_withdrawn')::int, 1,
  'No other withdrawal was logged'
);

-- A membership removed with the account is logged without a name, with no one credited.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b', 'bob@example.com');
select public.delete_account();
select pg_temp.act_as_admin();
select results_eq(
  $$ select user_id, item_id, item_title, summary from public.change_log
     where trip_id = '10000000-0000-0000-0000-000000000001' and action = 'member_left'
     order by id desc limit 1 $$,
  $$ values (null::uuid, null::uuid, 'a former member'::text, 'left the trip'::text) $$,
  'A membership removed with the account is logged without a name or an id'
);

-- Carol left earlier and now deletes her account: her entry keeps neither her name nor her id.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c', 'carol@example.com');
select public.delete_account();
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a', 'alice@example.com');
select is(
  (select count(*) from public.change_log
   where action = 'member_left' and (item_id = '00000000-0000-0000-0000-00000000000c' or item_title = 'Carol'))::int,
  0,
  'Deleting an account erases the name and id from the entry for leaving the trip'
);
select pg_temp.act_as_admin();

-- Nothing is logged for a trip that is being deleted, and its log goes with it.
delete from public.trips where id = '10000000-0000-0000-0000-000000000001';
select is_empty(
  $$ select 1 from public.change_log where trip_id = '10000000-0000-0000-0000-000000000001' $$,
  'Deleting a trip removes its log without logging the removal of its items'
);

select has_trigger('public', 'itinerary_items', 'itinerary_items_log_change', 'Item changes are logged');
select has_trigger('public', 'expenses', 'expenses_log_change', 'Expense changes are logged');
select has_trigger('public', 'trip_members', 'trip_members_log_change', 'Member changes are logged');
select has_trigger('public', 'invitations', 'invitations_log_change', 'Invitation changes are logged');
select has_trigger('public', 'trips', 'trips_log_change', 'Trip changes are logged');

select * from finish();
rollback;
