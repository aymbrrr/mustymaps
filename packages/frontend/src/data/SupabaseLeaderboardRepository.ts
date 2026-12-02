/**
 * The leaderboard, counted off the ratings table.
 *
 * There is no leaderboard view in Postgres and this adds none: `ratings` holds
 * one row per person per spot, so the board is small enough to tally in the app.
 * Ranking itself is pure and lives in domain/leaderboard.ts.
 */
import { supabase } from '../lib/supabase';
import { Leaderboard, LeaderboardMetric, LeaderboardScope } from '../domain/models';
import { LeaderboardRepository } from '../domain/ports';
import {
  describeLeaderboard,
  RankableRating,
  rankLeaderboard,
  RankingSelf,
} from '../domain/leaderboard';

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

// Embeds rather than ratings.location_id / profile_id: the author's name comes
// back in the same round trip, and spots are keyed by slug everywhere in the
// app, so the slug is what the "different places rated" count has to count.
const RATING_SELECT = 'body, locations!inner(slug), profiles!inner(id, display_name, username)';

interface LeaderboardRatingRow {
  body: string | null;
  locations: { slug: string } | null;
  profiles: { id: string; display_name: string; username: string } | null;
}

function failed(action: string, detail: string): Error {
  return new Error(`couldn't ${action} right now. ${detail}`);
}

/** profiles.id, not user_id — the auth uid is never handed to other clients. */
function toRankable(row: LeaderboardRatingRow): RankableRating {
  return {
    profileId: row.profiles?.id ?? '',
    spotId: row.locations?.slug ?? '',
    hasReview: (row.body ?? '').trim().length > 0,
    name: row.profiles?.display_name ?? 'someone',
    handle: row.profiles?.username ?? '',
  };
}

async function me(): Promise<RankingSelf> {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) throw new Error('sign in to see the leaderboard.');

  const { data, error } = await supabase
    .from('profiles')
    .select('id, display_name, username')
    .eq('user_id', auth.user.id)
    .maybeSingle();

  if (error) throw failed('find your profile', error.message);
  if (!data) throw new Error('your profile is still being set up. try again in a moment.');
  return { profileId: data.id, name: data.display_name, handle: data.username };
}

async function ratingsIn(scope: LeaderboardScope): Promise<RankableRating[]> {
  let query = supabase.from('ratings').select(RATING_SELECT).eq('is_flagged', false);
  if (scope === 'week') {
    query = query.gte('created_at', new Date(Date.now() - WEEK_MS).toISOString());
  }

  const { data, error } = await query;
  if (error) throw failed('load the leaderboard', error.message);
  return (data as unknown as LeaderboardRatingRow[]).map(toRankable).filter((row) => row.profileId);
}

export class SupabaseLeaderboardRepository implements LeaderboardRepository {
  describe(metric: LeaderboardMetric, scope: LeaderboardScope): string {
    return describeLeaderboard(metric, scope);
  }

  async load(metric: LeaderboardMetric, scope: LeaderboardScope): Promise<Leaderboard> {
    const [self, ratings] = await Promise.all([me(), ratingsIn(scope)]);
    return rankLeaderboard(metric, scope, ratings, self);
  }
}
