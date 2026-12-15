-- Let trip organizers delete a trip and trip members leave a trip.
--
-- Both actions run through security definer RPC functions so table-level DELETE privileges on
-- trips and trip_members stay locked down. Deleting a trip cascades to members, invitations,
-- itinerary items, expenses and change log entries.

-- Deletes the trip and all of its data. Only the trip's organizer may call this.
create function public.delete_trip(p_trip_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Not logged in' using errcode = '42501';
  end if;

  if not public.is_trip_member(p_trip_id) then
    raise exception 'Trip not found' using errcode = 'P0002';
  end if;

  if not public.is_trip_organizer(p_trip_id) then
    raise exception 'Only the trip organizer can delete this trip' using errcode = '42501';
  end if;

  delete from public.trips where id = p_trip_id;
end;
$$;

-- Removes the caller from a trip they belong to. Organizers must delete the trip instead.
create function public.leave_trip(p_trip_id uuid)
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

revoke execute on function public.delete_trip(uuid), public.leave_trip(uuid) from public, anon;
grant execute on function public.delete_trip(uuid), public.leave_trip(uuid) to authenticated;
