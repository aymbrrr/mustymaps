import { describe, expect, it } from 'vitest';
import {
  CAMPUS_CENTER,
  metresBetween,
  SpotCardRow,
  toSpot,
  walkTimeLabel,
} from '../../src/data/mappers';
import { CHART_HOURS } from '../../src/domain/busyness';

function rowWith(overrides: Partial<SpotCardRow> = {}): SpotCardRow {
  return {
    id: 'kennedy-library',
    name: 'kennedy library',
    short_name: 'kennedy lib',
    area: 'kennedy library',
    hours_label: '',
    spot_type: 'study',
    lat: 35.3022,
    lng: -120.6625,
    rating: 4.6,
    rating_count: 312,
    sub_scores: [4.8, 4.5, 4.2, 3.1],
    tags: ['outlets everywhere'],
    hourly_busy: Array.from({ length: CHART_HOURS }, () => 40),
    hourly_samples: Array.from({ length: CHART_HOURS }, () => 5),
    occupancy: 40,
    check_in_count: 12,
    ...overrides,
  };
}

describe('metresBetween', () => {
  it('is zero for the same point', () => {
    expect(metresBetween(CAMPUS_CENTER, CAMPUS_CENTER)).toBe(0);
  });

  it('measures a known campus-scale distance', () => {
    // ~0.01 degrees of latitude is ~1.11km anywhere on earth.
    const north = { lat: CAMPUS_CENTER.lat + 0.01, lng: CAMPUS_CENTER.lng };
    expect(metresBetween(CAMPUS_CENTER, north)).toBeGreaterThan(1050);
    expect(metresBetween(CAMPUS_CENTER, north)).toBeLessThan(1170);
  });

  it('is symmetric', () => {
    const a = { lat: 35.3022, lng: -120.6625 };
    const b = { lat: 35.2988, lng: -120.6556 };
    expect(metresBetween(a, b)).toBeCloseTo(metresBetween(b, a), 6);
  });
});

describe('walkTimeLabel', () => {
  it('never claims a spot is zero minutes away', () => {
    expect(walkTimeLabel(CAMPUS_CENTER)).toBe('1 min');
  });

  it('scales with distance', () => {
    const near = walkTimeLabel({ lat: CAMPUS_CENTER.lat + 0.002, lng: CAMPUS_CENTER.lng });
    const far = walkTimeLabel({ lat: CAMPUS_CENTER.lat + 0.02, lng: CAMPUS_CENTER.lng });
    expect(parseInt(far, 10)).toBeGreaterThan(parseInt(near, 10));
  });
});

describe('toSpot', () => {
  it('maps a fully populated row', () => {
    const spot = toSpot(rowWith());

    expect(spot).toMatchObject({
      id: 'kennedy-library',
      name: 'kennedy library',
      shortName: 'kennedy lib',
      type: 'study',
      rating: 4.6,
      ratingCount: 312,
      tags: ['outlets everywhere'],
      subScores: [4.8, 4.5, 4.2, 3.1],
    });
  });

  it('uses the slug as the id, so photo paths and nav params stay readable', () => {
    expect(toSpot(rowWith({ id: 'vista-grande' })).id).toBe('vista-grande');
  });

  it('treats an unrated spot as zero rather than throwing', () => {
    const spot = toSpot(rowWith({ rating: null, rating_count: null, sub_scores: null, tags: null }));

    expect(spot.rating).toBe(0);
    expect(spot.ratingCount).toBe(0);
    expect(spot.tags).toEqual([]);
    expect(spot.subScores).toEqual([0, 0, 0, 0]);
  });

  it('always produces exactly four sub-scores', () => {
    // The UI indexes 0-3 against SUB_SCORE_LABELS and would render undefined.
    expect(toSpot(rowWith({ sub_scores: [5] })).subScores).toEqual([5, 0, 0, 0]);
    expect(toSpot(rowWith({ sub_scores: [1, 2, 3, 4, 5] })).subScores).toEqual([1, 2, 3, 4]);
  });

  it('always produces a 17-slot curve', () => {
    expect(toSpot(rowWith({ hourly_busy: [10, 20] })).hourlyBusy).toHaveLength(CHART_HOURS);
    expect(toSpot(rowWith({ hourly_busy: null })).hourlyBusy).toHaveLength(CHART_HOURS);
  });

  it('flattens unreported hours to zero but keeps the sample count at zero too', () => {
    // This pairing is the whole point: occupancy 0 reads as "dead", so the UI
    // needs hourlySamples to know the hour was never reported.
    const spot = toSpot(
      rowWith({
        hourly_busy: [null, null, 80, ...Array.from({ length: 14 }, () => null)],
        hourly_samples: [0, 0, 9, ...Array.from({ length: 14 }, () => 0)],
      })
    );

    expect(spot.hourlyBusy[0]).toBe(0);
    expect(spot.hourlySamples[0]).toBe(0);
    expect(spot.hourlyBusy[2]).toBe(80);
    expect(spot.hourlySamples[2]).toBe(9);
  });

  it('computes a walk time, since the view does not supply one', () => {
    expect(toSpot(rowWith()).walkTime).toMatch(/^\d+ min$/);
  });
});
