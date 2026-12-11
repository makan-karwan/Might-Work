-- Issue #66: a change log for each trip (US-16, T5).
--
-- Every change to a trip is now recorded by the database itself, so no page can forget to log a
-- change and nobody can write a false entry: trip created, member invited, member joined, itinerary
-- item added / edited / deleted, expense recorded / removed. Each entry stores who made the change
-- (the logged-in user), a short description of it, and the time.

-- New actions, with the old item actions renamed to match.
alter table public.change_log drop constraint change_log_action_check;

update public.change_log
set action = case action
  when 'add' then 'item_added'
  when 'edit' then 'item_edited'
  when 'delete' then 'item_deleted'
end;

alter table public.change_log add constraint change_log_action_check check (
  action in (
    'trip_created', 'member_invited', 'member_joined',
    'item_added', 'item_edited', 'item_deleted',
    'expense_recorded', 'expense_removed'
  )
);

-- A short description of the change, shown on the Activity tab after the person's name,
-- for example "added Museum" or "invited sam@example.com".
alter table public.change_log add column summary text;

update public.change_log
set summary = case action
  when 'item_added' then 'added ' || item_title
  when 'item_edited' then 'edited ' || item_title
  when 'item_deleted' then 'deleted ' || item_title
end;

alter table public.change_log alter column summary set not null;

-- Users no longer write log entries; the triggers below do.
drop policy "Members write log entries as themselves" on public.change_log;
revoke insert on public.change_log from authenticated;

-- Writes one log entry for a change to a trip, its members, invitations, itinerary or expenses.
-- security definer so it can write to change_log, which users cannot.
create function public.log_trip_change()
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
begin
  if tg_table_name = 'trips' then
    v_trip_id := new.id;
    v_action := 'trip_created';
    v_item_id := new.id;
    select d.city into v_item_title from public.destinations d where d.id = new.destination_id;
    v_summary := 'created the trip to ' || v_item_title;

  elsif tg_table_name = 'invitations' then
    v_trip_id := new.trip_id;
    v_action := 'member_invited';
    v_item_id := new.id;
    v_item_title := new.email;
    v_summary := 'invited ' || new.email;

  elsif tg_table_name = 'trip_members' then
    -- The organizer joins when the trip is created, which is already logged as trip_created.
    if new.role <> 'member' then
      return null;
    end if;
    v_trip_id := new.trip_id;
    v_action := 'member_joined';
    v_item_id := new.user_id;
    select p.name into v_item_title from public.profiles p where p.id = new.user_id;
    v_summary := 'joined the trip';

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

  insert into public.change_log (trip_id, user_id, action, item_id, item_title, summary)
  values (v_trip_id, auth.uid(), v_action, v_item_id, v_item_title, v_summary);

  return null;
end;
$$;

revoke execute on function public.log_trip_change() from public, anon, authenticated;

create trigger trips_log_change
  after insert on public.trips
  for each row execute function public.log_trip_change();

create trigger invitations_log_change
  after insert on public.invitations
  for each row execute function public.log_trip_change();

create trigger trip_members_log_change
  after insert on public.trip_members
  for each row execute function public.log_trip_change();

create trigger itinerary_items_log_change
  after insert or update or delete on public.itinerary_items
  for each row execute function public.log_trip_change();

create trigger expenses_log_change
  after insert or delete on public.expenses
  for each row execute function public.log_trip_change();
