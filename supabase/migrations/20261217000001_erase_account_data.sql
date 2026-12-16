-- NFR-04 (#50): deleting an account also erases the person's email and name where they were copied
-- outside their profile: invitations sent to their email, and activity log entries that name them.
create or replace function public.delete_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_emails text[];
begin
  if v_user_id is null then
    raise exception 'Not logged in' using errcode = '42501';
  end if;

  -- Invitations are stored in lower case; check the login's email and the profile's in case they differ.
  select array_remove(array[lower(u.email), lower(p.email)], null)
  into v_emails
  from auth.users u
  left join public.profiles p on p.id = u.id
  where u.id = v_user_id;

  -- "invited sam@example.com" keeps the event, without the email.
  update public.change_log
  set item_title = 'a former member', summary = 'invited a former member'
  where action = 'member_invited' and item_title = any (v_emails);

  -- "joined the trip" keeps the event, without the name copied when it was logged.
  update public.change_log
  set item_title = 'a former member'
  where action = 'member_joined' and item_id = v_user_id;

  delete from public.invitations where email = any (v_emails);

  -- The rest follows from the foreign keys: the profile and memberships go, and trip content stays
  -- without their name.
  delete from auth.users where id = v_user_id;
end;
$$;
