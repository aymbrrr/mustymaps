-- ============================================================
-- Split reporting into the two things the product actually does.
--
-- 001 had one `reports` table doing both jobs. They have opposite lifetimes:
--
--   ratings   — one per user per spot, REPLACED when you re-rate it
--               (design handoff §8: "replaces existing rating for that spot")
--   check_ins — append-only, never updated, decays out of the live window
--               and accumulates into the historical hourly curve
--
-- A single table cannot be both upsert-per-spot and keep-every-row. So
-- `reports` becomes `check_ins` (it was already append-only), and the existing
-- `ratings` table is extended to carry the full review payload.
--
-- `ratings` was built in the Supabase dashboard and exists in no migration
-- file; this migration adopts it into version control. See section 5.
--
-- Busyness widens 1-3 -> 1-5 to match the five levels the UI ships
-- (dead/chill/lively/busy/packed). PLANNING.md resolved "3 levels", but the
-- design handoff is newer and is what the frontend was built against.
--
-- The CLI runs each migration in a transaction, so a failure anywhere rolls
-- the whole file back. Do not add explicit BEGIN/COMMIT.
-- ============================================================

-- ─── 1. Drop the view first ──────────────────────────────────────────────────
-- Views bind to the table's OID, so the rename below would not break this one.
-- It is dropped because `create or replace view` cannot change column types or
-- order, and the new definition adds a 0-100 occupancy column.

drop view if exists public.location_live_status;

-- ─── 2. Rename ───────────────────────────────────────────────────────────────

alter table public.reports rename to check_ins;

-- ALTER TRIGGER has no IF EXISTS, so guard it rather than aborting the whole
-- migration if 001's trigger was ever renamed by hand.
do $$
begin
  if exists (
    select 1 from pg_trigger
    where tgrelid = 'public.check_ins'::regclass and tgname = 'reports_cooldown'
  ) then
    alter trigger reports_cooldown on public.check_ins rename to check_ins_cooldown;
  end if;
end;
$$;

alter index if exists public.reports_location_recent rename to check_ins_location_recent;
alter index if exists public.reports_user_location   rename to check_ins_user_location;

-- Policy names do not follow a table rename either. Left as "reports_*" they
-- would make a later `drop policy if exists check_ins_read` silently no-op.
-- ALTER POLICY has no IF EXISTS, so guard each one.
do $$
begin
  if exists (select 1 from pg_policies
             where schemaname = 'public' and tablename = 'check_ins'
               and policyname = 'reports_read') then
    alter policy reports_read on public.check_ins rename to check_ins_read;
  end if;

  if exists (select 1 from pg_policies
             where schemaname = 'public' and tablename = 'check_ins'
               and policyname = 'reports_insert') then
    alter policy reports_insert on public.check_ins rename to check_ins_insert;
  end if;
end;
$$;

-- ─── 3. Widen busyness to the five levels the UI renders ─────────────────────
-- The old constraint keeps its generated name through a table rename, but
-- that name is not guaranteed, so find it rather than guessing.

do $$
declare
  constraint_name text;
begin
  select conname into constraint_name
  from pg_constraint
  where conrelid = 'public.check_ins'::regclass
    and contype = 'c'
    and pg_get_constraintdef(oid) ilike '%busyness%';

  if constraint_name is not null then
    execute format('alter table public.check_ins drop constraint %I', constraint_name);
  end if;
end;
$$;

alter table public.check_ins
  add constraint check_ins_busyness_range check (busyness between 1 and 5);

-- ─── 4. Repoint the cooldown trigger ─────────────────────────────────────────
-- THE DANGEROUS STEP. This function is plpgsql, so `from reports` is resolved
-- by NAME at runtime, not bound at creation like the view. After the rename it
-- would raise 'relation "reports" does not exist' on the next insert — and
-- nothing inserts today, so it would stay silent until the rate flow ships.

create or replace function public.enforce_report_cooldown()
returns trigger
language plpgsql
as $$
declare
  last_at timestamptz;
begin
  select max(created_at) into last_at
  from public.check_ins
  where location_id = new.location_id
    and user_id = new.user_id;

  -- Schema-qualified: this function has no `set search_path`, so an unqualified
  -- call would resolve against whatever search_path the inserting role has.
  if last_at is not null and last_at > now() - public.report_cooldown() then
    raise exception 'You already checked in here recently. Try again shortly.'
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

