-- Issue #63: invite people by email and accept invitations (US-06, US-07, T3).
--
-- Any member of a trip can now invite people, through invite_to_trip(), which refuses someone who
-- is already a member or already has a pending invitation. The invited person, who cannot read
-- the trip yet, sees its details through my_invitations(). "invited ..." and "joined the trip" are
-- logged by the change log triggers.

-- Invitations are only sent through invite_to_trip(), so its checks cannot be skipped.
drop policy "Organizer sends invitations" on public.invitations;
revoke insert on public.invitations from authenticated;

-- Invite someone to a trip by email. Returns the invitation id (the link is /invitations/<id>).
create function public.invite_to_trip(p_trip_id uuid, p_email text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(trim(p_email));
  v_invitation_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Not logged in' using errcode = '42501';
  end if;

  if not public.is_trip_member(p_trip_id) then
    raise exception 'Trip not found' using errcode = 'P0002';
  end if;

  if v_email is null or v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then
    raise exception 'Enter a valid email address' using errcode = '22023';
  end if;

  if exists (
    select 1 from public.trip_members m join public.profiles p on p.id = m.user_id
    where m.trip_id = p_trip_id and p.email = v_email
  ) then
    raise exception 'This person is already a member of the trip' using errcode = '23505';
  end if;

  if exists (
    select 1 from public.invitations i
    where i.trip_id = p_trip_id and i.email = v_email and i.status = 'pending'
  ) then
    raise exception 'This person has already been invited' using errcode = '23505';
  end if;

  -- An old accepted invitation for someone who has since left can be replaced.
  delete from public.invitations i where i.trip_id = p_trip_id and i.email = v_email;

  insert into public.invitations (trip_id, email, invited_by)
  values (p_trip_id, v_email, auth.uid())
  returning id into v_invitation_id;

  return v_invitation_id;
end;
$$;

-- The pending invitations sent to the logged-in user's email, with what they need to decide:
-- the destination, dates, member count and who sent it. Pass an id to get just that invitation;
-- an invalid or already-used link returns no rows ("Invitation not found").
create function public.my_invitations(p_invitation_id uuid default null)
returns table (
  id uuid,
  trip_id uuid,
  city text,
  country text,
  start_date date,
  end_date date,
  member_count bigint,
  invited_by_name text,
  sent_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    i.id,
    t.id,
    d.city,
    d.country,
    t.start_date,
    t.end_date,
    (select count(*) from public.trip_members m where m.trip_id = t.id),
    p.name,
    i.sent_at
  from public.invitations i
  join public.trips t on t.id = i.trip_id
  join public.destinations d on d.id = t.destination_id
  left join public.profiles p on p.id = i.invited_by
  where i.status = 'pending'
    and i.email = lower((select auth.jwt()) ->> 'email')
    and (p_invitation_id is null or i.id = p_invitation_id)
  order by i.sent_at desc;
$$;

revoke execute on function public.invite_to_trip(uuid, text), public.my_invitations(uuid) from public, anon;
grant execute on function public.invite_to_trip(uuid, text), public.my_invitations(uuid) to authenticated;
