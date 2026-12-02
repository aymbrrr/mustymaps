-- ============================================================
-- Fix: profiles was readable only by its owner.
--
-- 001 created the policy without a `for` clause:
--
--   create policy profiles_owner on profiles
--     using (...) with check (...);
--
-- which Postgres defaults to FOR ALL — including SELECT. Every feature that
-- shows another user (review author names, public profiles, the leaderboard)
-- would have returned zero rows rather than an error, so the bug is invisible
-- until you go looking for it.
--
-- The naive fix, `for select using (true)`, exposes profiles.email to every
-- signed-in user. Instead: RLS decides which ROWS are visible, column grants
-- decide which COLUMNS. Reading email now fails loudly with "permission denied"
-- instead of leaking.
--
-- Keeping this on the base table (rather than a security-definer view) also
-- leaves profiles joinable — PostgREST embedding needs a real foreign key,
-- which 007 adds from ratings.user_id.
-- ============================================================

drop policy if exists profiles_owner on public.profiles;

-- Rows: everyone sees every profile row.
create policy profiles_public_read on public.profiles
  for select using (true);

-- Writes stay owner-only. handle_new_user() is security definer and bypasses
-- this, which is why signup still works.
create policy profiles_owner_insert on public.profiles
  for insert with check (auth.uid() = user_id);

create policy profiles_owner_update on public.profiles
  for update using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- No delete policy: profiles are removed by the auth.users cascade, not by
-- clients. Account deletion needs a security-definer RPC (see SupabaseAuthGateway).

-- Columns: revoke the blanket grant, then re-grant only the public-safe subset.
-- `email` and the surrogate `id` are deliberately excluded.
-- NOTE: grants are per-column — 008 must extend this list when it adds
-- major_year and bio, or they will be unreadable.
-- Include PUBLIC: revoking only from anon/authenticated would silently leave
-- email readable if SELECT was ever granted to PUBLIC. Costs nothing to be sure.
revoke select on public.profiles from public, anon, authenticated;

-- Reads were the bug, but writes had the same hole: RLS checks which ROW you
-- may touch, never which COLUMN. Without this, any signed-in user could PATCH
-- their own row's `email` and desync it from auth.users — the exact invariant
-- handle_user_email_change() in 003 exists to maintain.
revoke insert, update, delete on public.profiles from public, anon, authenticated;

-- Only the two fields the edit-profile sheet actually changes. 008 must extend
-- this when it adds major_year and bio.
grant update (display_name, username) on public.profiles to authenticated;

-- authenticated only. Every screen that shows another user sits behind sign-in,
-- so anon has no reason to read profiles at all; it now gets a clean
-- "permission denied" instead of a confusing empty list.
grant select (user_id, display_name, username)
  on public.profiles to authenticated;

-- Note: column grants are per-ROLE, not per-row, so this also stops a user
-- reading their OWN email off this table. That is fine — the signed-in user's
-- email is already on the auth session (supabase.auth.getUser()), which is
-- where the adapter should read it from.
