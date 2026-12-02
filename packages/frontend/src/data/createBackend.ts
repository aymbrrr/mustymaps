/**
 * Composes the Backend the app runs against.
 *
 * Everything but settings is live against Supabase. Settings have no table at
 * all — they are device preferences and may never need one — so they stay on
 * the in-memory scaffold and reset on each launch. Ports make the mix safe.
 */
import { Backend } from '../domain/ports';
import { createInMemoryBackend } from './InMemoryBackend';
import { SupabaseAuthGateway } from './SupabaseAuthGateway';
import { SupabaseLeaderboardRepository } from './SupabaseLeaderboardRepository';
import { SupabaseProfileRepository } from './SupabaseProfileRepository';
import { SupabaseReviewRepository } from './SupabaseReviewRepository';
import { SupabaseSpotRepository } from './SupabaseSpotRepository';

export function createBackend(): Backend {
  return {
    ...createInMemoryBackend(),
    auth: new SupabaseAuthGateway(),
    spots: new SupabaseSpotRepository(),
    reviews: new SupabaseReviewRepository(),
    profiles: new SupabaseProfileRepository(),
    leaderboard: new SupabaseLeaderboardRepository(),
  };
}
