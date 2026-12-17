-- Issue #109: the change log now also records members leaving, invitations being withdrawn and
-- trip details being edited, so other members' open pages (US-15) and the Activity tab (US-16)
-- find out about them.
--
--   member_left          a trip_members row is deleted: leave_trip(), or the account is deleted.
--   invitation_withdrawn a pending invitation is deleted by the organizer.
--   trip_edited          the title, destination or dates of a trip are changed.
--
-- Nothing is logged when the whole trip is deleted (its members and invitations go with it).
-- Removing an old accepted invitation (invite_to_trip) or deleting the invitations sent to
-- the person whose account is being deleted (delete_account) is not a withdrawal. The withdrawal
-- entry does not copy the email. member_left keeps the name of someone who left, so delete_account
-- now erases it (below); a member removed by the account deletion itself is logged without name or id.

alter table public.change_log drop constraint change_log_action_check;

alter table public.change_log add constraint change_log_action_check check (
  action in (
    'trip_created', 'trip_edited', 'member_invited', 'invitation_withdrawn', 'member_joined', 'member_left',
    'item_added', 'item_edited', 'item_deleted',
    'expense_recorded', 'expense_removed'
  )
);

-- Writes one log entry for a change to a trip, its members, invitations, itinerary or expenses.
-- security definer so it can write to change_log, which users cannot.
create or replace function public.log_trip_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_trip_id uuid;
  v_action text;
  v_item_id uuid;
  v_item_title text;
  v_summary text;
  v_user_id uuid := auth.uid();
  v_changed text[];
begin
  if tg_table_name = 'trips' then
    v_trip_id := new.id;
    v_item_id := new.id;
    if tg_op = 'INSERT' then
      v_action := 'trip_created';
      select d.city into v_item_title from public.destinations d where d.id = new.destination_id;
      v_summary := 'created the trip to ' || v_item_title;
    else
      -- Only what the members can see counts: handing over the organizer role changes nothing here.
      v_changed := array_remove(array[
        case when new.title is distinct from old.title then 'title' end,
        case when new.destination_id is distinct from old.destination_id then 'destination' end,
        case when new.start_date is distinct from old.start_date
          or new.end_date is distinct from old.end_date then 'dates' end
      ], null);
      if cardinality(v_changed) = 0 then
        return null;
      end if;
      v_action := 'trip_edited';
      v_item_title := coalesce(new.title, 'the trip');
      v_summary := 'changed the trip ' || array_to_string(v_changed, ', ');
    end if;

  elsif tg_table_name = 'invitations' then
    if tg_op = 'INSERT' then
      v_trip_id := new.trip_id;
      v_action := 'member_invited';
      v_item_id := new.id;
      v_item_title := new.email;
      v_summary := 'invited ' || new.email;
    else
      -- Only a pending invitation can be withdrawn. Deleting the invitations sent to your own
      -- email (delete_account) is not a withdrawal either.
      if old.status <> 'pending'
        or old.email = lower(auth.jwt() ->> 'email')
        or exists (select 1 from public.profiles p where p.id = v_user_id and p.email = old.email)
      then
        return null;
      end if;
      v_trip_id := old.trip_id;
      v_action := 'invitation_withdrawn';
      v_item_id := old.id;
      v_item_title := 'an invitation';
      v_summary := 'withdrew an invitation';
    end if;

  elsif tg_table_name = 'trip_members' then
    if tg_op = 'INSERT' then
      -- The organizer joins when the trip is created, which is already logged as trip_created.
      if new.role <> 'member' then
        return null;
      end if;
      v_trip_id := new.trip_id;
      v_action := 'member_joined';
      v_item_id := new.user_id;
      select p.name into v_item_title from public.profiles p where p.id = new.user_id;
      v_summary := 'joined the trip';
    else
      -- The name is copied like member_joined does, because the other members can no longer read
      -- the profile of someone who left. When the profile is already gone the account is being
      -- deleted, so neither the name nor the id is kept.
      v_trip_id := old.trip_id;
      v_action := 'member_left';
      select p.id, p.name into v_item_id, v_item_title from public.profiles p where p.id = old.user_id;
      v_item_title := coalesce(v_item_title, 'a former member');
      v_summary := 'left the trip';
    end if;

  elsif tg_table_name = 'itinerary_items' then
    if tg_op = 'INSERT' then
      v_trip_id := new.trip_id;
      v_action := 'item_added';
      v_item_id := new.id;
      v_item_title := new.title;
      v_summary := 'added ' || new.title;
    elsif tg_op = 'UPDATE' then
      -- Ignore updates that change nothing the members can see, such as created_by being cleared
      -- when the person who added the item deletes their account.
      if to_jsonb(new) - 'created_by' - 'updated_at' = to_jsonb(old) - 'created_by' - 'updated_at' then
        return null;
      end if;
      v_trip_id := new.trip_id;
      v_action := 'item_edited';
      v_item_id := new.id;
      v_item_title := new.title;
      v_summary := 'edited ' || new.title;
    else
      v_trip_id := old.trip_id;
      v_action := 'item_deleted';
      v_item_id := old.id;
      v_item_title := old.title;
      v_summary := 'deleted ' || old.title;
    end if;

  elsif tg_table_name = 'expenses' then
    if tg_op = 'INSERT' then
      v_trip_id := new.trip_id;
      v_action := 'expense_recorded';
      v_item_id := new.id;
      v_item_title := new.description;
      v_summary := 'recorded expense ' || new.description || ' (' || new.amount || ')';
    else
      v_trip_id := old.trip_id;
      v_action := 'expense_removed';
      v_item_id := old.id;
      v_item_title := old.description;
      v_summary := 'removed an expense: ' || old.description;
    end if;
  end if;

  -- Nothing to log when the whole trip is being deleted.
  if not exists (select 1 from public.trips t where t.id = v_trip_id) then
    return null;
  end if;

  -- When an account is being deleted its profile is already gone, so there is no one to credit.
  if not exists (select 1 from public.profiles p where p.id = v_user_id) then
    v_user_id := null;
  end if;

  insert into public.change_log (trip_id, user_id, action, item_id, item_title, summary)
  values (v_trip_id, v_user_id, v_action, v_item_id, v_item_title, v_summary);

  return null;
end;
$$;

drop trigger trips_log_change on public.trips;
create trigger trips_log_change
  after insert or update of title, destination_id, start_date, end_date on public.trips
  for each row execute function public.log_trip_change();

drop trigger invitations_log_change on public.invitations;
create trigger invitations_log_change
  after insert or delete on public.invitations
  for each row execute function public.log_trip_change();

drop trigger trip_members_log_change on public.trip_members;
create trigger trip_members_log_change
  after insert or delete on public.trip_members
  for each row execute function public.log_trip_change();

-- NFR-04 (#50): as before (20261217000001_erase_account_data.sql), plus "left the trip" entries
-- keep the event without the name and id copied when it was logged.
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

  -- "left the trip" keeps the event, without the name and id copied when it was logged.
  update public.change_log
  set item_title = 'a former member', item_id = null
  where action = 'member_left' and item_id = v_user_id;

  delete from public.invitations where email = any (v_emails);

  -- The rest follows from the foreign keys: the profile and memberships go, and trip content stays
  -- without their name.
  delete from auth.users where id = v_user_id;
end;
$$;
