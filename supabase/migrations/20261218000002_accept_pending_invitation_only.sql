-- An invitation can only be accepted while it is pending, so someone who left a trip needs a new
-- invitation to rejoin it. A current member can still re-open an accepted invitation, which does nothing.
-- create or replace keeps the existing execute grants (authenticated only).
create or replace function public.accept_invitation(p_invitation_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  invite public.invitations;
begin
  select * into invite
  from public.invitations i
  where i.id = p_invitation_id
    and i.email = lower(auth.jwt() ->> 'email')
    and (
      i.status = 'pending'
      or exists (
        select 1 from public.trip_members m
        where m.trip_id = i.trip_id and m.user_id = auth.uid()
      )
    );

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
