-- Invitations: the organizer invites by email (US-06), the invited person accepts (US-07).
begin;
\ir _setup.psql

select plan(24);

-- Sending invitations
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a', 'alice@example.com');

select lives_ok(
  $$ insert into public.invitations (trip_id, email) values ('10000000-0000-0000-0000-000000000001', 'dave@example.com') $$,
  'The organizer can invite someone by email'
);
select is(
  (select invited_by from public.invitations where email = 'dave@example.com'),
  '00000000-0000-0000-0000-00000000000a'::uuid,
  'The invitation records who sent it'
);
select is(
  (select status from public.invitations where email = 'dave@example.com'),
  'pending',
  'A new invitation is pending'
);
select throws_ok(
  $$ insert into public.invitations (trip_id, email) values ('10000000-0000-0000-0000-000000000001', 'carol@example.com') $$,
  '23505', null,
  'The same email cannot be invited to a trip twice (P2 US-03 AC2)'
);
select throws_ok(
  $$ insert into public.invitations (trip_id, email) values ('10000000-0000-0000-0000-000000000001', 'Frank@Example.com') $$,
  '23514', null,
  'Emails must be stored in lower case, so case variants cannot slip past the duplicate check'
);
select throws_ok(
  $$ insert into public.invitations (trip_id, email, invited_by)
     values ('10000000-0000-0000-0000-000000000001', 'gina@example.com', '00000000-0000-0000-0000-00000000000b') $$,
  '42501', null,
  'An invitation cannot claim to be from someone else'
);
select throws_ok(
  $$ insert into public.invitations (id, trip_id, email)
     values (gen_random_uuid(), '10000000-0000-0000-0000-000000000001', 'hal@example.com') $$,
  '42501', null,
  'The invitation id cannot be chosen by the user'
);

select pg_temp.act_as('00000000-0000-0000-0000-00000000000b', 'bob@example.com');
select throws_ok(
  $$ insert into public.invitations (trip_id, email) values ('10000000-0000-0000-0000-000000000001', 'ivy@example.com') $$,
  '42501', null,
  'A member who is not the organizer cannot invite'
);

select pg_temp.act_as('00000000-0000-0000-0000-00000000000e', 'eve@example.com');
select throws_ok(
  $$ insert into public.invitations (trip_id, email) values ('10000000-0000-0000-0000-000000000001', 'eve@example.com') $$,
  '42501', null,
  'A stranger cannot invite themselves to a trip'
);

-- Seeing invitations
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b', 'bob@example.com');
select results_eq(
  'select email from public.invitations order by email',
  array['carol@example.com', 'dave@example.com'],
  'Members see all invitations for their trip'
);

select pg_temp.act_as('00000000-0000-0000-0000-00000000000c', 'carol@example.com');
select results_eq(
  'select email from public.invitations',
  array['carol@example.com'],
  'The invited person sees only their own invitation'
);

select pg_temp.act_as('00000000-0000-0000-0000-00000000000e', 'eve@example.com');
select is_empty('select * from public.invitations', 'A stranger sees no invitations');

select pg_temp.act_as(null);
select throws_ok('select * from public.invitations', '42501', null, 'Visitors cannot read invitations');

-- Accepting
select pg_temp.act_as('00000000-0000-0000-0000-00000000000e', 'eve@example.com');
select throws_ok(
  $$ select public.accept_invitation('20000000-0000-0000-0000-000000000001') $$,
  'P0002', 'Invitation not found',
  'Someone cannot accept an invitation sent to a different email'
);
select throws_ok(
  $$ select public.accept_invitation(gen_random_uuid()) $$,
  'P0002', 'Invitation not found',
  'Accepting an invitation that does not exist fails'
);

select pg_temp.act_as('00000000-0000-0000-0000-00000000000c', 'carol@example.com');
select throws_ok(
  $$ update public.invitations set status = 'accepted' $$,
  '42501', null,
  'An invitation cannot be marked accepted directly, only through accept_invitation'
);

-- Carol's login email has different casing from the invitation; it must still match.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c', 'Carol@Example.com');
select is(
  public.accept_invitation('20000000-0000-0000-0000-000000000001'),
  '10000000-0000-0000-0000-000000000001'::uuid,
  'The invited person can accept, and gets the trip id back'
);
select is(
  (select role from public.trip_members where user_id = '00000000-0000-0000-0000-00000000000c'),
  'member',
  'After accepting they are a member of the trip'
);
select results_eq(
  $$ select status, accepted_at is not null from public.invitations where id = '20000000-0000-0000-0000-000000000001' $$,
  $$ values ('accepted'::text, true) $$,
  'The invitation is marked accepted, with the time'
);
select lives_ok(
  $$ select public.accept_invitation('20000000-0000-0000-0000-000000000001') $$,
  'Accepting the same invitation again does no harm'
);
select results_eq(
  $$ select count(*)::int from public.trip_members where user_id = '00000000-0000-0000-0000-00000000000c' $$,
  array[1],
  'Accepting twice does not add the member twice'
);

-- Withdrawing
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b', 'bob@example.com');
delete from public.invitations where email = 'dave@example.com';
select results_eq(
  $$ select count(*)::int from public.invitations where email = 'dave@example.com' $$,
  array[1],
  'A member who is not the organizer cannot withdraw an invitation'
);

select pg_temp.act_as('00000000-0000-0000-0000-00000000000a', 'alice@example.com');
select lives_ok(
  $$ delete from public.invitations where email = 'dave@example.com' $$,
  'The organizer can withdraw an invitation'
);
select is_empty(
  $$ select * from public.invitations where email = 'dave@example.com' $$,
  'The withdrawn invitation is gone'
);

select * from finish();
rollback;
