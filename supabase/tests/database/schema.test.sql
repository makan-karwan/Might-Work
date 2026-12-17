-- Structure tests: the right tables, functions and access rules exist, and nothing is left open.
begin;
\ir _setup.psql

select plan(22);

select tables_are(
  'public',
  array['change_log', 'destinations', 'expenses', 'invitations', 'itinerary_items', 'profiles', 'trip_members', 'trips'],
  'The public schema has exactly the expected tables'
);
select views_are('public', array['trip_overview'], 'The public schema has exactly the expected views');
-- rls_auto_enable is installed by Supabase on hosted projects only; it is not part of our schema.
select bag_eq(
  $$ select proname::text from pg_proc
     where pronamespace = 'public'::regnamespace and proname <> 'rls_auto_enable' $$,
  array['accept_invitation', 'check_item_date', 'create_trip', 'delete_account', 'delete_trip',
        'handle_new_user', 'health_check', 'invite_to_trip', 'is_trip_member', 'is_trip_organizer',
        'leave_trip', 'log_trip_change', 'my_invitations', 'search_cities', 'set_expense_created_at',
        'set_updated_at', 'shares_trip_with', 'is_email_confirmed'],
  'The public schema has exactly the expected functions'
);

select is_empty(
  $$ select c.relname from pg_class c
     where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and not c.relrowsecurity $$,
  'Row level security is enabled on every table'
);
select is_empty(
  $$ select c.relname, p.privilege_type
     from pg_class c, lateral (values ('select'), ('insert'), ('update'), ('delete'), ('truncate'),
                                      ('references'), ('trigger'), ('maintain')) as p (privilege_type)
     where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v')
       and has_table_privilege('anon', c.oid, p.privilege_type)
       and not (c.relname = 'destinations' and p.privilege_type = 'select') $$,
  'Visitors who are not logged in can only read the destinations'
);
select is_empty(
  $$ select c.relname, p.privilege_type
     from pg_class c, lateral (values ('truncate'), ('references'), ('trigger'), ('maintain')) as p (privilege_type)
     where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v')
       and has_table_privilege('authenticated', c.oid, p.privilege_type) $$,
  'Logged-in users cannot truncate tables or add triggers or references'
);
select is_empty(
  $$ select p.proname from pg_proc p
     where p.pronamespace = 'public'::regnamespace and p.proname not in ('health_check', 'search_cities')
       and p.prorettype <> 'event_trigger'::regtype
       and has_function_privilege('anon', p.oid, 'execute') $$,
  'Visitors who are not logged in can only call health_check and search_cities'
);
select is_empty(
  $$ select p.proname from pg_proc p
     where p.pronamespace = 'public'::regnamespace
       and p.proname in ('check_item_date', 'handle_new_user', 'log_trip_change', 'set_expense_created_at',
                       'set_updated_at')
       and has_function_privilege('authenticated', p.oid, 'execute') $$,
  'Logged-in users cannot call the trigger functions directly'
);
select ok(
  has_function_privilege('anon', 'public.health_check()', 'execute'),
  'Visitors who are not logged in can call health_check'
);
select is_empty(
  $$ select p.proname from pg_proc p
     where p.pronamespace = 'public'::regnamespace and p.prosecdef and p.proname <> 'rls_auto_enable'
       and not coalesce(p.proconfig, '{}') @> array['search_path=""'] $$,
  'Every security definer function pins an empty search_path'
);
select ok(
  (select 'security_invoker=true' = any (c.reloptions) from pg_class c where c.oid = 'public.trip_overview'::regclass),
  'trip_overview runs with the caller''s access rules'
);

select has_trigger('auth', 'users', 'on_auth_user_created', 'Sign-up creates a profile');
select has_trigger('public', 'itinerary_items', 'itinerary_items_set_updated_at', 'Item edits update updated_at');
select has_trigger('public', 'itinerary_items', 'itinerary_items_check_date', 'Item dates are checked against the trip');

select policies_are('public', 'profiles',
  array['Read own and fellow members'' profiles', 'Update own profile']);
select policies_are('public', 'destinations', array['Everyone reads destinations']);
select policies_are('public', 'trips', array['Members read their trips', 'Organizer updates the trip']);
select policies_are('public', 'trip_members', array['Members see who is on the trip']);
select policies_are('public', 'invitations',
  array['Members and invitee read invitations', 'Organizer withdraws invitations']);
select policies_are('public', 'itinerary_items',
  array['Members read items', 'Members add items', 'Members edit items', 'Members delete items']);
select policies_are('public', 'expenses',
  array['Members read expenses', 'Members record expenses paid by a member', 'Members remove expenses']);
select policies_are('public', 'change_log',
  array['Members read the change log']);

select * from finish();
rollback;
