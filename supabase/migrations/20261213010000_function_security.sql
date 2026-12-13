-- Security advisor clean-up for the two database functions.
-- handle_new_user() only needs to run as the trigger that creates a profile for
-- each new sign-up; nobody should be able to call it through the API.
-- Both functions get a fixed search path so they can't be pointed at other
-- objects with the same names. Their bodies already name public.profiles in
-- full, and now()/to_char() always resolve from pg_catalog.

revoke execute on function public.handle_new_user() from public, anon, authenticated;

alter function public.handle_new_user() set search_path = '';
alter function public.set_updated_at() set search_path = '';
