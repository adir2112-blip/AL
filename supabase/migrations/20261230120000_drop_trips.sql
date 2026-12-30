-- Removes the temporary family trip page (20261225120000_trips.sql). IRREVERSIBLE.
-- Run only after Adir approved, and after the files were removed through the Storage API
-- (storage rows must not be deleted with SQL), then the empty bucket trip-docs.
drop function if exists public.get_trip(text);
drop function if exists public.trip_task(text, text, boolean);
drop function if exists public.trip_note(text, text, text);
drop table if exists public.trips;
drop policy if exists "owner uploads trip docs" on storage.objects;
drop policy if exists "owner reads trip docs" on storage.objects;
drop policy if exists "owner updates trip docs" on storage.objects;
drop policy if exists "owner deletes trip docs" on storage.objects;
