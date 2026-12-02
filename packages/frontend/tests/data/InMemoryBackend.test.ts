import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createInMemoryBackend } from '../../src/data/InMemoryBackend';
import { Backend } from '../../src/domain/ports';
import { DEFAULT_SETTINGS, RatingDraft } from '../../src/domain/models';

/** 2pm — index 7 into the 17-slot curve that starts at 7am. */
const NOW_INDEX = 7;

function draftFor(spotId: string, overrides: Partial<RatingDraft> = {}): RatingDraft {
  return { spotId, stars: 4, subScores: {}, busyLevel: null, tags: [], text: '', ...overrides };
}

let backend: Backend;

beforeEach(() => {
  // applyCheckIn reads the wall clock, so pin it to keep occupancy maths exact.
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 0, 15, 14, 0));
  backend = createInMemoryBackend();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('spots', () => {
  it('lists the seeded spots', async () => {
    const spots = await backend.spots.listSpots();
    expect(spots.length).toBeGreaterThan(0);
    expect(spots.map((spot) => spot.id)).toContain('klib');
  });

  it('gets a spot by id', async () => {
    expect(await backend.spots.getSpot('klib')).toMatchObject({ id: 'klib', type: 'study' });
  });

  it('returns null for an unknown id', async () => {
    expect(await backend.spots.getSpot('nope')).toBeNull();
  });

  // Screens hold these objects in state, so a caller must not be able to
  // mutate the store by editing what it was handed.
  it('hands out copies rather than live store objects', async () => {
    const [first] = await backend.spots.listSpots();
    first.name = 'mutated';
    const [again] = await backend.spots.listSpots();
    expect(again.name).not.toBe('mutated');
  });
});

describe('reviews', () => {
  it('lists only the reviews for the given spot', async () => {
    const reviews = await backend.reviews.listForSpot('klib');
    expect(reviews.length).toBeGreaterThan(0);
    expect(reviews.every((review) => review.spotId === 'klib')).toBe(true);
  });

  it('picks the highest-rated review as the top comment', async () => {
    const reviews = await backend.reviews.listForSpot('klib');
    const top = await backend.reviews.topForSpot('klib');
    expect(top!.stars).toBe(Math.max(...reviews.map((review) => review.stars)));
  });

  it('returns null when a spot has no reviews', async () => {
    expect(await backend.reviews.topForSpot('nope')).toBeNull();
  });
});

describe('reviews.submitRating', () => {
  it('records the rating against the spot', async () => {
    await backend.reviews.submitRating(draftFor('klib', { stars: 5, text: 'great' }));
    const ratings = await backend.profiles.listMyRatings();
    expect(ratings[0]).toMatchObject({ spotId: 'klib', stars: 5, note: 'great' });
  });

  // One rating per person per spot — a repeat rating replaces the old one.
  it('replaces an earlier rating of the same spot instead of duplicating it', async () => {
    await backend.reviews.submitRating(draftFor('klib', { stars: 2 }));
    await backend.reviews.submitRating(draftFor('klib', { stars: 5 }));

    const mine = (await backend.profiles.listMyRatings()).filter((r) => r.spotId === 'klib');
    expect(mine).toHaveLength(1);
    expect(mine[0].stars).toBe(5);
  });

  it('leaves only one review by me on the spot', async () => {
    const me = await backend.profiles.getMe();
    await backend.reviews.submitRating(draftFor('klib', { stars: 2 }));
    await backend.reviews.submitRating(draftFor('klib', { stars: 5 }));

    const byMe = (await backend.reviews.listForSpot('klib')).filter((r) => r.authorId === me.id);
    expect(byMe).toHaveLength(1);
  });

  it('keeps ratings of other spots', async () => {
    await backend.reviews.submitRating(draftFor('klib'));
    await backend.reviews.submitRating(draftFor('1901'));
    const ids = (await backend.profiles.listMyRatings()).map((r) => r.spotId);
    expect(ids).toContain('klib');
    expect(ids).toContain('1901');
  });

  describe('note fallback', () => {
    it('prefers the typed text', async () => {
      await backend.reviews.submitRating(draftFor('klib', { text: 'quiet upstairs', tags: ['go early'] }));
      expect((await backend.profiles.listMyRatings())[0].note).toBe('quiet upstairs');
    });

    it('falls back to the chosen tags', async () => {
      await backend.reviews.submitRating(draftFor('klib', { text: '  ', tags: ['go early', 'hidden gem'] }));
      expect((await backend.profiles.listMyRatings())[0].note).toBe('go early · hidden gem');
    });

    it('falls back to the default note when nothing was entered', async () => {
      await backend.reviews.submitRating(draftFor('klib', { text: '', tags: [] }));
      expect((await backend.profiles.listMyRatings())[0].note).toBe('no notes, just vibes.');
    });
  });
});

