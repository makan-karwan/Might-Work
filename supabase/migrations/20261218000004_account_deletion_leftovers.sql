-- NFR-04 (#113): deleting an account must not leave trips nobody can open or manage.
--   - A trip where the person was the only member is deleted with everything in it (items, expenses,
--     invitations and log), as leave_trip() already does when the last member leaves.
--   - A trip they organized, with other members, passes to the member who has been on it longest.
--   - Their id no longer stays in the log.
-- trips.organizer_id is therefore no longer only "set to null when the organizer's account goes": it is
-- handed to the next member, and trip_members.role = 'organizer' follows it.
--
-- Two people can leave at the same moment (the organizer deleting their account while the only other
-- member leaves). Under READ COMMITTED each would still see the other's membership, so the trip could
-- end with no members, or the hand-over could point at someone who has just left. delete_account() and
-- leave_trip() therefore lock the trip rows first, always in id order so they cannot deadlock each other;
-- whoever comes second waits and then sees the committed result.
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

  -- Wait for anyone else leaving these trips at the same time (see the note at the top of the file).
  perform 1
  from public.trips t
  where t.id in (select m.trip_id from public.trip_members m where m.user_id = v_user_id)
  order by t.id
  for update;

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

  -- Same for "left the trip" entries. Those are only logged once the member_left trigger exists, so
  -- until then this matches no rows.
  update public.change_log
  set item_title = 'a former member', item_id = null
  where action = 'member_left' and item_id = v_user_id;

  delete from public.invitations where email = any (v_emails);

  -- The rest follows from the foreign keys: the profile and memberships go, and trip content stays
  -- without their name.
  delete from auth.users where id = v_user_id;
end;
$$;

-- Same as in 20261214000000_delete_and_leave_trip.sql, except that it locks the trip row first so it
-- cannot run at the same moment as a delete_account() or another leave on the same trip.
create or replace function public.leave_trip(p_trip_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text;
begin
  if auth.uid() is null then
    raise exception 'Not logged in' using errcode = '42501';
  end if;

  -- Only members take the lock, so nobody can hold up a trip they are not on.
  perform 1
  from public.trips t
  where t.id = p_trip_id
    and exists (select 1 from public.trip_members m where m.trip_id = t.id and m.user_id = auth.uid())
  for update;

  select m.role into v_role
  from public.trip_members m
  where m.trip_id = p_trip_id and m.user_id = auth.uid();

  if v_role is null then
    raise exception 'Trip not found' using errcode = 'P0002';
  end if;

  if v_role = 'organizer' then
    raise exception 'The trip organizer cannot leave the trip' using errcode = '42501';
  end if;

  delete from public.trip_members
  where trip_id = p_trip_id and user_id = auth.uid();

  -- If the organizer previously deleted their account and the last member leaves, remove the empty trip.
  if not exists (select 1 from public.trip_members m where m.trip_id = p_trip_id) then
    delete from public.trips where id = p_trip_id;
  end if;
end;
$$;

-- Repair what earlier account deletions left behind. Each statement only touches rows that are still
-- broken, so running them again changes nothing, and they do nothing on an empty database.

-- Trips with no members.
delete from public.trips t
where not exists (select 1 from public.trip_members m where m.trip_id = t.id);

-- Trips with members but no organizer: the longest-standing member takes over.
with successors as (
  select distinct on (m.trip_id) m.trip_id, m.user_id
  from public.trip_members m
  where not exists (
    select 1 from public.trip_members o where o.trip_id = m.trip_id and o.role = 'organizer'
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

-- "joined the trip" entries that still hold the id of an account that no longer exists.
update public.change_log
set item_id = null
where action = 'member_joined' and item_id is not null
  and item_id not in (select id from public.profiles);
