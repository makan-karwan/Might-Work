-- Expenses: members record what they paid (US-17); everyone on the trip can see them (US-18).
begin;
\ir _setup.psql

select plan(18);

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
select throws_ok(
  $$ insert into public.expenses (trip_id, amount, description, paid_by)
     values ('10000000-0000-0000-0000-000000000001', 10, 'Taxi', '00000000-0000-0000-0000-00000000000a') $$,
  '42501', null,
  'A member cannot record an expense as paid by someone else'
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

-- Viewing
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a', 'alice@example.com');
select results_eq(
  'select description from public.expenses', array['Dinner'], 'Other members see the expense'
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

-- Only the payer edits or deletes
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a', 'alice@example.com');
update public.expenses set amount = 1;
delete from public.expenses;
select results_eq(
  'select amount from public.expenses', array[60.50::numeric], 'Another member cannot edit or delete someone''s expense'
);

select pg_temp.act_as('00000000-0000-0000-0000-00000000000b', 'bob@example.com');
select lives_ok(
  $$ update public.expenses set amount = 75 where id = '40000000-0000-0000-0000-000000000001' $$,
  'The payer can edit their expense'
);
select results_eq('select amount from public.expenses', array[75::numeric], 'The edit is saved');
select throws_ok(
  $$ update public.expenses set paid_by = '00000000-0000-0000-0000-00000000000a' $$,
  '42501', null,
  'The payer cannot hand the expense to someone else'
);
select throws_ok(
  $$ update public.expenses set amount = 0 $$,
  '23514', null,
  'An edit cannot make the amount zero'
);
select lives_ok(
  $$ delete from public.expenses where id = '40000000-0000-0000-0000-000000000001' $$,
  'The payer can delete their expense'
);
select is_empty('select * from public.expenses', 'The deleted expense is gone');

select * from finish();
rollback;
