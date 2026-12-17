-- Invitations: members invite by email (US-06, issue #63), the invited person accepts (US-07).
begin;
\ir _setup.psql

select plan(43);

-- Sending invitations
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a', 'alice@example.com');

select lives_ok(
  $$ select set_config('test.dave_invite',
       public.invite_to_trip('10000000-0000-0000-0000-000000000001', ' Dave@Example.com ')::text, true) $$,
  'The organizer can invite someone by email'
);
select results_eq(
  $$ select email, invited_by, status from public.invitations
     where id = current_setting('test.dave_invite')::uuid $$,
  $$ values ('dave@example.com'::text, '00000000-0000-0000-0000-00000000000a'::uuid, 'pending'::text) $$,
  'The invitation is pending, in lower case, and records who sent it'
);
select results_eq(
  $$ select action, summary from public.change_log order by id desc limit 1 $$,
  $$ values ('member_invited'::text, 'invited dave@example.com'::text) $$,
  'Sending an invitation is logged'
);
select throws_ok(
  $$ select public.invite_to_trip('10000000-0000-0000-0000-000000000001', 'carol@example.com') $$,
  '23505', 'This person has already been invited',
  'Someone with a pending invitation cannot be invited again (P2 US-03 AC2)'
);
select throws_ok(
  $$ select public.invite_to_trip('10000000-0000-0000-0000-000000000001', 'BOB@example.com') $$,
  '23505', 'This person is already a member of the trip',
  'A member cannot be invited to their own trip'
);
select throws_ok(
  $$ select public.invite_to_trip('10000000-0000-0000-0000-000000000001', 'not-an-email') $$,
  '22023', 'Enter a valid email address',
  'The email must look like an email address'
);
select throws_ok(
  $$ insert into public.invitations (trip_id, email) values ('10000000-0000-0000-0000-000000000001', 'gina@example.com') $$,
  '42501', null,
  'Invitations cannot be inserted directly, skipping the checks'
);

select pg_temp.act_as('00000000-0000-0000-0000-00000000000b', 'bob@example.com');
select lives_ok(
  $$ select public.invite_to_trip('10000000-0000-0000-0000-000000000001', 'ivy@example.com') $$,
  'Any member can invite, not only the organizer'
);
select is(
  (select invited_by from public.invitations where email = 'ivy@example.com'),
  '00000000-0000-0000-0000-00000000000b'::uuid,
  'The invitation records the member who sent it'
);

select pg_temp.act_as('00000000-0000-0000-0000-00000000000e', 'eve@example.com');
select throws_ok(
  $$ select public.invite_to_trip('10000000-0000-0000-0000-000000000001', 'eve@example.com') $$,
  'P0002', 'Trip not found',
  'A stranger cannot invite themselves to a trip'
);

select pg_temp.act_as(null);
select throws_ok(
  $$ select public.invite_to_trip('10000000-0000-0000-0000-000000000001', 'x@example.com') $$,
  '42501', null,
  'A visitor cannot invite anyone'
);

-- Seeing invitations
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b', 'bob@example.com');
select results_eq(
  'select email from public.invitations order by email',
  array['carol@example.com', 'dave@example.com', 'ivy@example.com'],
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

-- The invited person's view of their invitations
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c', 'Carol@Example.com');
select results_eq(
  'select id, city, member_count, invited_by_name from public.my_invitations()',
  $$ values ('20000000-0000-0000-0000-000000000001'::uuid, 'Test City'::text, 2::bigint, 'Alice'::text) $$,
  'The invited person sees their pending invitation with the trip details and who sent it'
);
select results_eq(
  $$ select start_date from public.my_invitations('20000000-0000-0000-0000-000000000001') $$,
  array[current_date + 30],
  'An invitation can be opened from its link'
);
select is_empty(
  $$ select * from public.my_invitations(gen_random_uuid()) $$,
  'An invalid link finds no invitation'
);
select pg_temp.act_as('00000000-0000-0000-0000-00000000000e', 'eve@example.com');
select is_empty(
  $$ select * from public.my_invitations('20000000-0000-0000-0000-000000000001') $$,
  'Someone else cannot open the invitation'
);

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
select is_empty(
  $$ select * from public.my_invitations('20000000-0000-0000-0000-000000000001') $$,
  'An already-used link finds no invitation'
);
select results_eq(
  $$ select action, user_id from public.change_log order by id desc limit 1 $$,
  $$ values ('member_joined'::text, '00000000-0000-0000-0000-00000000000c'::uuid) $$,
  'Joining the trip is logged'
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

-- Carol leaves the trip; the accepted invitation no longer lets her back in.
select lives_ok(
  $$ select public.leave_trip('10000000-0000-0000-0000-000000000001') $$,
  'A member can leave the trip'
);
select throws_ok(
  $$ select public.accept_invitation('20000000-0000-0000-0000-000000000001') $$,
  'P0002', 'Invitation not found',
  'An accepted invitation cannot be used to rejoin after leaving'
);
-- Checked as Alice: Carol can no longer see the trip's members, so an empty result as Carol proves nothing.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a', 'alice@example.com');
select is_empty(
  $$ select * from public.trip_members where user_id = '00000000-0000-0000-0000-00000000000c' $$,
  'Someone who left stays out of the trip'
);
select results_eq(
  $$ select count(*)::int from public.change_log where action = 'member_joined'
       and user_id = '00000000-0000-0000-0000-00000000000c' $$,
  array[1],
  'No second "joined the trip" entry is logged'
);

-- Defence in depth (NFR-03): an account whose email address is not confirmed in auth.users cannot
-- use invitations sent to that address. The main protection is the Auth setting "Confirm email",
-- which keeps unconfirmed accounts from logging in at all.
select pg_temp.act_as_admin();
insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-0000-0000-0000000000f1', 'mallory@example.com', '{"name": "Mallory"}', 'authenticated', 'authenticated');
insert into public.invitations (id, trip_id, email, invited_by) values (
  '20000000-0000-0000-0000-000000000002',
  '10000000-0000-0000-0000-000000000001',
  'mallory@example.com',
  '00000000-0000-0000-0000-00000000000a'
);

select pg_temp.act_as('00000000-0000-0000-0000-0000000000f1', 'mallory@example.com');
select is_empty(
  'select * from public.invitations',
  'An unconfirmed email address does not see the invitation sent to it'
);
select is_empty(
  'select * from public.my_invitations()',
  'An unconfirmed email address has no invitations listed'
);
select is_empty(
  $$ select * from public.my_invitations('20000000-0000-0000-0000-000000000002') $$,
  'An unconfirmed email address cannot open the invitation from its link'
);
select throws_ok(
  $$ select public.accept_invitation('20000000-0000-0000-0000-000000000002') $$,
  'P0002', 'Invitation not found',
  'An unconfirmed email address cannot accept the invitation'
);

-- Once the address is confirmed, for example by following the link in the email, it works.
select pg_temp.act_as_admin();
update auth.users set email_confirmed_at = now() where id = '00000000-0000-0000-0000-0000000000f1';

select pg_temp.act_as('00000000-0000-0000-0000-0000000000f1', 'mallory@example.com');
select results_eq(
  'select email from public.invitations',
  array['mallory@example.com'],
  'A confirmed email address sees the invitation sent to it'
);
select results_eq(
  'select id from public.my_invitations()',
  array['20000000-0000-0000-0000-000000000002'::uuid],
  'A confirmed email address has the invitation listed'
);
select is(
  public.accept_invitation('20000000-0000-0000-0000-000000000002'),
  '10000000-0000-0000-0000-000000000001'::uuid,
  'A confirmed email address can accept the invitation'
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