-- ─── 5. Ratings ──────────────────────────────────────────────────────────────
-- `ratings` already exists in the project. It was built in the Supabase
-- dashboard rather than as a migration, so it appears in no .sql file here —
-- this migration adopts it into version control rather than replacing it.
--
-- What was already there, and is kept as-is:
--   profile_id uuid not null references profiles(id) on delete cascade
--   unique (profile_id, location_id)   -- one rating per user per spot
--   score smallint check (score between 1 and 5)
--   RLS enabled, with ownership policies that resolve through profiles
--
-- That `unique` is the rule from design §8 ("replaces existing rating for that
-- spot"), so the existing shape is right. It is only missing the review payload
-- the design asks for: sub-scores, tags and free text.
--
-- Note it keys on profiles.id, NOT profiles.user_id — so RLS and every join go
-- through profiles rather than comparing auth.uid() directly. The existing
-- policies already do this correctly and are left untouched.

-- `score` -> `stars` so one word is used end to end: the design handoff, the
-- domain model (Review.stars, RatingDraft.stars) and the column now agree.
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'ratings' and column_name = 'score'
  ) then
    alter table public.ratings rename column score to stars;
  end if;
end;
$$;

alter table public.ratings
  -- Exactly four, ordered to match SUB_SCORE_LABELS for the spot's type.
  add column if not exists sub_scores smallint[],
  add column if not exists tags       text[] not null default '{}',
  add column if not exists body       text,
  add column if not exists is_flagged boolean not null default false,
  add column if not exists updated_at timestamptz not null default now();

alter table public.ratings drop constraint if exists ratings_sub_scores_shape;
alter table public.ratings add constraint ratings_sub_scores_shape check (
  sub_scores is null or (
    -- coalesce, because array_length('{}', 1) is NULL and a NULL CHECK passes —
    -- '{}' would otherwise slip through.
    coalesce(array_length(sub_scores, 1), 0) = 4
    -- A NULL element makes the BETWEEN chain evaluate to NULL, and a NULL CHECK
    -- passes. Reject nulls explicitly.
    and array_position(sub_scores, null) is null
    and sub_scores[1] between 1 and 5
    and sub_scores[2] between 1 and 5
    and sub_scores[3] between 1 and 5
    and sub_scores[4] between 1 and 5
  )
);

alter table public.ratings drop constraint if exists ratings_body_length;
alter table public.ratings add constraint ratings_body_length
  check (char_length(body) <= 280);

create index if not exists ratings_location on public.ratings (location_id, created_at desc);
create index if not exists ratings_profile  on public.ratings (profile_id, created_at desc);

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists ratings_touch_updated_at on public.ratings;
create trigger ratings_touch_updated_at
  before update on public.ratings
  for each row execute function public.touch_updated_at();

-- ─── 6. Views ────────────────────────────────────────────────────────────────

-- Live status. check_in_count = 0 means "no data", which the client must render
-- as unknown rather than as "dead" — zero check-ins is not the same as empty.
create view public.location_live_status
with (security_invoker = on)
as
select
  l.id                                              as location_id,
  l.slug,
  l.name,
  l.short_name,
  l.spot_type,
  l.area,
  l.hours_label,
  l.category,
  l.lat,
  l.lng,
  l.hours,
  round(agg.busyness_avg, 2)                        as busyness,
  -- 1-5 -> 0-100, landing exactly on busyLevelFor()'s boundaries in
  -- domain/busyness.ts: 1->0 dead, 2->25 chill, 3->50 lively, 4->75 busy,
  -- 5->100 packed.
  round((agg.busyness_avg - 1) / 4.0 * 100)::smallint as occupancy,
  agg.wait_minutes,
  seats.open_seats,
  coalesce(agg.free_food, false)                    as free_food,
  coalesce(agg.check_in_count, 0)                   as check_in_count,
  agg.last_check_in_at
from public.locations l
left join lateral (
  select
    avg(busyness)                      as busyness_avg,
    round(avg(wait_minutes))::smallint as wait_minutes,
    bool_or(free_food)                 as free_food,
    count(*)                           as check_in_count,
    max(created_at)                    as last_check_in_at
  from public.check_ins c
  where c.location_id = l.id
    and c.is_flagged = false
    and c.created_at > now() - public.status_window()
) agg on true
left join lateral (
  select c.open_seats
  from public.check_ins c
  where c.location_id = l.id
    and c.is_flagged = false
    and c.open_seats is not null
    and c.created_at > now() - public.status_window()
  order by c.created_at desc
  limit 1
) seats on true;

