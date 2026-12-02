import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useRatingStore } from '../../src/stores/ratingStore';
import { configureBackend } from '../../src/data/backend';
import { createInMemoryBackend } from '../../src/data/InMemoryBackend';

const initialState = useRatingStore.getState();

const store = () => useRatingStore.getState();
const draft = () => useRatingStore.getState().draft;

beforeEach(() => {
  configureBackend(createInMemoryBackend());
  useRatingStore.setState(initialState, true);
});

describe('startDraft', () => {
  it('starts empty for the given spot', () => {
    store().startDraft('klib');

    expect(draft()).toEqual({
      spotId: 'klib',
      stars: 0,
      subScores: {},
      busyLevel: null,
      tags: [],
      text: '',
    });
  });

  // Quick Rate hands its stars and busyness to the full rate screen.
  it('merges seeded values from quick rate', () => {
    store().startDraft('klib', { stars: 4, busyLevel: 2 });

    expect(draft()).toMatchObject({ spotId: 'klib', stars: 4, busyLevel: 2 });
  });

  it('keeps the requested spot even if the seed names another', () => {
    store().startDraft('klib', { spotId: '1901', stars: 3 });

    expect(draft().spotId).toBe('klib');
  });

  it('discards a previous draft', () => {
    store().startDraft('klib');
    store().setStars(5);
    store().setText('loved it');
    store().startDraft('1901');

    expect(draft()).toMatchObject({ spotId: '1901', stars: 0, text: '' });
  });
});

describe('editing a draft', () => {
  beforeEach(() => store().startDraft('klib'));

  it('sets stars', () => {
    store().setStars(5);
    expect(draft().stars).toBe(5);
  });

  it('sets a sub-score by index without clearing the others', () => {
    store().setSubScore(0, 5);
    store().setSubScore(2, 3);

    expect(draft().subScores).toEqual({ 0: 5, 2: 3 });
  });

  it('overwrites a sub-score at the same index', () => {
    store().setSubScore(0, 5);
    store().setSubScore(0, 2);

    expect(draft().subScores).toEqual({ 0: 2 });
  });

  it('sets the busy level', () => {
    store().setBusyLevel(3);
    expect(draft().busyLevel).toBe(3);
  });

  it('sets free text', () => {
    store().setText('outlets on the north side');
    expect(draft().text).toBe('outlets on the north side');
  });

  it('leaves the other fields alone when one changes', () => {
    store().setStars(4);
    store().setText('solid');
    store().setBusyLevel(1);

    expect(draft()).toMatchObject({ spotId: 'klib', stars: 4, text: 'solid', busyLevel: 1 });
  });
});

describe('toggleTag', () => {
  beforeEach(() => store().startDraft('klib'));

  it('adds a tag on first press', () => {
    store().toggleTag('go early');
    expect(draft().tags).toEqual(['go early']);
  });

  it('removes the same tag on second press', () => {
    store().toggleTag('go early');
    store().toggleTag('go early');

    expect(draft().tags).toEqual([]);
  });

  it('keeps other tags when one is removed', () => {
    store().toggleTag('go early');
    store().toggleTag('hidden gem');
    store().toggleTag('go early');

    expect(draft().tags).toEqual(['hidden gem']);
  });
});

describe('submitDraft', () => {
  it('persists the rating through the backend', async () => {
    store().startDraft('klib');
    store().setStars(5);
    store().setText('great seats');
    await store().submitDraft();

    expect(store().myRatings).toContainEqual(
      expect.objectContaining({ spotId: 'klib', stars: 5, note: 'great seats' })
    );
  });

  // The rate screen stays on the same spot after posting, so the draft resets
  // in place rather than being emptied entirely.
  it('resets the draft but stays on the same spot', async () => {
    store().startDraft('klib');
    store().setStars(5);
    store().setText('great seats');
    store().toggleTag('go early');
    await store().submitDraft();

    expect(draft()).toEqual({
      spotId: 'klib',
      stars: 0,
      subScores: {},
      busyLevel: null,
      tags: [],
      text: '',
    });
  });

  it('refreshes my ratings after posting', async () => {
    store().startDraft('klib');
    store().setStars(5);
    const before = (await createInMemoryBackend().profiles.listMyRatings()).length;
    await store().submitDraft();

    expect(store().myRatings.length).toBeGreaterThanOrEqual(before);
    expect(store().myRatings[0]).toMatchObject({ spotId: 'klib', ratedAtLabel: 'just now' });
  });
});

describe('submitDraft (delegation)', () => {
  it('hands the finished draft to the backend exactly once', async () => {
    // ARRANGE — stand a spy in front of the real backend method.
    const backend = createInMemoryBackend();
    const submitRating = vi.spyOn(backend.reviews, 'submitRating');
    configureBackend(backend);

    // ACT — fill in a rating the way the rate screen does, then post it.
    store().startDraft('klib');
    store().setStars(5);
    store().toggleTag('go early');
    await store().submitDraft();

    // ASSERT — the store passed the whole draft through, untouched.
    expect(submitRating).toHaveBeenCalledTimes(1);
    expect(submitRating).toHaveBeenCalledWith({
      spotId: 'klib',
      stars: 5,
      subScores: {},
      busyLevel: null,
      tags: ['go early'],
      text: '',
    });
  });
});

describe('submitQuickRate', () => {
  it('posts without touching the open draft', async () => {
    store().startDraft('klib');
    store().setStars(2);
    await store().submitQuickRate({ spotId: '1901', stars: 5, busyLevel: 3 });

    expect(draft()).toMatchObject({ spotId: 'klib', stars: 2 });
  });
});

describe('loadMyRatings', () => {
  it('pulls the seeded ratings from the backend', async () => {
    await store().loadMyRatings();
    expect(store().myRatings.length).toBeGreaterThan(0);
  });
});
