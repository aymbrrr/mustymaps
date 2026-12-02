-- ============================================================
-- Replace the estimated coordinates from 002 with calculated ones.
--
-- 002 marked 13 of 18 rows "(approx)" and they were visibly off on a
-- campus-scale map. These values come from ClosetU's `constants/campusAreas.ts`
-- (CAMPUS_AREAS), where they were worked out against the real campus and are
-- already in production use in that app.
--
-- Only the eight spots ClosetU actually covers are touched. The rest keep
-- their 002 estimates rather than getting invented ones — see the list at the
-- bottom for what still needs a real pin.
-- ============================================================

-- ─── Direct matches ──────────────────────────────────────────────────────────

update public.locations set lat = 35.3001000, lng = -120.6625000 where slug = 'university-union';
update public.locations set lat = 35.2996076, lng = -120.6598575 where slug = '1901-marketplace';
update public.locations set lat = 35.3018065, lng = -120.6641205 where slug = 'kennedy-library';
update public.locations set lat = 35.2991700, lng = -120.6560090 where slug = 'vista-grande';
update public.locations set lat = 35.3034726, lng = -120.6627580 where slug = 'campus-market';
update public.locations set lat = 35.3084652, lng = -120.6588644 where slug = 'village-market';

-- ─── Same building as a known area ───────────────────────────────────────────
-- These two sit inside a building ClosetU already has a centroid for, so they
-- take the building's point. Two spots in one building share a pin, which is
-- correct: the pin marks the building, and the `area` string disambiguates.

-- Julian's Café is inside Kennedy Library.
update public.locations set lat = 35.3018065, lng = -120.6641205 where slug = 'julians-library';
-- The Avenue is inside the University Union.
update public.locations set lat = 35.3001000, lng = -120.6625000 where slug = 'the-avenue';

-- ─── Still estimated ─────────────────────────────────────────────────────────
-- ClosetU has no entry for these, so they keep 002's "(approx)" guesses and
-- will still sit slightly wrong on the map:
--
--   mustang-station, poly-deli, dexter-lawn, bonderson,
--   orfalea-college, baker-science, engineering-iv
--
-- plus the three recreation rows, which are not spots yet (spot_type is null).
-- To fix one: drop a pin in Apple/Google Maps and
--   update locations set lat = ..., lng = ... where slug = '...';