-- Rating aggregates. Every location appears, with zeros when unrated.
create view public.location_rating_summary
with (security_invoker = on)
as
select
  l.id                                      as location_id,
  coalesce(r.rating, 0)                     as rating,
  coalesce(r.rating_count, 0)               as rating_count,
  coalesce(r.sub_scores, array[0,0,0,0]::numeric[]) as sub_scores,
  coalesce(t.tags, '{}'::text[])            as tags
from public.locations l
left join lateral (
  select
    round(avg(stars)::numeric, 1) as rating,
    count(*)::int                 as rating_count,
    array[
      coalesce(round(avg(sub_scores[1])::numeric, 1), 0),
      coalesce(round(avg(sub_scores[2])::numeric, 1), 0),
      coalesce(round(avg(sub_scores[3])::numeric, 1), 0),
      coalesce(round(avg(sub_scores[4])::numeric, 1), 0)
    ]                             as sub_scores
  from public.ratings
  where location_id = l.id and is_flagged = false
) r on true
left join lateral (
  -- The four most-used tags, most popular first.
  select array_agg(tag order by uses desc) as tags
  from (
    select unnest(tags) as tag, count(*) as uses
    from public.ratings
    where location_id = l.id and is_flagged = false
    group by 1
    order by uses desc
    limit 4
  ) ranked
) t on true;

-- One 17-slot baseline curve per location, hours 7a-11p.
--
-- Weekday-agnostic ON PURPOSE. domain/rating.ts already scales this by weekday
-- via curveForDay() and DAY_FACTORS; storing a curve per weekday here would
-- double-count that adjustment.
--
-- America/Los_Angeles, never 'PST' — a fixed offset silently shifts the whole
-- curve by an hour for most of the school year.
create view public.location_hourly_busy
with (security_invoker = on)
as
select
  l.id as location_id,
  -- NULL for an hour nobody has checked into. Deliberately NOT coalesced to 0:
  -- busyLevelFor() maps occupancy 0 to "dead", so zero-filling would state that
  -- every spot is empty at every hour when the truth is that we have no data.
  -- The client renders NULL as an unknown bar.
  array_agg(b.occupancy order by h.hour)                 as hourly_busy,
  -- Per-hour sample counts, so the client can tell thin data from no data.
  array_agg(coalesce(b.samples, 0) order by h.hour)      as hourly_samples
from public.locations l
cross join generate_series(7, 23) as h(hour)
left join lateral (
  select
    round((avg(c.busyness) - 1) / 4.0 * 100)::int as occupancy,
    count(*)::int                                 as samples
  from public.check_ins c
  where c.location_id = l.id
    and c.is_flagged = false
    and extract(hour from (c.created_at at time zone 'America/Los_Angeles')) = h.hour
) b on true
group by l.id;

-- ─── 7. Privileges ───────────────────────────────────────────────────────────
-- RLS on `ratings` is left exactly as it was. The four existing policies
-- ("Anyone can view ratings", plus insert/update/delete gated on
-- `profiles.id = ratings.profile_id and profiles.user_id = auth.uid()`) are
-- correct, and adding more permissive policies would only widen access — in
-- Postgres multiple permissive policies are OR'd together, not AND'd.

-- The table was created through the dashboard, which grants every privilege to
-- both roles. RLS blocks anon writes already (auth.uid() is null, so no policy
-- matches), but an unauthenticated role holding DELETE and TRUNCATE is one
-- policy mistake away from being real. Take them back.
revoke insert, update, delete, truncate on public.ratings from anon;
revoke truncate on public.ratings from authenticated;

-- Review author names come from joining ratings.profile_id -> profiles.id.
-- Using a column in a join requires SELECT on it, and 005 deliberately granted
-- only (user_id, display_name, username) — so without this the join fails with
-- "permission denied for table profiles". `id` is an internal surrogate key and
-- carries nothing sensitive.
grant select (id) on public.profiles to authenticated;

grant select on public.location_live_status     to anon, authenticated;
grant select on public.location_rating_summary  to anon, authenticated;
grant select on public.location_hourly_busy     to anon, authenticated;
