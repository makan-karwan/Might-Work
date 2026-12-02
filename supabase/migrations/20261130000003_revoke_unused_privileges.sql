-- The hosted project's default privileges give the API roles TRUNCATE, REFERENCES, TRIGGER and
-- MAINTAIN on every new table. Row level security does not apply to TRUNCATE, so a role holding it
-- could empty a whole table. The app never needs these, so remove them, now and for future tables.

revoke truncate, references, trigger, maintain on all tables in schema public from anon, authenticated;

alter default privileges for role postgres in schema public
  revoke truncate, references, trigger, maintain on tables from anon, authenticated;
