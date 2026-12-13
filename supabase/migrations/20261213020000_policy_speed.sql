-- Database speed (Supabase performance advisor).
-- Each "own rows only" rule now works out the signed-in user once per request
-- instead of once per row: (select auth.uid()) in place of auth.uid().
-- Who can see or change what is exactly the same as before.
-- Also adds the missing index for looking up a user's races.

alter policy "Users can view own profile"   on public.profiles using ((select auth.uid()) = id);
alter policy "Users can update own profile" on public.profiles using ((select auth.uid()) = id);
alter policy "Users can insert own profile" on public.profiles with check ((select auth.uid()) = id);

alter policy "Users can view own runs"   on public.runs using ((select auth.uid()) = user_id);
alter policy "Users can update own runs" on public.runs using ((select auth.uid()) = user_id);
alter policy "Users can delete own runs" on public.runs using ((select auth.uid()) = user_id);
alter policy "Users can insert own runs" on public.runs with check ((select auth.uid()) = user_id);

alter policy "Users can view own races"   on public.races using ((select auth.uid()) = user_id);
alter policy "Users can update own races" on public.races using ((select auth.uid()) = user_id);
alter policy "Users can delete own races" on public.races using ((select auth.uid()) = user_id);
alter policy "Users can insert own races" on public.races with check ((select auth.uid()) = user_id);

alter policy "read own customer"     on public.stripe_customers using ((select auth.uid()) = user_id);
alter policy "read own subscription" on public.subscriptions    using ((select auth.uid()) = user_id);

create index if not exists races_user_id_idx on public.races (user_id);
