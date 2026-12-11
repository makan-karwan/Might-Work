-- Issue #62: the city search shows "Istanbul, Türkiye", the country's official English name.
-- The seed now uses the new name too; this renames the rows already on the hosted project.
update public.destinations set country = 'Türkiye' where country = 'Turkey';
