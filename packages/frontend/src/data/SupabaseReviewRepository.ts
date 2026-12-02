/**
 * Reviews and rating submission.
 *
 * A rating and a check-in are separate writes to separate tables, on purpose:
 * `ratings` holds one upsertable row per user per spot (re-rating replaces it),
 * while `check_ins` is append-only and feeds the live busyness window. See
 * supabase/migrations/007_check_ins_and_ratings.sql.
 */
import { supabase } from '../lib/supabase';
import { QuickRateDraft, RatingDraft, Review } from '../domain/models';
import { ReviewRepository } from '../domain/ports';
import { RatingRow, toReview } from './mappers';

const REVIEW_SELECT =
  'id, stars, body, created_at, updated_at, locations!inner(slug, name), profiles(id, display_name, username)';

function failed(action: string, detail: string): Error {
  return new Error(`couldn't ${action} right now. ${detail}`);
}

/** The cooldown trigger raises this; it is not a failure worth surfacing. */
function isCooldown(message: string): boolean {
  return message.toLowerCase().includes('checked in here recently');
}

/** Spots are addressed by slug everywhere in the app; writes need the uuid. */
async function locationIdFor(slug: string): Promise<string> {
  const { data, error } = await supabase
    .from('locations')
    .select('id')
    .eq('slug', slug)
    .maybeSingle();

  if (error) throw failed('find that spot', error.message);
  if (!data) throw new Error(`no spot called ${slug}.`);
  return data.id;
}

/** The signed-in user's profile row id, which is what ratings reference. */
async function myProfileId(): Promise<string> {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) throw new Error('sign in to post a rating.');

  const { data, error } = await supabase
    .from('profiles')
    .select('id')
    .eq('user_id', auth.user.id)
    .maybeSingle();

  if (error) throw failed('find your profile', error.message);
  if (!data) throw new Error('your profile is still being set up. try again in a moment.');
  return data.id;
}

/**
 * The rate screen collects sub-scores one category at a time, so a partly
 * filled form is normal. The column requires all four or none — send none
 * rather than padding the gaps with zeros, which would drag the average down.
 */
function toSubScores(subScores: Record<number, number>): number[] | null {
  const values = [0, 1, 2, 3].map((index) => subScores[index]);
  return values.every((value) => typeof value === 'number' && value > 0) ? values : null;
}

/** BusyLevel is 0-4; check_ins.busyness is 1-5. */
function toBusyness(busyLevel: number): number {
  return busyLevel + 1;
}

export class SupabaseReviewRepository implements ReviewRepository {
  async listForSpot(spotId: string): Promise<Review[]> {
    const { data, error } = await supabase
      .from('ratings')
      .select(REVIEW_SELECT)
      .eq('locations.slug', spotId)
      .eq('is_flagged', false)
      .order('created_at', { ascending: false });

    if (error) throw failed('load reviews', error.message);
    return (data as unknown as RatingRow[]).map((row) => toReview(row));
  }

  /** The feed's top comment: best-rated review that actually has text. */
  async topForSpot(spotId: string): Promise<Review | null> {
    const { data, error } = await supabase
      .from('ratings')
      .select(REVIEW_SELECT)
      .eq('locations.slug', spotId)
      .eq('is_flagged', false)
      .not('body', 'is', null)
      .neq('body', '')
      .order('stars', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) throw failed('load the top comment', error.message);
    return data ? toReview(data as unknown as RatingRow) : null;
  }

  async submitRating(draft: RatingDraft): Promise<void> {
    const [locationId, profileId] = await Promise.all([
      locationIdFor(draft.spotId),
      myProfileId(),
    ]);

    const { error } = await supabase.from('ratings').upsert(
      {
        location_id: locationId,
        profile_id: profileId,
        stars: draft.stars,
        sub_scores: toSubScores(draft.subScores),
        tags: draft.tags,
        body: draft.text.trim() || null,
      },
      { onConflict: 'profile_id,location_id' }
    );

    if (error) throw failed('post your rating', error.message);

    await this.checkIn(locationId, draft.busyLevel);
  }

  async submitQuickRate(draft: QuickRateDraft): Promise<void> {
    const locationId = await locationIdFor(draft.spotId);

    if (draft.stars !== null) {
      const profileId = await myProfileId();
      // Only the star count is touched. A quick rate must not blank out the
      // sub-scores, tags or text from a full review posted earlier.
      const { error } = await supabase
        .from('ratings')
        .upsert(
          { location_id: locationId, profile_id: profileId, stars: draft.stars },
          { onConflict: 'profile_id,location_id', ignoreDuplicates: false }
        );
      if (error) throw failed('post your rating', error.message);
    }

    await this.checkIn(locationId, draft.busyLevel);
  }

  /**
   * Appends the busyness reading. A cooldown rejection is swallowed: the
   * rating itself already saved, and telling someone their review failed
   * because they checked in ten minutes ago would be a lie.
   */
  private async checkIn(locationId: string, busyLevel: number | null): Promise<void> {
    if (busyLevel === null) return;

    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) return;

    const { error } = await supabase.from('check_ins').insert({
      location_id: locationId,
      user_id: auth.user.id,
      busyness: toBusyness(busyLevel),
    });

    if (error && !isCooldown(error.message)) {
      throw failed('log how busy it is', error.message);
    }
  }
}
