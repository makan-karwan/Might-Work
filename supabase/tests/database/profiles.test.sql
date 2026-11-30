-- Profiles: created on sign-up (US-01), visible only to yourself and fellow trip members (NFR-03),
-- and holding only a name and email (NFR-04).
begin;
\ir _setup.psql

select plan(15);

-- Sign-up trigger (runs as the auth service, so no act_as here).
insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-0000-0000-0000000000d1', 'Dan.Mixed@Example.COM', '{"name": "  Dan  "}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000d2', 'noname@example.com', '{}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000d3', 'blank@example.com', '{"name": "   "}', 'authenticated', 'authenticated');

select is(
  (select name from public.profiles where id = '00000000-0000-0000-0000-0000000000d1'),
  'Dan',
  'Sign-up stores the name from the sign-up form, trimmed'
);
select is(
  (select email from public.profiles where id = '00000000-0000-0000-0000-0000000000d1'),
  'dan.mixed@example.com',
  'Sign-up stores the email in lower case'
);
select is(
  (select name from public.profiles where id = '00000000-0000-0000-0000-0000000000d2'),
  'noname',
  'A missing name falls back to the start of the email'
);
select is(
  (select name from public.profiles where id = '00000000-0000-0000-0000-0000000000d3'),
  'blank',
  'A blank name falls back to the start of the email'
);
select columns_are(
  'public', 'profiles', array['id', 'name', 'email', 'created_at'],
  'Profiles store only name and email as personal data (NFR-04)'
);

-- Reading profiles.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a', 'alice@example.com');
select results_eq(
  'select name from public.profiles order by name',
  array['Alice', 'Bob'],
  'A member sees their own profile and their fellow members, not invitees or strangers'
);

select pg_temp.act_as('00000000-0000-0000-0000-00000000000e', 'eve@example.com');
select results_eq(
  'select name from public.profiles',
  array['Eve'],
  'A user on no shared trip sees only their own profile'
);

select pg_temp.act_as(null);
select throws_ok('select * from public.profiles', '42501', null, 'Visitors cannot read profiles');

-- Changing profiles.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a', 'alice@example.com');
select lives_ok(
  $$ update public.profiles set name = 'Alice A.' where id = '00000000-0000-0000-0000-00000000000a' $$,
  'A user can change their own name'
);
select is(
  (select name from public.profiles where id = '00000000-0000-0000-0000-00000000000a'),
  'Alice A.',
  'The new name is saved'
);

update public.profiles set name = 'Hacked' where id = '00000000-0000-0000-0000-00000000000b';
select is(
  (select name from public.profiles where id = '00000000-0000-0000-0000-00000000000b'),
  'Bob',
  'A user cannot change someone else''s name'
);

select throws_ok(
  $$ update public.profiles set email = 'new@example.com' where id = '00000000-0000-0000-0000-00000000000a' $$,
  '42501', null,
  'A user cannot change their email through the profile'
);
select throws_ok(
  $$ update public.profiles set name = '' where id = '00000000-0000-0000-0000-00000000000a' $$,
  '23514', null,
  'A name cannot be empty'
);
select throws_ok(
  $$ insert into public.profiles (id, name, email) values (gen_random_uuid(), 'Fake', 'fake@example.com') $$,
  '42501', null,
  'Users cannot create profiles directly'
);
select throws_ok(
  $$ delete from public.profiles where id = '00000000-0000-0000-0000-00000000000a' $$,
  '42501', null,
  'Users cannot delete profiles directly (they use delete_account)'
);

select * from finish();
rollback;
