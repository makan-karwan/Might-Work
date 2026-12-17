-- Expenses: members record what any member paid (US-17, issue #65); everyone on the trip sees them (US-18).
begin;
\ir _setup.psql

select plan(21);

-- Recording
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b', 'bob@example.com');

select lives_ok(
  $$ insert into public.expenses (id, trip_id, amount, description, category)
     values ('40000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 60.50, 'Dinner', 'food') $$,
  'A member can record an expense they paid'
);
select results_eq(
  $$ select paid_by, expense_date from public.expenses where id = '40000000-0000-0000-0000-000000000001' $$,
  $$ values ('00000000-0000-0000-0000-00000000000b'::uuid, current_date) $$,
  'The payer defaults to the member recording it, and the date to today'
);
select lives_ok(
  $$ insert into public.expenses (id, trip_id, amount, description, paid_by)
     values ('40000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 10, 'Taxi',
             '00000000-0000-0000-0000-00000000000a') $$,
  'A member can record an expense paid by another member'
);
select throws_ok(
  $$ insert into public.expenses (trip_id, amount, description, paid_by)
     values ('10000000-0000-0000-0000-000000000001', 10, 'Taxi', '00000000-0000-0000-0000-00000000000e') $$,
  '42501', null,
  'The payer must be a member of the trip'
);
select throws_ok(
  $$ insert into public.expenses (trip_id, amount, description, paid_by)
     values ('10000000-0000-0000-0000-000000000001', 10, 'Taxi', '00000000-0000-0000-0000-00000000000c') $$,
  '42501', null,
  'Someone only invited cannot be the payer yet'
);
select throws_ok(
  $$ insert into public.expenses (trip_id, amount, description) values ('10000000-0000-0000-0000-000000000001', 0, 'Free') $$,
  '23514', null,
  'An expense must be more than zero'
);
select throws_ok(
  $$ insert into public.expenses (trip_id, amount, description) values ('10000000-0000-0000-0000-000000000001', -5, 'Refund') $$,
  '23514', null,
  'An expense cannot be negative'
);
select throws_ok(
  $$ insert into public.expenses (trip_id, amount, description) values ('10000000-0000-0000-0000-000000000001', 5, '') $$,
  '23514', null,
  'An expense needs a description'
);
select throws_ok(
  $$ insert into public.expenses (trip_id, amount, description) values ('10000000-0000-0000-0000-000000000001', 100000000, 'Too much') $$,
  '22003', null,
  'Amounts are limited to 10 digits with 2 decimals'
);

-- created_at decides who shares an expense (issue #114), so clients cannot choose it.
select lives_ok(
  $$ insert into public.expenses (id, trip_id, amount, description, created_at)
     values ('40000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', 5,
             'Backdated', now() - interval '30 days') $$,
  'A member can send a created_at when recording an expense'
);
select results_eq(
  $$ select created_at = now() from public.expenses where id = '40000000-0000-0000-0000-000000000003' $$,
  array[true],
  'The expense gets the current time, not the one the client sent'
);
delete from public.expenses where id = '40000000-0000-0000-0000-000000000003';

-- Viewing
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a', 'alice@example.com');
select results_eq(
  'select description from public.expenses order by description', array['Dinner', 'Taxi'],
  'Other members see the expenses'
);

select pg_temp.act_as('00000000-0000-0000-0000-00000000000e', 'eve@example.com');
select is_empty('select * from public.expenses', 'A stranger cannot see expenses');
select throws_ok(
  $$ insert into public.expenses (trip_id, amount, description) values ('10000000-0000-0000-0000-000000000001', 5, 'Sneaky') $$,
  '42501', null,
  'A stranger cannot record expenses on the trip'
);

select pg_temp.act_as(null);
select throws_ok('select * from public.expenses', '42501', null, 'Visitors cannot read expenses');

-- Expenses are removed, not edited; any member can remove one.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b', 'bob@example.com');
select throws_ok(
  $$ update public.expenses set amount = 1 $$,
  '42501', null,
  'Expenses cannot be edited in place'
);

select pg_temp.act_as('00000000-0000-0000-0000-00000000000e', 'eve@example.com');
delete from public.expenses;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a', 'alice@example.com');
select results_eq(
  'select count(*)::int from public.expenses', array[2], 'A stranger cannot remove expenses'
);

select lives_ok(
  $$ delete from public.expenses where id = '40000000-0000-0000-0000-000000000001' $$,
  'Any member can remove an expense, not only the payer'
);
select results_eq(
  'select description from public.expenses', array['Taxi'], 'The removed expense is gone'
);
select results_eq(
  $$ select action, summary from public.change_log order by id desc limit 1 $$,
  $$ values ('expense_removed'::text, 'removed an expense: Dinner'::text) $$,
  'Removing an expense is logged'
);

-- Carol accepts after the expenses were recorded: she joins later than they were created, so
-- she does not share them. The expense is moved back in time as the owner of the database,
-- because within one test transaction now() does not move.
select pg_temp.act_as_admin();
update public.expenses set created_at = now() - interval '1 day';
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c', 'carol@example.com');
select public.accept_invitation('20000000-0000-0000-0000-000000000001');
select results_eq(
  $$ select bool_and(m.joined_at > e.created_at)
     from public.trip_members m, public.expenses e
     where m.user_id = '00000000-0000-0000-0000-00000000000c' $$,
  array[true],
  'A member who accepts an invitation later joins after the expenses already recorded'
);

select * from finish();
rollback;
