-- ============================================================
-- Display fields the frontend's Spot model needs.
--
-- Spot (domain/models.ts) wants shortName, area, hoursLabel and a
-- type of 'food' | 'study'. locations has none of those: `category` is a
-- four-value taxonomy and the `hours` jsonb is '[]' on every seeded row.
--
-- All new columns are nullable on purpose. Setting NOT NULL after a
-- hand-written backfill is how a migration fails on the one row you missed.
--
-- NOT DONE HERE — coordinates. 002's header marks 13 of 18 rows "(approx)",
-- and they disagree with the frontend fixtures by 100-300m. The fixtures are
-- NOT the better source: the design handoff states prototype data is
-- "sample content only", and it shows — fixtures place 1901 Marketplace in
-- the University Union when it is in Poly Canyon Village, which 002 has right.
-- Neither source is authoritative, so nothing here touches lat/lng. Fixing
-- them means dropping pins on a real campus map; see the TODO query at the
-- bottom of this file.
-- ============================================================

alter table public.locations
  add column if not exists short_name  text,
  add column if not exists area        text,
  add column if not exists hours_label text,
  add column if not exists spot_type   text;

alter table public.locations
  drop constraint if exists locations_spot_type_check;

alter table public.locations
  add constraint locations_spot_type_check
  check (spot_type is null or spot_type in ('food', 'study'));

-- ─── spot_type ───────────────────────────────────────────────────────────────
-- `category` is kept as-is. spot_type is a parallel column, not a replacement:
-- collapsing a four-value taxonomy into two is irreversible, and the recreation
-- rows may get a home later. They stay NULL and the adapter filters them out.

update public.locations set spot_type = 'food'  where category = 'dining';
update public.locations set spot_type = 'study' where category = 'study';
-- recreation + other intentionally left null

-- ─── Brand voice ─────────────────────────────────────────────────────────────
-- Every string in the UI is lowercase (design handoff, Typography). The seed
-- used Title Case, which would render wrong everywhere. Normalising in the
-- data rather than in the adapter keeps the rule in one place.

update public.locations set name = lower(name) where name <> lower(name);
update public.locations set area = lower(building) where building is not null;

-- ─── short_name ──────────────────────────────────────────────────────────────
-- Map pins and the rate-a-spot picker show this instead of the full name.
-- Hand-written because mechanical truncation reads badly on a 2-inch pin.

update public.locations set short_name = case slug
  when '1901-marketplace' then '1901'
  when 'campus-market'    then 'campus market'
  when 'vista-grande'     then 'vista grande'
  when 'the-avenue'       then 'the avenue'
  when 'mustang-station'  then 'mustang station'
  when 'village-market'   then 'village market'
  when 'julians-library'  then 'julian''s'
  when 'poly-deli'        then 'poly deli'
  when 'kennedy-library'  then 'kennedy lib'
  when 'university-union' then 'uu plaza'
  when 'dexter-lawn'      then 'dexter lawn'
  when 'bonderson'        then 'bonderson'
  when 'orfalea-college'  then 'orfalea'
  when 'baker-science'    then 'baker atrium'
  when 'engineering-iv'   then 'engineering iv'
  when 'rec-center'       then 'rec center'
  when 'sports-complex'   then 'sports complex'
  when 'mott-gym'         then 'mott gym'
  else lower(name)
end;

-- ─── hours_label ─────────────────────────────────────────────────────────────
-- Deliberately left NULL. The UI wants "open till 12a" / "always open", and we
-- do not have real hours for these venues — the `hours` jsonb was never
-- populated. Inventing them would put wrong information in front of students.
-- The adapter renders an empty chip until someone fills these in:
--
--   update locations set hours_label = 'open till 12a' where slug = 'kennedy-library';
--
-- Same applies to the "(approx)" coordinates from 002:
--
--   select slug, name, lat, lng from locations order by slug;
--
-- Drop a pin in Apple/Google Maps, copy the real lat/lng, and update by slug.

create index if not exists locations_spot_type on public.locations (spot_type);
