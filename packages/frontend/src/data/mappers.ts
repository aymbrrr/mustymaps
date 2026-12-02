/**
 * Row -> domain translation for the Supabase adapters.
 *
 * Deliberately free of any `lib/supabase` import so these stay unit-testable
 * without mocking expo-sqlite. The adapters do the I/O; this file does the
 * shape-shifting.
 */
import { CHART_HOURS } from '../domain/busyness';
import { Me, MyRating, PublicProfile, Review, Spot, SpotType } from '../domain/models';
import { ratedAtLabel, relativeLabel } from '../domain/when';

/**
 * Campus centre, matching ClosetU's calculated CAL_POLY_CENTER rather than the
 * design handoff's rougher "≈ 35.3016, -120.6602" — the handoff value sits in
 * the academic core and overstates the walk to Poly Canyon Village.
 */
export const CAMPUS_CENTER = { lat: 35.305, lng: -120.6625 };

/** Brisk student pace. Only used to turn a distance into the "{n} min" chip. */
const WALK_METRES_PER_MINUTE = 80;

const EARTH_RADIUS_METRES = 6_371_000;

/** One row of the `spot_cards` view. */
export interface SpotCardRow {
  id: string;
  name: string;
  short_name: string;
  area: string;
  hours_label: string;
  spot_type: SpotType;
  lat: number;
  lng: number;
  rating: number | null;
  rating_count: number | null;
  sub_scores: number[] | null;
  tags: string[] | null;
  /** 17 slots, 7a-11p. NULL where nobody has checked in that hour. */
  hourly_busy: (number | null)[] | null;
  hourly_samples: number[] | null;
  occupancy: number | null;
  check_in_count: number | null;
}

export function metresBetween(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_METRES * Math.asin(Math.sqrt(h));
}

/**
 * Distance from campus centre, not from the user — a repository has no access
 * to device location. Every user therefore sees the same figure. Making this
 * position-aware means recomputing in the store once geolocation resolves.
 */
export function walkTimeLabel(spot: { lat: number; lng: number }): string {
  const minutes = Math.round(metresBetween(CAMPUS_CENTER, spot) / WALK_METRES_PER_MINUTE);
  return `${Math.max(1, minutes)} min`;
}

/** The UI indexes subScores 0-3 against SUB_SCORE_LABELS, so pad short input. */
function toQuad(values: number[]): [number, number, number, number] {
  return [values[0] ?? 0, values[1] ?? 0, values[2] ?? 0, values[3] ?? 0];
}

/**
 * Pad or trim to the 17 slots the chart renders, and flatten the view's NULLs
 * to 0. A zero here is only safe to render because `hourlySamples` carries
 * whether the hour had any check-ins at all — see Spot.hourlySamples.
 */
function toCurve(values: (number | null)[]): number[] {
  return Array.from({ length: CHART_HOURS }, (_, i) => values[i] ?? 0);
}

export function toSpot(row: SpotCardRow): Spot {
  return {
    id: row.id,
    name: row.name,
    shortName: row.short_name,
    type: row.spot_type,
    area: row.area,
    lat: row.lat,
    lng: row.lng,
    rating: row.rating ?? 0,
    ratingCount: row.rating_count ?? 0,
    hoursLabel: row.hours_label,
    walkTime: walkTimeLabel(row),
    tags: row.tags ?? [],
    subScores: toQuad(row.sub_scores ?? []),
    hourlyBusy: toCurve(row.hourly_busy ?? []),
    hourlySamples: toCurve(row.hourly_samples ?? []),
    photos: [],
  };
}

// ─── Reviews ─────────────────────────────────────────────────────────────────

/** A `ratings` row with its spot and author embedded. */
export interface RatingRow {
  id: string;
  stars: number;
  body: string | null;
  created_at: string;
  updated_at: string;
  locations: { slug: string; name: string } | null;
  profiles: { id: string; display_name: string; username: string } | null;
}

export function toReview(row: RatingRow, now?: Date): Review {
  return {
    id: row.id,
    spotId: row.locations?.slug ?? '',
    // profiles.id, not user_id — the auth uid is never handed to other clients.
    authorId: row.profiles?.id ?? '',
    authorName: row.profiles?.display_name ?? 'someone',
    authorHandle: row.profiles?.username ?? '',
    stars: row.stars,
    createdAtLabel: relativeLabel(row.created_at, now),
    text: row.body ?? '',
  };
}

export function toMyRating(row: RatingRow, now?: Date): MyRating {
  return {
    spotId: row.locations?.slug ?? '',
    stars: row.stars,
    // updated_at, because re-rating replaces the row rather than adding one.
    ratedAtLabel: ratedAtLabel(row.updated_at, now),
    note: row.body ?? '',
  };
}

// ─── Profiles ────────────────────────────────────────────────────────────────

/** One row of the `profile_cards` view. */
export interface ProfileCardRow {
  profile_id: string;
  display_name: string;
  username: string;
  major_year: string | null;
  bio: string | null;
  rating_count: number;
  avg_given: number;
  rating_distribution: number[];
  food_pct: number;
  followers: number;
}

function toDistribution(values: number[]): [number, number, number, number, number] {
  return [values[0] ?? 0, values[1] ?? 0, values[2] ?? 0, values[3] ?? 0, values[4] ?? 0];
}

/** `email` comes from the auth session; 005 made it unreadable off profiles. */
export function toMe(row: ProfileCardRow, email: string): Me {
  return {
    id: row.profile_id,
    name: row.display_name,
    handle: row.username,
    majorYear: row.major_year ?? '',
    bio: row.bio ?? '',
    email,
    followers: row.followers,
    // The design shows a TOP RATER badge but never says who earns it. Left off
    // rather than inventing a threshold — it needs a product decision.
    isTopRater: false,
  };
}

export function toPublicProfile(
  row: ProfileCardRow,
  goToSpots: PublicProfile['goToSpots'],
  recentRatings: PublicProfile['recentRatings']
): PublicProfile {
  return {
    id: row.profile_id,
    name: row.display_name,
    handle: row.username,
    majorYear: row.major_year ?? '',
    ratingCount: row.rating_count,
    avgGiven: row.avg_given,
    followers: row.followers,
    ratingDistribution: toDistribution(row.rating_distribution),
    foodPct: row.food_pct,
    // "Personality labels" in the design, with no stated derivation. Empty
    // until that is defined; the UI renders no chips rather than fake ones.
    labels: [],
    goToSpots,
    recentRatings,
  };
}
