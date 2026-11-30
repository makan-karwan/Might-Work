-- Change log: an append-only record of who changed what and when (US-16).
begin;
\ir _setup.psql

select plan(12);

select pg_temp.act_as('00000000-0000-0000-0000-00000000000b', 'bob@example.com');

select lives_ok(
  $$ insert into public.change_log (trip_id, action, item_id, item_title)
     values ('10000000-0000-0000-0000-000000000001', 'add', gen_random_uuid(), 'Museum') $$,
  'A member can add a log entry'
);
select is(
  (select user_id from public.change_log),
  '00000000-0000-0000-0000-00000000000b'::uuid,
  'The entry records who made the change'
);
select throws_ok(
  $$ insert into public.change_log (trip_id, action, item_title, user_id)
     values ('10000000-0000-0000-0000-000000000001', 'edit', 'Museum', '00000000-0000-0000-0000-00000000000a') $$,
  '42501', null,
  'A member cannot write an entry in someone else''s name'
);
select throws_ok(
  $$ insert into public.change_log (trip_id, action, item_title)
     values ('10000000-0000-0000-0000-000000000001', 'rename', 'Museum') $$,
  '23514', null,
  'The action must be add, edit or delete'
);
select throws_ok(
  $$ insert into public.change_log (trip_id, action, item_title, created_at)
     values ('10000000-0000-0000-0000-000000000001', 'edit', 'Museum', '2000-01-01') $$,
  '42501', null,
  'A member cannot backdate a log entry'
);
select throws_ok(
  $$ update public.change_log set item_title = 'Changed' $$,
  '42501', null,
  'Log entries cannot be edited'
);
select throws_ok(
  $$ delete from public.change_log $$,
  '42501', null,
  'Log entries cannot be deleted'
);

select pg_temp.act_as('00000000-0000-0000-0000-00000000000a', 'alice@example.com');
select results_eq(
  'select item_title from public.change_log', array['Museum'], 'Other members can read the log'
);

select pg_temp.act_as('00000000-0000-0000-0000-00000000000e', 'eve@example.com');
select is_empty('select * from public.change_log', 'A stranger cannot read the log');
select throws_ok(
  $$ insert into public.change_log (trip_id, action, item_title)
     values ('10000000-0000-0000-0000-000000000001', 'delete', 'Everything') $$,
  '42501', null,
  'A stranger cannot write to the log'
);

select pg_temp.act_as(null);
select throws_ok('select * from public.change_log', '42501', null, 'Visitors cannot read the log');

-- The entry stays after the item it describes is deleted.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b', 'bob@example.com');
insert into public.itinerary_items (id, trip_id, kind, title, item_date, start_time, end_time)
values ('30000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'transport', 'Train',
        current_date + 30, '08:00', '09:00');
insert into public.change_log (trip_id, action, item_id, item_title)
values ('10000000-0000-0000-0000-000000000001', 'delete', '30000000-0000-0000-0000-000000000002', 'Train');
delete from public.itinerary_items where id = '30000000-0000-0000-0000-000000000002';
select results_eq(
  $$ select item_title from public.change_log where item_id = '30000000-0000-0000-0000-000000000002' $$,
  array['Train'],
  'A log entry survives the deletion of its item'
);

select * from finish();
rollback;
