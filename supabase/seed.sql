-- Starter data, loaded into the hosted project by `pnpm db:push`. Safe to run more than once.
-- Destinations that the city search (US-04) can find. The import script adds the rest of the world's
-- cities from GeoNames; these keep the same GeoNames ids, so they are not added twice, and keep the
-- names the app has always shown (GeoNames calls Duhok "Dihok" and New York "New York City").
insert into public.destinations (city, country, geonames_id, ascii_name, region, population) values
  ('Erbil', 'Iraq', 95446, 'Erbil', 'Erbil', 1612700),
  ('Sulaymaniyah', 'Iraq', 98463, 'Sulaymaniyah', 'Sulaymaniyah', 878146),
  ('Duhok', 'Iraq', 96994, 'Duhok', 'Duhok', 340900),
  ('Baghdad', 'Iraq', 98182, 'Baghdad', 'Baghdad', 7216000),
  ('Istanbul', 'Türkiye', 745044, 'Istanbul', 'Istanbul', 15701602),
  ('Antalya', 'Türkiye', 323777, 'Antalya', 'Antalya', 1335002),
  ('Dubai', 'United Arab Emirates', 292223, 'Dubai', 'Dubai', 3790000),
  ('Doha', 'Qatar', 290030, 'Doha', 'Baladiyat ad Dawhah', 344939),
  ('Amman', 'Jordan', 250441, 'Amman', 'Amman', 1275857),
  ('Beirut', 'Lebanon', 276781, 'Beirut', 'Beirut', 1916100),
  ('Cairo', 'Egypt', 360630, 'Cairo', 'Cairo', 9606916),
  ('Tbilisi', 'Georgia', 611717, 'Tbilisi', 'Tbilisi', 1331485),
  ('Baku', 'Azerbaijan', 587084, 'Baku', 'Baki', 2351300),
  ('London', 'United Kingdom', 2643743, 'London', 'England', 8961989),
  ('Paris', 'France', 2988507, 'Paris', 'Île-de-France', 2138551),
  ('Rome', 'Italy', 3169070, 'Rome', 'Lazio', 2318895),
  ('Barcelona', 'Spain', 3128760, 'Barcelona', 'Catalonia', 1686208),
  ('Berlin', 'Germany', 2950159, 'Berlin', 'State of Berlin', 3426354),
  ('Amsterdam', 'Netherlands', 2759794, 'Amsterdam', 'North Holland', 741636),
  ('Vienna', 'Austria', 2761369, 'Vienna', 'Vienna', 1691468),
  ('Prague', 'Czechia', 3067696, 'Prague', 'Prague', 1165581),
  ('Athens', 'Greece', 264371, 'Athens', 'Attica', 664046),
  ('Kuala Lumpur', 'Malaysia', 1735161, 'Kuala Lumpur', 'Kuala Lumpur', 1453975),
  ('Bangkok', 'Thailand', 1609350, 'Bangkok', 'Bangkok', 5104476),
  ('Tokyo', 'Japan', 1850147, 'Tokyo', 'Tokyo', 9733276),
  ('New York', 'United States', 5128581, 'New York', 'New York', 8804190)
on conflict (geonames_id) do update set city = excluded.city, country = excluded.country;
