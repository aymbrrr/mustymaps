-- ============================================================
-- One row per spot, shaped for the frontend's Spot model.
--
-- PostgREST cannot join views (embedding needs a foreign key), so without this
-- the adapter would issue three requests and merge them by location_id in
-- JavaScript. Composing them here instead makes the adapter a single select
-- and keeps the merge in the place that is good at merging.
--
-- Two deliberate choices:
--
-- `id` is the SLUG, not the uuid. It is readable in logs and navigation params,
-- and it is already the path segment for photos (seed/<id>/<n>.jpg).
--
-- Numerics are cast to float8 so PostgREST emits JSON numbers. numeric comes
-- back as a *string* to preserve arbitrary precision, which is pointless for a
-- latitude and means every consumer has to remember to coerce it. float8 holds
-- 7 decimal places of a coordinate comfortably.
-- ============================================================

create or replace view public.spot_cards
with (security_invoker = on)
as
select
  l.slug                            as id,
  l.name,
  -- These three are nullable on `locations` because 006 could not responsibly
  -- backfill them all. The Spot model wants strings, so empty-string here and
  -- let the UI render an absent chip rather than "null".
  coalesce(l.short_name, l.name)    as short_name,
  coalesce(l.area, '')              as area,
  coalesce(l.hours_label, '')       as hours_label,
  l.spot_type,
  l.lat::float8                     as lat,
  l.lng::float8                     as lng,
  rs.rating::float8                 as rating,
  rs.rating_count,
  rs.sub_scores::float8[]           as sub_scores,
  rs.tags,
  -- 17 slots, NULL where nobody has checked in. Paired with hourly_samples so
  -- the client can distinguish "quiet" from "unknown".
  hb.hourly_busy,
  hb.hourly_samples,
  ls.occupancy,
  ls.check_in_count
from public.locations l
join public.location_rating_summary rs on rs.location_id = l.id
join public.location_hourly_busy    hb on hb.location_id = l.id
join public.location_live_status    ls on ls.location_id = l.id
-- Only food and study spots exist in the frontend's SpotType. The three
-- recreation rows stay in `locations` but are not spots yet.
where l.spot_type is not null;

grant select on public.spot_cards to anon, authenticated;
