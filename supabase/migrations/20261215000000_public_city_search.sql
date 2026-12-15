-- US-04: visitors who are not logged in can search for a city too.

-- The list of cities holds no personal data, so anyone may read it. Changing it stays impossible
-- through the API: nobody has insert, update or delete on this table.
grant select on public.destinations to anon;

drop policy "Logged-in users read destinations" on public.destinations;
create policy "Everyone reads destinations" on public.destinations
  for select to anon, authenticated
  using (true);
