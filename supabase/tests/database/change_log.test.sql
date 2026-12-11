-- Change log: the database records who changed what and when on each trip (US-16, issue #66).
begin;
\ir _setup.psql

select plan(22);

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

-- Nothing is logged for a trip that is being deleted, and its log goes with it.
delete from public.trips where id = '10000000-0000-0000-0000-000000000001';
select is_empty(
  $$ select 1 from public.change_log where trip_id = '10000000-0000-0000-0000-000000000001' $$,
  'Deleting a trip removes its log without logging the removal of its items'
);

select has_trigger('public', 'itinerary_items', 'itinerary_items_log_change', 'Item changes are logged');
select has_trigger('public', 'expenses', 'expenses_log_change', 'Expense changes are logged');

select * from finish();
rollback;