describe('check-ins', () => {
  async function occupancyAt(spotId: string): Promise<number> {
    const spot = await backend.spots.getSpot(spotId);
    return spot!.hourlyBusy[NOW_INDEX];
  }

  it('blends the reported level into the current hour', async () => {
    const before = await occupancyAt('klib');
    await backend.reviews.submitRating(draftFor('klib', { busyLevel: 1 }));
    // 60% of the existing reading, 40% of the reported 1 * 20 + 10.
    expect(await occupancyAt('klib')).toBe(Math.round(before * 0.6 + 30 * 0.4));
  });

  it('pulls occupancy up when the report is busier than the curve', async () => {
    const before = await occupancyAt('1901');
    await backend.reviews.submitRating(draftFor('1901', { busyLevel: 4 }));
    expect(await occupancyAt('1901')).toBeGreaterThan(before);
  });

  it('leaves the curve alone when no busyness was reported', async () => {
    const before = await occupancyAt('klib');
    await backend.reviews.submitRating(draftFor('klib', { busyLevel: null }));
    expect(await occupancyAt('klib')).toBe(before);
  });

  it('only touches the rated spot', async () => {
    const before = await occupancyAt('1901');
    await backend.reviews.submitRating(draftFor('klib', { busyLevel: 4 }));
    expect(await occupancyAt('1901')).toBe(before);
  });

  it('only touches the current hour', async () => {
    const before = (await backend.spots.getSpot('klib'))!.hourlyBusy;
    await backend.reviews.submitRating(draftFor('klib', { busyLevel: 4 }));
    const after = (await backend.spots.getSpot('klib'))!.hourlyBusy;

    after.forEach((value, index) => {
      if (index !== NOW_INDEX) expect(value).toBe(before[index]);
    });
  });

  it('applies a quick rate without recording a review', async () => {
    const before = await occupancyAt('klib');
    await backend.reviews.submitQuickRate({ spotId: 'klib', stars: 4, busyLevel: 0 });

    expect(await occupancyAt('klib')).toBe(Math.round(before * 0.6 + 10 * 0.4));
    expect(await backend.profiles.listMyRatings()).not.toContainEqual(
      expect.objectContaining({ ratedAtLabel: 'just now' })
    );
  });
});

describe('profiles', () => {
  it('returns the signed-in user', async () => {
    expect(await backend.profiles.getMe()).toMatchObject({ id: 'me' });
  });

  it('merges a partial draft and leaves other fields intact', async () => {
    const before = await backend.profiles.getMe();
    const after = await backend.profiles.updateMe({
      name: 'hailey',
      handle: before.handle,
      majorYear: before.majorYear,
      bio: before.bio,
    });

    expect(after.name).toBe('hailey');
    expect(after.email).toBe(before.email);
    expect(after.followers).toBe(before.followers);
  });

  it('persists the update', async () => {
    const before = await backend.profiles.getMe();
    await backend.profiles.updateMe({ ...before, bio: 'new bio' });
    expect((await backend.profiles.getMe()).bio).toBe('new bio');
  });

  it('returns null for an unknown public profile', async () => {
    expect(await backend.profiles.getPublicProfile('nobody')).toBeNull();
  });

  describe('getPublicProfile', () => {
    it('returns the profile for a known user', async () => {
      const profile = await backend.profiles.getPublicProfile('jordan');
      expect(profile).toMatchObject({ id: 'jordan', handle: 'jkim.eats', ratingCount: 128 });
    });

    // Go-to spots are stored as ids; the adapter resolves them to display names.
    it('resolves go-to spot ids to spot names', async () => {
      const profile = await backend.profiles.getPublicProfile('jordan');
      const klib = profile!.goToSpots.find((spot) => spot.spotId === 'klib');

      expect(klib!.spotName).toBe('kennedy library');
    });

    it('lists only that user’s reviews as recent ratings', async () => {
      const profile = await backend.profiles.getPublicProfile('jordan');
      const authored = (await backend.reviews.listForSpot('klib')).filter((r) => r.authorId === 'jordan');

      expect(profile!.recentRatings.length).toBeGreaterThanOrEqual(authored.length);
      profile!.recentRatings.forEach((rating) => expect(rating.spotName).toBeTruthy());
    });
  });
});

