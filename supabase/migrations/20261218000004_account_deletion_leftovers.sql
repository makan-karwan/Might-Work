-- NFR-04 (#113): deleting an account must not leave trips nobody can open or manage.
--   - A trip where the person was the only member is deleted with everything in it (items, expenses,
--     invitations and log), as leave_trip() already does when the last member leaves.
--   - A trip they organized, with other members, passes to the member who has been on it longest.
--   - Their id no longer stays in the log.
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

  -- Trips with nobody else in them would be left behind with no one able to read or delete them.
  delete from public.trips t
  where exists (
      select 1 from public.trip_members m where m.trip_id = t.id and m.user_id = v_user_id
    )
    and not exists (
      select 1 from public.trip_members m where m.trip_id = t.id and m.user_id <> v_user_id
    );

  -- The organizer role goes to the longest-standing remaining member (the lowest user id breaks a tie),
  -- so the trip can still be edited and deleted, and invitations withdrawn.
  with successors as (
    select distinct on (m.trip_id) m.trip_id, m.user_id
    from public.trip_members m
    where m.user_id <> v_user_id
      and exists (
        select 1 from public.trip_members o
        where o.trip_id = m.trip_id and o.user_id = v_user_id and o.role = 'organizer'
      )
    order by m.trip_id, m.joined_at, m.user_id
  ),
  promoted as (
    update public.trip_members m
    set role = 'organizer'
    from successors s
    where m.trip_id = s.trip_id and m.user_id = s.user_id
    returning m.trip_id, m.user_id
  )
  update public.trips t
  set organizer_id = p.user_id
  from promoted p
  where t.id = p.trip_id;

  -- "invited sam@example.com" keeps the event, without the email.
  update public.change_log
  set item_title = 'a former member', summary = 'invited a former member'
  where action = 'member_invited' and item_title = any (v_emails);

  -- "joined the trip" keeps the event, without the name copied when it was logged or the user's id.
  update public.change_log
  set item_title = 'a former member', item_id = null
  where action = 'member_joined' and item_id = v_user_id;

  delete from public.invitations where email = any (v_emails);

  -- The rest follows from the foreign keys: the profile and memberships go, and trip content stays
  -- without their name.
  delete from auth.users where id = v_user_id;
end;
$$;
