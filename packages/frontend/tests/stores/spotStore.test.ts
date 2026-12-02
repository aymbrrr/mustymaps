import { beforeEach, describe, expect, it } from 'vitest';
import { matchesFilter, useSpotStore } from '../../src/stores/spotStore';
import { configureBackend } from '../../src/data/backend';
import { createInMemoryBackend } from '../../src/data/InMemoryBackend';
import { Spot, SpotType } from '../../src/domain/models';

const initialState = useSpotStore.getState();

function spotWith(overrides: Partial<Spot> = {}): Spot {
  return {
    id: 's1',
    name: 'a spot',
    shortName: 'spot',
    type: 'study' as SpotType,
    area: 'somewhere',
    lat: 0,
    lng: 0,
    rating: 4,
    ratingCount: 10,
    hoursLabel: 'always open',
    walkTime: '1 min',
    tags: [],
    subScores: [4, 4, 4, 4],
    hourlyBusy: Array.from({ length: 17 }, () => 50),
    hourlySamples: Array.from({ length: 17 }, () => 8),
    photos: [],
    ...overrides,
  };
}

beforeEach(() => {
  configureBackend(createInMemoryBackend());
  useSpotStore.setState(initialState, true);
});

describe('matchesFilter', () => {
  const NOW = 5;

  it('passes everything under the "all" filter', () => {
    expect(matchesFilter(spotWith({ type: 'food', rating: 1 }), 'all', NOW)).toBe(true);
  });

  it('matches on type', () => {
    const food = spotWith({ type: 'food' });
    const study = spotWith({ type: 'study' });

    expect(matchesFilter(food, 'food', NOW)).toBe(true);
    expect(matchesFilter(study, 'food', NOW)).toBe(false);
    expect(matchesFilter(study, 'study', NOW)).toBe(true);
    expect(matchesFilter(food, 'study', NOW)).toBe(false);
  });

  describe('"quiet" filter', () => {
    function atNow(occupancy: number): Spot {
      const hourlyBusy = Array.from({ length: 17 }, () => 90);
      hourlyBusy[NOW] = occupancy;
      return spotWith({ hourlyBusy });
    }

    // Quiet means busy level 0 or 1, i.e. occupancy below 40.
    it('includes dead and chill spots', () => {
      expect(matchesFilter(atNow(0), 'quiet', NOW)).toBe(true);
      expect(matchesFilter(atNow(39), 'quiet', NOW)).toBe(true);
    });

    it('excludes anything livelier', () => {
      expect(matchesFilter(atNow(40), 'quiet', NOW)).toBe(false);
      expect(matchesFilter(atNow(95), 'quiet', NOW)).toBe(false);
    });

    it('judges by the current hour, not the whole day', () => {
      expect(matchesFilter(atNow(10), 'quiet', NOW)).toBe(true);
      expect(matchesFilter(atNow(10), 'quiet', NOW + 1)).toBe(false);
    });

    it('excludes spots nobody has reported', () => {
      // Without this, an unreported spot has occupancy 0, counts as "dead",
      // and the quiet filter lists every spot with no data.
      const unreported = spotWith({
        hourlyBusy: Array.from({ length: 17 }, () => 0),
        hourlySamples: Array.from({ length: 17 }, () => 0),
      });
      expect(matchesFilter(unreported, 'quiet', NOW)).toBe(false);
    });
  });

  describe('"top" filter', () => {
    it('includes ratings at or above the cutoff', () => {
      expect(matchesFilter(spotWith({ rating: 4.2 }), 'top', NOW)).toBe(true);
      expect(matchesFilter(spotWith({ rating: 5 }), 'top', NOW)).toBe(true);
    });

    it('excludes ratings below the cutoff', () => {
      expect(matchesFilter(spotWith({ rating: 4.19 }), 'top', NOW)).toBe(false);
    });
  });
});

describe('load', () => {
  it('populates spots and clears the loading flag', async () => {
    await useSpotStore.getState().load();
    const { spots, isLoading } = useSpotStore.getState();

    expect(spots.length).toBeGreaterThan(0);
    expect(isLoading).toBe(false);
  });

  it('stores a top comment entry for every spot', async () => {
    await useSpotStore.getState().load();
    const { spots, topComments } = useSpotStore.getState();

    spots.forEach((spot) => expect(topComments).toHaveProperty(spot.id));
  });

  it('defaults lastSpotId to the first spot', async () => {
    await useSpotStore.getState().load();
    const { spots, lastSpotId } = useSpotStore.getState();

    expect(lastSpotId).toBe(spots[0].id);
  });

  // The FAB opens whatever you last looked at, so a background reload must not
  // reset that back to the first spot.
  it('preserves an existing lastSpotId across a reload', async () => {
    await useSpotStore.getState().load();
    useSpotStore.getState().select('1901');
    await useSpotStore.getState().load();

    expect(useSpotStore.getState().lastSpotId).toBe('1901');
  });
});

describe('selection', () => {
  it('select sets both the current and remembered spot', () => {
    useSpotStore.getState().select('klib');
    expect(useSpotStore.getState()).toMatchObject({ selectedSpotId: 'klib', lastSpotId: 'klib' });
  });

  it('clearSelection drops the pin but keeps the remembered spot', () => {
    useSpotStore.getState().select('klib');
    useSpotStore.getState().clearSelection();

    expect(useSpotStore.getState()).toMatchObject({ selectedSpotId: null, lastSpotId: 'klib' });
  });

  it('remember updates the fallback without selecting a pin', () => {
    useSpotStore.getState().remember('1901');
    expect(useSpotStore.getState()).toMatchObject({ selectedSpotId: null, lastSpotId: '1901' });
  });
});

describe('filters', () => {
  // Changing the filter can hide the selected pin, so the selection is dropped.
  it('setMapFilter clears the current selection', () => {
    useSpotStore.getState().select('klib');
    useSpotStore.getState().setMapFilter('food');

    expect(useSpotStore.getState()).toMatchObject({ mapFilter: 'food', selectedSpotId: null });
  });

  it('setMapFilter keeps the remembered spot', () => {
    useSpotStore.getState().select('klib');
    useSpotStore.getState().setMapFilter('food');

    expect(useSpotStore.getState().lastSpotId).toBe('klib');
  });

  it('setFeedFilter does not disturb the map selection', () => {
    useSpotStore.getState().select('klib');
    useSpotStore.getState().setFeedFilter('food');

    expect(useSpotStore.getState()).toMatchObject({ feedFilter: 'food', selectedSpotId: 'klib' });
  });
});
