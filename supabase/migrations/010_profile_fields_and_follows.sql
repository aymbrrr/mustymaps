-- ============================================================
-- The rest of what a profile needs, so profiles stop coming from fixtures.
--
-- `Me` and `PublicProfile` (domain/models.ts) want majorYear, bio and a
-- follower count. None of them existed, which is why the profile screen still
-- renders seed data.
--
-- The app's public user identifier is `profiles.id`, NOT `profiles.user_id`.
-- user_id is the auth uid and should not be handed to other clients; id is an
-- opaque surrogate, and it is already what `ratings.profile_id` references.
-- ============================================================

alter table public.profiles
  add column if not exists major_year text,
  add column if not exists bio        text;

alter table public.profiles drop constraint if exists profiles_bio_length;
alter table public.profiles add constraint profiles_bio_length
  check (char_length(bio) <= 160);

-- ─── Follows ─────────────────────────────────────────────────────────────────
-- `followers` is a count over this table, never a denormalised integer — a
-- stored counter drifts the first time a delete misses.

create table if not exists public.follows (
  follower_id uuid not null references public.profiles(id) on delete cascade,
  followee_id uuid not null references public.profiles(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (follower_id, followee_id),
  constraint follows_no_self check (follower_id <> followee_id)
);

create index if not exists follows_followee on public.follows (followee_id);

alter table public.follows enable row level security;

create policy follows_read on public.follows for select using (true);

create policy follows_insert on public.follows for insert
  with check (exists (
    select 1 from public.profiles p
    where p.id = follower_id and p.user_id = auth.uid()
  ));

create policy follows_delete on public.follows for delete
  using (exists (
    select 1 from public.profiles p
    where p.id = follower_id and p.user_id = auth.uid()
  ));

grant select, insert, delete on public.follows to authenticated;
grant select on public.follows to anon;

-- ─── Column grants ───────────────────────────────────────────────────────────
-- 005 revoked blanket SELECT and granted a named list. Grants are per-column,
-- so new columns are NOT covered automatically and must be added by hand.

grant select (major_year, bio) on public.profiles to authenticated;
grant update (major_year, bio) on public.profiles to authenticated;

-- ─── Profile stats ───────────────────────────────────────────────────────────
-- Everything the profile header needs in one row. goToSpots and recentRatings
-- are per-row lists, so the adapter fetches those separately rather than
-- bloating this into array-of-composite territory.

create or replace view public.profile_cards
with (security_invoker = on)
as
select
  p.id                                   as profile_id,
  p.display_name,
  p.username,
  p.major_year,
  p.bio,
  coalesce(r.rating_count, 0)            as rating_count,
  coalesce(r.avg_given, 0)               as avg_given,
  coalesce(r.distribution, array[0,0,0,0,0]) as rating_distribution,
  coalesce(r.food_pct, 0)                as food_pct,
  coalesce(f.followers, 0)               as followers
from public.profiles p
left join lateral (
  select
    count(*)::int                             as rating_count,
    round(avg(rt.stars)::numeric, 1)::float8  as avg_given,
    -- 5 stars down to 1, matching PublicProfile.ratingDistribution.
    array[
      count(*) filter (where rt.stars = 5),
      count(*) filter (where rt.stars = 4),
      count(*) filter (where rt.stars = 3),
      count(*) filter (where rt.stars = 2),
      count(*) filter (where rt.stars = 1)
    ]::int[]                                  as distribution,
    round(
      100.0 * count(*) filter (where l.spot_type = 'food') / nullif(count(*), 0)
    )::int                                    as food_pct
  from public.ratings rt
  join public.locations l on l.id = rt.location_id
  where rt.profile_id = p.id and rt.is_flagged = false
) r on true
left join lateral (
  select count(*)::int as followers
  from public.follows
  where followee_id = p.id
) f on true;

grant select on public.profile_cards to anon, authenticated;