describe('leaderboard', () => {
  it('ranks entries from one downward in descending value order', async () => {
    const board = await backend.leaderboard.load('ratings', 'all');
    expect(board.entries[0].rank).toBe(1);
    const values = board.entries.map((entry) => entry.value);
    expect([...values].sort((a, b) => b - a)).toEqual(values);
  });

  it('includes exactly one entry flagged as me', async () => {
    const board = await backend.leaderboard.load('ratings', 'all');
    expect(board.entries.filter((entry) => entry.isMe)).toHaveLength(1);
  });

  it("reports my rank and a gap to the person above", async () => {
    const board = await backend.leaderboard.load('ratings', 'all');
    const mine = board.entries.find((entry) => entry.isMe)!;
    expect(board.me.rank).toBe(mine.rank);
    expect(board.me.gapToNext).toBeTruthy();
  });

  it('marks the weekly scope in its description', async () => {
    expect(backend.leaderboard.describe('ratings', 'week')).toMatch(/this week$/);
    expect(backend.leaderboard.describe('ratings', 'all')).not.toMatch(/this week$/);
  });
});

describe('auth', () => {
  it('signs in with a cal poly email', async () => {
    await expect(backend.auth.signIn('hailey@calpoly.edu', 'password')).resolves.toBeUndefined();
  });

  it('rejects a non-cal-poly email', async () => {
    await expect(backend.auth.signIn('hailey@gmail.com', 'password')).rejects.toThrow('@calpoly.edu');
    await expect(backend.auth.signUp('hailey@gmail.com', 'password1')).rejects.toThrow('@calpoly.edu');
  });

  it('requires a password to sign in', async () => {
    await expect(backend.auth.signIn('hailey@calpoly.edu', '')).rejects.toThrow('password');
  });

  it('requires a long enough password to sign up', async () => {
    await expect(backend.auth.signUp('hailey@calpoly.edu', 'short')).rejects.toThrow('8+');
  });

  it('asks a new sign-up to verify', async () => {
    expect(await backend.auth.signUp('hailey@calpoly.edu', 'password1')).toEqual({ needsVerification: true });
  });

  it('rejects an incomplete verification code', async () => {
    await expect(backend.auth.verifyCode('hailey@calpoly.edu', '123')).rejects.toThrow('6 digits');
    await expect(backend.auth.verifyCode('hailey@calpoly.edu', '123456')).resolves.toBeUndefined();
  });
});

describe('settings', () => {
  it('starts from the defaults', async () => {
    expect(await backend.settings.load()).toEqual(DEFAULT_SETTINGS);
  });

  it('round-trips a saved change', async () => {
    await backend.settings.save({ ...DEFAULT_SETTINGS, haptics: false });
    expect((await backend.settings.load()).haptics).toBe(false);
  });
});

describe('isolation between backends', () => {
  // Each test builds its own backend, so writes must not leak through the
  // module-level seed fixtures into the next test.
  it('does not leak writes into a freshly created backend', async () => {
    await backend.reviews.submitRating(draftFor('klib', { stars: 1, busyLevel: 4 }));
    const fresh = createInMemoryBackend();

    const leaked = (await fresh.profiles.listMyRatings()).some((r) => r.ratedAtLabel === 'just now');
    expect(leaked).toBe(false);
  });
});
