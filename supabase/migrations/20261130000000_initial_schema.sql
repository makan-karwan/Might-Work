-- T1: Initial database schema for Rebaz (Might Work).
--
-- Based on the P4 domain model (Figure 4.4) and design class diagram (Figure 4.5), with these
-- adaptations:
--   * User passwords live in Supabase Auth (auth.users), which stores them hashed (NFR-03).
--     public.profiles holds only the name and email (NFR-04).
--   * TripOrganizer and TripMember are not separate tables: trip_members.role says which one a
--     user is for a given trip.
--   * Itinerary is 1:1 with Trip, so itinerary_items point straight at the trip.
--   * Trip status (Draft, Inviting, Planning, Ongoing, Completed from the P4 state machine) is
--     computed by the trip_overview view, not stored, so it can never go stale.
--
-- Access rules (NFR-03): every table has row level security. A user can only read or change
-- trips they belong to.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

-- One profile per registered user, created automatically on sign-up.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 100),
  email text not null unique,
  created_at timestamptz not null default now()
);

-- Cities a trip can go to (US-04 searches this table by name).
create table public.destinations (
  id bigint generated always as identity primary key,
  city text not null,
  country text not null,
  image_url text,
  unique (city, country)
);

create table public.trips (
  id uuid primary key default gen_random_uuid(),
  title text check (char_length(title) <= 100),
  destination_id bigint not null references public.destinations (id),
  -- Kept as null if the organizer deletes their account, so the other members keep the trip.
  organizer_id uuid references public.profiles (id) on delete set null,
  start_date date not null,
  end_date date not null,
  created_at timestamptz not null default now(),
  -- The end date may not be before the start date (TripController.validateDates).
  constraint trips_dates_valid check (end_date >= start_date)
);

create table public.trip_members (
  trip_id uuid not null references public.trips (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'member' check (role in ('organizer', 'member')),
  joined_at timestamptz not null default now(),
  primary key (trip_id, user_id)
);

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  -- Stored in lower case so the same person cannot be invited twice with different casing.
  email text not null check (email = lower(email)),
  invited_by uuid references public.profiles (id) on delete set null default auth.uid(),
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  sent_at timestamptz not null default now(),
  accepted_at timestamptz,
  unique (trip_id, email)
);

create table public.itinerary_items (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  kind text not null check (kind in ('transport', 'lodging', 'activity')),
  title text not null check (char_length(title) between 1 and 200),
  item_date date not null,
  start_time time not null,
  end_time time not null,
  location text,
  note text,
  url text,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- An item must end after it starts.
  constraint itinerary_items_times_valid check (end_time > start_time)
);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  paid_by uuid references public.profiles (id) on delete set null default auth.uid(),
  amount numeric(10, 2) not null check (amount > 0),
  description text not null check (char_length(description) between 1 and 200),
  category text,
  expense_date date not null default current_date,
  created_at timestamptz not null default now()
);

-- Who changed what and when (US-16). Rows are never edited or deleted by users.
create table public.change_log (
  id bigint generated always as identity primary key,
  trip_id uuid not null references public.trips (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete set null default auth.uid(),
  action text not null check (action in ('add', 'edit', 'delete')),
  -- No foreign key: the item may since have been deleted, but the log entry stays.
  item_id uuid,
  item_title text not null,
  created_at timestamptz not null default now()
);

-- Indexes for the foreign keys and the lookups the app makes most often.
create index trip_members_user_id_idx on public.trip_members (user_id);
create index invitations_email_idx on public.invitations (email);
create index itinerary_items_trip_date_idx on public.itinerary_items (trip_id, item_date, start_time);
create index expenses_trip_id_idx on public.expenses (trip_id);
create index change_log_trip_created_idx on public.change_log (trip_id, created_at desc);
create index trips_destination_id_idx on public.trips (destination_id);
create index destinations_city_idx on public.destinations (lower(city));

-- ---------------------------------------------------------------------------
-- Helper functions used by the access rules
-- ---------------------------------------------------------------------------
-- These are security definer so that a policy on trip_members can look at trip_members without
-- triggering its own policy again (infinite recursion).

create function public.is_trip_member(target_trip_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.trip_members
    where trip_id = target_trip_id and user_id = auth.uid()
  );
$$;

create function public.is_trip_organizer(target_trip_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.trip_members
    where trip_id = target_trip_id and user_id = auth.uid() and role = 'organizer'
  );
$$;

-- True if the current user and the given user are both members of at least one trip.
create function public.shares_trip_with(other_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.trip_members mine
    join public.trip_members theirs on theirs.trip_id = mine.trip_id
    where mine.user_id = auth.uid() and theirs.user_id = other_user_id
  );
$$;

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------

-- Create a profile when someone registers. The app passes the name in the sign-up metadata:
-- supabase.auth.signUp({ email, password, options: { data: { name } } })
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, name, email)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'name'), ''), split_part(new.email, '@', 1)),
    lower(new.email)
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Keep itinerary_items.updated_at current on every edit.
create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger itinerary_items_set_updated_at
  before update on public.itinerary_items
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- API functions (called with supabase.rpc)
-- ---------------------------------------------------------------------------

