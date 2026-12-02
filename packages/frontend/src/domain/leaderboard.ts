/**
 * Ranks people by what the ratings table can actually prove.
 *
 * All three metrics are counts over the same rows — `ratings` holds one row per
 * person per spot — so none of them need schema that does not already exist. A
 * day streak would need a window function over rating dates, so it is left out
 * rather than estimated.
 */
import { Leaderboard, LeaderboardEntry, LeaderboardMetric, LeaderboardScope } from './models';

export const LEADERBOARD_META: Record<
  LeaderboardMetric,
  { label: string; description: string; unit: string }
> = {
  ratings: { label: 'ratings', description: 'spots you’ve rated', unit: 'ratings' },
  reviews: { label: 'reviews', description: 'ratings with a written review', unit: 'reviews' },
  spots: { label: 'spots', description: 'different places you’ve rated', unit: 'spots' },
};

export function describeLeaderboard(metric: LeaderboardMetric, scope: LeaderboardScope): string {
  const suffix = scope === 'week' ? ' · this week' : ' · all time';
  return LEADERBOARD_META[metric].description + suffix;
}

/** One rating row, flattened to what ranking needs. */
export interface RankableRating {
  profileId: string;
  spotId: string;
  hasReview: boolean;
  name: string;
  handle: string;
}

/** The signed-in user, who is ranked even with nothing to their name yet. */
export interface RankingSelf {
  profileId: string;
  name: string;
  handle: string;
}

interface Tally {
  profileId: string;
  name: string;
  handle: string;
  ratings: number;
  reviews: number;
  spots: Set<string>;
}

function valueOf(tally: Tally, metric: LeaderboardMetric): number {
  if (metric === 'reviews') return tally.reviews;
  if (metric === 'spots') return tally.spots.size;
  return tally.ratings;
}

function emptyTally(self: RankingSelf): Tally {
  return { ...self, ratings: 0, reviews: 0, spots: new Set() };
}

export function rankLeaderboard(
  metric: LeaderboardMetric,
  scope: LeaderboardScope,
  ratings: RankableRating[],
  self: RankingSelf
): Leaderboard {
  const tallies = new Map<string, Tally>();
  for (const rating of ratings) {
    let tally = tallies.get(rating.profileId);
    if (!tally) {
      tally = {
        profileId: rating.profileId,
        name: rating.name,
        handle: rating.handle,
        ratings: 0,
        reviews: 0,
        spots: new Set(),
      };
      tallies.set(rating.profileId, tally);
    }
    tally.ratings += 1;
    if (rating.hasReview) tally.reviews += 1;
    tally.spots.add(rating.spotId);
  }

  if (!tallies.has(self.profileId)) tallies.set(self.profileId, emptyTally(self));

  // On the reviews board everyone who has never written one would otherwise sit
  // at zero, which is noise. The signed-in user stays either way so their own
  // rank card always has a number.
  const scored = [...tallies.values()]
    .map((tally) => ({ tally, value: valueOf(tally, metric) }))
    .filter(({ tally, value }) => value > 0 || tally.profileId === self.profileId);

  // Handle breaks ties so the order is stable between loads.
  scored.sort((a, b) => b.value - a.value || a.tally.handle.localeCompare(b.tally.handle));

  const entries: LeaderboardEntry[] = scored.map(({ tally, value }, index) => {
    const isMe = tally.profileId === self.profileId;
    return {
      userId: tally.profileId,
      name: isMe ? self.name : tally.name,
      handle: isMe ? self.handle : tally.handle,
      value,
      rank: index + 1,
      isMe,
      sub: isMe ? 'that’s you' : 'cal poly',
    };
  });

  const mine = entries.find((entry) => entry.isMe)!;
  const above = entries[mine.rank - 2];
  return {
    metric,
    scope,
    unit: LEADERBOARD_META[metric].unit,
    entries,
    me: {
      rank: mine.rank,
      value: mine.value,
      gapToNext: above
        ? `${above.value - mine.value + 1} more to pass @${above.handle}`
        : 'you’re #1. stay humble.',
    },
  };
}
