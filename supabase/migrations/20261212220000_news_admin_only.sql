-- News: only the admin account may add or delete articles.
-- Before this, any signed-in account could insert or delete rows in public.news,
-- and the app showed article text as page code, so one account could have run
-- code in every user's app. Reading News stays open to everyone.
-- The admin is identified by user id (sdale255@gmail.com), which can't change.

drop policy if exists "Auth users can insert news" on public.news;
drop policy if exists "Auth users can delete news" on public.news;

create policy "Admin can insert news" on public.news
  for insert to authenticated
  with check ((select auth.uid()) = 'ce42b715-dd00-45f8-a16c-040ec47b4b5e'::uuid);

create policy "Admin can delete news" on public.news
  for delete to authenticated
  using ((select auth.uid()) = 'ce42b715-dd00-45f8-a16c-040ec47b4b5e'::uuid);
