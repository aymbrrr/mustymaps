/**
 * Composes the Backend the app runs against.
 *
 * Auth, spots, reviews and profiles are live against Supabase. Leaderboard and
 * settings are still the in-memory scaffold — the leaderboard needs a view that
 * does not exist, and settings have no table at all (they are device
 * preferences and may never need one). Ports make this mix-and-match safe.
 */
import { Backend } from '../domain/ports';
import { createInMemoryBackend } from './InMemoryBackend';
import { SupabaseAuthGateway } from './SupabaseAuthGateway';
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
  };
}
