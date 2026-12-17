-- Issue #112: invitations are matched on the email in the login token. The real protection against
-- someone registering an address they do not own (NFR-03) is the Supabase Auth setting "Confirm
-- email": with it off, Auth marks every new sign-up as confirmed and logs it in straight away; with
-- it on, an unconfirmed account cannot log in at all. config.jsonc now turns it on, and the hosted
-- project's setting must match.
-- As a second line of defence, invitations are also only visible to, and accepted by, a user whose
-- email is confirmed in auth.users. This does not help when "Confirm email" is off. People invited
-- by email confirm their address when they follow the link in the invitation email.

-- Whether the logged-in user has confirmed their email address (defence in depth, see above). A
-- security definer function, because logged-in users cannot read auth.users.
create function public.is_email_confirmed()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from auth.users
    where id = auth.uid() and email_confirmed_at is not null
  );
$$;

revoke execute on function public.is_email_confirmed() from public, anon;
grant execute on function public.is_email_confirmed() to authenticated;

-- Members still see their trip's invitations; the invited person needs a confirmed email.
alter policy "Members and invitee read invitations" on public.invitations
  using (
    public.is_trip_member(trip_id)
    or (
      email = lower((select auth.jwt()) ->> 'email')
      and (select public.is_email_confirmed())
    )
  );

-- Accept an invitation sent to the caller's confirmed email and join the trip (US-07).
-- Returns the trip id. A pending invitation can be accepted, and a current member can open their
-- accepted one again; someone who left the trip cannot rejoin with it.
create or replace function public.accept_invitation(p_invitation_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  invite public.invitations;
begin
  select i.* into invite
  from public.invitations i
  where i.id = p_invitation_id
    and i.email = lower(auth.jwt() ->> 'email')
    and (
      i.status = 'pending'
      or exists (
        select 1 from public.trip_members m
        where m.trip_id = i.trip_id and m.user_id = auth.uid()
      )
    )
    and public.is_email_confirmed();

  if invite.id is null then
    raise exception 'Invitation not found' using errcode = 'P0002';
  end if;

  insert into public.trip_members (trip_id, user_id, role)
  values (invite.trip_id, auth.uid(), 'member')
  on conflict (trip_id, user_id) do nothing;

  update public.invitations
  set status = 'accepted', accepted_at = now()
  where id = invite.id and status = 'pending';

  return invite.trip_id;
end;
$$;

-- The pending invitations sent to the logged-in user's confirmed email (unchanged apart from the
-- confirmed email check).
create or replace function public.my_invitations(p_invitation_id uuid default null)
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
    and public.is_email_confirmed()
    and (p_invitation_id is null or i.id = p_invitation_id)
  order by i.sent_at desc;
$$;