-- Create a trip and add the caller as its organizer in one step (P4 sequence diagram, messages
-- 7 and 8: saveTrip then addMember). Returns the new trip id.
create function public.create_trip(
  p_destination_id bigint,
  p_start_date date,
  p_end_date date,
  p_title text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_trip_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Not logged in' using errcode = '42501';
  end if;

  insert into public.trips (title, destination_id, organizer_id, start_date, end_date)
  values (p_title, p_destination_id, auth.uid(), p_start_date, p_end_date)
  returning id into new_trip_id;

  insert into public.trip_members (trip_id, user_id, role)
  values (new_trip_id, auth.uid(), 'organizer');

  return new_trip_id;
end;
$$;

-- Accept an invitation sent to the caller's email and join the trip (US-07). Returns the trip id.
create function public.accept_invitation(p_invitation_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  invite public.invitations;
begin
  select * into invite
  from public.invitations
  where id = p_invitation_id
    and email = lower(auth.jwt() ->> 'email');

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

-- Delete the caller's account and personal data (US-03, NFR-04). Their profile and memberships
-- are removed by the "on delete cascade" foreign keys.
create function public.delete_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Not logged in' using errcode = '42501';
  end if;

  delete from auth.users where id = auth.uid();
end;
$$;

-- Only logged-in users may call these functions.
revoke execute on function
  public.is_trip_member(uuid),
  public.is_trip_organizer(uuid),
  public.shares_trip_with(uuid),
  public.create_trip(bigint, date, date, text),
  public.accept_invitation(uuid),
  public.delete_account()
from public, anon;

grant execute on function
  public.is_trip_member(uuid),
  public.is_trip_organizer(uuid),
  public.shares_trip_with(uuid),
  public.create_trip(bigint, date, date, text),
  public.accept_invitation(uuid),
  public.delete_account()
to authenticated;

-- Trigger functions are never called directly.
revoke execute on function public.handle_new_user(), public.set_updated_at() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Views
-- ---------------------------------------------------------------------------

-- Each trip with its destination, member count and life-cycle status (P4 state machine).
-- security_invoker makes the view obey the caller's row level security.
create view public.trip_overview
with (security_invoker = true)
as
select
  t.id,
  t.title,
  t.start_date,
  t.end_date,
  t.organizer_id,
  t.created_at,
  d.id as destination_id,
  d.city,
  d.country,
  d.image_url,
  (select count(*) from public.trip_members m where m.trip_id = t.id) as member_count,
  case
    when current_date > t.end_date then 'completed'
    when current_date >= t.start_date then 'ongoing'
    when (select count(*) from public.trip_members m where m.trip_id = t.id) > 1 then 'planning'
    when exists (select 1 from public.invitations i where i.trip_id = t.id) then 'inviting'
    else 'draft'
  end as status
from public.trips t
join public.destinations d on d.id = t.destination_id;

-- ---------------------------------------------------------------------------
-- Row level security (NFR-03)
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.destinations enable row level security;
alter table public.trips enable row level security;
alter table public.trip_members enable row level security;
alter table public.invitations enable row level security;
alter table public.itinerary_items enable row level security;
alter table public.expenses enable row level security;
alter table public.change_log enable row level security;

-- profiles: see yourself and people you share a trip with; edit only yourself.
create policy "Read own and fellow members' profiles" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or public.shares_trip_with(id));

create policy "Update own profile" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- destinations: read-only list for every logged-in user.
create policy "Logged-in users read destinations" on public.destinations
  for select to authenticated
  using (true);

-- trips: created only through create_trip(); members read; the organizer edits.
create policy "Members read their trips" on public.trips
  for select to authenticated
  using (public.is_trip_member(id));

create policy "Organizer updates the trip" on public.trips
  for update to authenticated
  using (public.is_trip_organizer(id))
  with check (public.is_trip_organizer(id));

-- trip_members: rows are added by create_trip() and accept_invitation(); members see each other.
create policy "Members see who is on the trip" on public.trip_members
  for select to authenticated
  using (public.is_trip_member(trip_id));

-- invitations: the organizer invites; members and the invited person can see the invitation.
create policy "Members and invitee read invitations" on public.invitations
  for select to authenticated
  using (
    public.is_trip_member(trip_id)
    or email = lower((select auth.jwt()) ->> 'email')
  );

create policy "Organizer sends invitations" on public.invitations
  for insert to authenticated
  with check (public.is_trip_organizer(trip_id) and invited_by = (select auth.uid()));

create policy "Organizer withdraws invitations" on public.invitations
  for delete to authenticated
  using (public.is_trip_organizer(trip_id));

-- itinerary_items: any member can add, edit, delete and view (US-09 to US-12).
create policy "Members read items" on public.itinerary_items
  for select to authenticated
  using (public.is_trip_member(trip_id));

create policy "Members add items" on public.itinerary_items
  for insert to authenticated
  with check (public.is_trip_member(trip_id) and created_by = (select auth.uid()));

create policy "Members edit items" on public.itinerary_items
  for update to authenticated
  using (public.is_trip_member(trip_id))
  with check (public.is_trip_member(trip_id));

create policy "Members delete items" on public.itinerary_items
  for delete to authenticated
  using (public.is_trip_member(trip_id));

-- expenses: members read all; each member records, edits and deletes the expenses they paid.
create policy "Members read expenses" on public.expenses
  for select to authenticated
  using (public.is_trip_member(trip_id));

create policy "Members record what they paid" on public.expenses
  for insert to authenticated
  with check (public.is_trip_member(trip_id) and paid_by = (select auth.uid()));

create policy "Payer edits own expense" on public.expenses
  for update to authenticated
  using (public.is_trip_member(trip_id) and paid_by = (select auth.uid()))
  with check (public.is_trip_member(trip_id) and paid_by = (select auth.uid()));

create policy "Payer deletes own expense" on public.expenses
  for delete to authenticated
  using (public.is_trip_member(trip_id) and paid_by = (select auth.uid()));

-- change_log: members read; members add entries in their own name; no edits or deletes.
create policy "Members read the change log" on public.change_log
  for select to authenticated
  using (public.is_trip_member(trip_id));

create policy "Members write log entries as themselves" on public.change_log
  for insert to authenticated
  with check (public.is_trip_member(trip_id) and user_id = (select auth.uid()));
