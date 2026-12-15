-- US-04: let the city search find any city in the world, not only the 26 starter cities.
--
-- The cities come from GeoNames (https://www.geonames.org, CC BY 4.0): every place with at least
-- 15,000 people, about 34,000 cities. This migration only prepares the table; the import script
-- loads the cities. GeoNames' own id identifies each city, because one country can have several
-- cities with the same name (Springfield in the United States, for example).

create extension if not exists pg_trgm with schema extensions;

alter table public.destinations
  add column geonames_id bigint unique,
  -- The name without accents, so "Sao Paulo" finds São Paulo.
  add column ascii_name text,
  -- The state or province, to tell apart cities with the same name.
  add column region text,
  -- Bigger cities come first among cities with the same name.
  add column population bigint check (population >= 0);

alter table public.destinations drop constraint destinations_city_country_key;

-- The search matches any part of the name, which a plain index cannot help with.
drop index public.destinations_city_idx;
create index destinations_city_trgm_idx on public.destinations
  using gin (city extensions.gin_trgm_ops);
create index destinations_ascii_name_trgm_idx on public.destinations
  using gin (ascii_name extensions.gin_trgm_ops);

-- Link the starter cities to GeoNames, so the import updates them instead of adding them twice.
-- Their names and countries stay as they are: trips already point at them.
update public.destinations d
set geonames_id = v.geonames_id, ascii_name = d.city, region = v.region, population = v.population
from (values
  ('Erbil', 'Iraq', 95446, 'Erbil', 1612700),
  ('Sulaymaniyah', 'Iraq', 98463, 'Sulaymaniyah', 878146),
  ('Duhok', 'Iraq', 96994, 'Duhok', 340900),
  ('Baghdad', 'Iraq', 98182, 'Baghdad', 7216000),
  ('Istanbul', 'Türkiye', 745044, 'Istanbul', 15701602),
  ('Antalya', 'Türkiye', 323777, 'Antalya', 1335002),
  ('Dubai', 'United Arab Emirates', 292223, 'Dubai', 3790000),
  ('Doha', 'Qatar', 290030, 'Baladiyat ad Dawhah', 344939),
  ('Amman', 'Jordan', 250441, 'Amman', 1275857),
  ('Beirut', 'Lebanon', 276781, 'Beirut', 1916100),
  ('Cairo', 'Egypt', 360630, 'Cairo', 9606916),
  ('Tbilisi', 'Georgia', 611717, 'Tbilisi', 1331485),
  ('Baku', 'Azerbaijan', 587084, 'Baki', 2351300),
  ('London', 'United Kingdom', 2643743, 'England', 8961989),
  ('Paris', 'France', 2988507, 'Île-de-France', 2138551),
  ('Rome', 'Italy', 3169070, 'Lazio', 2318895),
  ('Barcelona', 'Spain', 3128760, 'Catalonia', 1686208),
  ('Berlin', 'Germany', 2950159, 'State of Berlin', 3426354),
  ('Amsterdam', 'Netherlands', 2759794, 'North Holland', 741636),
  ('Vienna', 'Austria', 2761369, 'Vienna', 1691468),
  ('Prague', 'Czechia', 3067696, 'Prague', 1165581),
  ('Athens', 'Greece', 264371, 'Attica', 664046),
  ('Kuala Lumpur', 'Malaysia', 1735161, 'Kuala Lumpur', 1453975),
  ('Bangkok', 'Thailand', 1609350, 'Bangkok', 5104476),
  ('Tokyo', 'Japan', 1850147, 'Tokyo', 9733276),
  ('New York', 'United States', 5128581, 'New York', 8804190)
) as v (city, country, geonames_id, region, population)
where d.city = v.city and d.country = v.country;

-- US-04: up to p_limit cities whose name contains p_query, with or without accents. Names that
-- start with it come first, then bigger cities, so "par" suggests Paris before Paraparaumu.
-- Runs with the caller's access rules; visitors may call it, like they may read the table.
create function public.search_cities(p_query text, p_limit integer default 6)
returns setof public.destinations
language sql
stable
security invoker
set search_path = ''
as $$
  with q as (
    -- % and _ are wildcards in a LIKE pattern, so match them literally.
    select replace(replace(replace(btrim(p_query), '\', '\\'), '%', '\%'), '_', '\_') as text
  )
  select d.*
  from public.destinations d, q
  where q.text <> ''
    and (d.city ilike '%' || q.text || '%' or d.ascii_name ilike '%' || q.text || '%')
  order by
    (d.city ilike q.text || '%' or d.ascii_name ilike q.text || '%') desc,
    d.population desc nulls last,
    d.city
  limit least(greatest(p_limit, 0), 20);
$$;

revoke execute on function public.search_cities(text, integer) from public;
grant execute on function public.search_cities(text, integer) to anon, authenticated;
