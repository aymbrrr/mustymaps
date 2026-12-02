/**
 * Profiles, read from the `profile_cards` view.
 *
 * The app's public user identifier is `profiles.id`, never `user_id` — the
 * latter is the auth uid and is not handed to other clients. `email` is not
 * readable off the table at all (migration 005 revoked it), so it comes from
 * the auth session instead.
 */
import { supabase } from '../lib/supabase';
import { Me, MeDraft, MyRating, PublicProfile } from '../domain/models';
import { ProfileRepository } from '../domain/ports';
import { ProfileCardRow, RatingRow, toMe, toMyRating, toPublicProfile } from './mappers';
import { relativeLabel } from '../domain/when';

const GO_TO_SPOT_COUNT = 5;
const RECENT_RATING_COUNT = 5;

function failed(action: string, detail: string): Error {
  return new Error(`couldn't ${action} right now. ${detail}`);
}

async function requireSession(): Promise<{ userId: string; email: string }> {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new Error('sign in to see your profile.');
  return { userId: data.user.id, email: data.user.email ?? '' };
}

async function myProfileId(userId: string): Promise<string> {
  const { data, error } = await supabase
    .from('profiles')
    .select('id')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) throw failed('find your profile', error.message);
  if (!data) throw new Error('your profile is still being set up. try again in a moment.');
  return data.id;
}

async function cardFor(profileId: string): Promise<ProfileCardRow | null> {
  const { data, error } = await supabase
    .from('profile_cards')
    .select('*')
    .eq('profile_id', profileId)
    .maybeSingle();

  if (error) throw failed('load that profile', error.message);
  return (data as ProfileCardRow | null) ?? null;
}

export class SupabaseProfileRepository implements ProfileRepository {
  async getMe(): Promise<Me> {
    const { userId, email } = await requireSession();
    const card = await cardFor(await myProfileId(userId));
    if (!card) throw new Error('your profile is still being set up. try again in a moment.');
    return toMe(card, email);
  }

  async updateMe(draft: MeDraft): Promise<Me> {
    const { userId, email } = await requireSession();

    // Only these four columns are grantable to the owner; email stays in sync
    // with auth.users via a trigger and must not be written here.
    const { error } = await supabase
      .from('profiles')
      .update({
        display_name: draft.name,
        username: draft.handle.replace(/^@/, '').toLowerCase(),
        major_year: draft.majorYear,
        bio: draft.bio,
      })
      .eq('user_id', userId);

    if (error) {
      if (error.message.includes('profiles_username_unique')) {
        throw new Error('that handle is taken. try another.');
      }
      throw failed('save your profile', error.message);
    }

    const card = await cardFor(await myProfileId(userId));
    if (!card) throw new Error('your profile is still being set up. try again in a moment.');
    return toMe(card, email);
  }

  async listMyRatings(): Promise<MyRating[]> {
    const { userId } = await requireSession();
    const profileId = await myProfileId(userId);

    const { data, error } = await supabase
      .from('ratings')
      .select('id, stars, body, created_at, updated_at, locations(slug, name), profiles(id, display_name, username)')
      .eq('profile_id', profileId)
      .order('updated_at', { ascending: false });

    if (error) throw failed('load your ratings', error.message);
    return (data as unknown as RatingRow[]).map((row) => toMyRating(row));
  }

  async getPublicProfile(userId: string): Promise<PublicProfile | null> {
    // Despite the port's name this is a profiles.id, which is what review
    // cards and the leaderboard navigate with.
    const card = await cardFor(userId);
    if (!card) return null;

    const [goToSpots, recentRatings] = await Promise.all([
      this.goToSpots(userId),
      this.recentRatings(userId),
    ]);

    return toPublicProfile(card, goToSpots, recentRatings);
  }

  private async goToSpots(profileId: string): Promise<PublicProfile['goToSpots']> {
    const { data, error } = await supabase
      .from('ratings')
      .select('stars, locations!inner(slug, name)')
      .eq('profile_id', profileId)
      .eq('is_flagged', false)
      .order('stars', { ascending: false })
      .order('updated_at', { ascending: false })
      .limit(GO_TO_SPOT_COUNT);

    if (error) throw failed('load their top spots', error.message);
    return (data as unknown as { stars: number; locations: { slug: string; name: string } }[]).map(
      (row) => ({ spotId: row.locations.slug, spotName: row.locations.name, stars: row.stars })
    );
  }

  private async recentRatings(profileId: string): Promise<PublicProfile['recentRatings']> {
    const { data, error } = await supabase
      .from('ratings')
      .select('stars, body, created_at, locations!inner(slug, name)')
      .eq('profile_id', profileId)
      .eq('is_flagged', false)
      .order('created_at', { ascending: false })
      .limit(RECENT_RATING_COUNT);

    if (error) throw failed('load their recent ratings', error.message);
    return (
      data as unknown as {
        stars: number;
        body: string | null;
        created_at: string;
        locations: { slug: string; name: string };
      }[]
    ).map((row) => ({
      spotId: row.locations.slug,
      spotName: row.locations.name,
      createdAtLabel: relativeLabel(row.created_at),
      stars: row.stars,
      text: row.body ?? '',
    }));
  }
}
