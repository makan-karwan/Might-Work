-- Issue #65: record and list shared expenses (US-17, US-18, T6).
--
-- Any member can record an expense paid by any member of the trip (not only themselves), and any
-- member can remove one. Expenses are no longer edited in place: the change log records each one
-- being recorded and removed, so an edit would be a change nobody could see.

drop policy "Members record what they paid" on public.expenses;
drop policy "Payer edits own expense" on public.expenses;
drop policy "Payer deletes own expense" on public.expenses;

-- The payer must be a member of the same trip.
create policy "Members record expenses paid by a member" on public.expenses
  for insert to authenticated
  with check (
    public.is_trip_member(trip_id)
    and exists (
      select 1 from public.trip_members m
      where m.trip_id = expenses.trip_id and m.user_id = expenses.paid_by
    )
  );

create policy "Members remove expenses" on public.expenses
  for delete to authenticated
  using (public.is_trip_member(trip_id));

revoke update on public.expenses from authenticated;
