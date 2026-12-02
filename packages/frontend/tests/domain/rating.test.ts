import { describe, expect, it } from 'vitest';
import { DAY_FACTORS, DAY_LABELS, curveForDay, busynessDetailSub, initialsOf } from '../../src/domain/rating';

describe('curveForDay', () => {
  it('leaves a monday curve unscaled', () => {
    expect(curveForDay([10, 50, 90], DAY_LABELS.indexOf('mon'))).toEqual([10, 50, 90]);
  });

  it('scales weekends down sharply', () => {
    const saturday = DAY_LABELS.indexOf('sat');
    expect(curveForDay([100, 50], saturday)).toEqual([45, 23]);
  });

  // Tuesday's 1.05 multiplier is the only factor above 1, so it is the only way
  // a curve can be pushed past the 0-100 occupancy range.
  it('clamps at 100 when a multiplier pushes past full', () => {
    const tuesday = DAY_LABELS.indexOf('tue');
    expect(curveForDay([98, 100], tuesday)).toEqual([100, 100]);
  });

  it('rounds to whole percentages', () => {
    const friday = DAY_LABELS.indexOf('fri');
    expect(curveForDay([55], friday)).toEqual([44]);
  });

  it('preserves curve length for every day', () => {
    const curve = Array.from({ length: 17 }, (_, i) => i * 5);
    DAY_FACTORS.forEach((_, dayIndex) => {
      expect(curveForDay(curve, dayIndex)).toHaveLength(17);
    });
  });
});

describe('initialsOf', () => {
  it.each([
    ['Hailey', 'H'],
    ['Hailey Morgan', 'HM'],
    ['mary jane watson', 'MJ'],
    ['', ''],
  ])('reduces "%s" to "%s"', (name, expected) => {
    expect(initialsOf(name)).toBe(expected);
  });

  it('caps at two initials', () => {
    expect(initialsOf('a b c d e')).toHaveLength(2);
  });
});

describe('busynessDetailSub', () => {
  it('frames food spots as a wait time', () => {
    expect(busynessDetailSub('food', 50, false, 12)).toBe('~8 min wait · tap a bar to peek');
  });

  it('frames study spots as open seats', () => {
    expect(busynessDetailSub('study', 60, false, 12)).toBe('~40% of seats open · tap a bar to peek');
  });

  it('never promises a zero-minute wait', () => {
    expect(busynessDetailSub('food', 0, false, 12)).toMatch(/^~1 min wait/);
  });

  it('never promises a fully packed room has zero seats', () => {
    expect(busynessDetailSub('study', 100, false, 12)).toMatch(/^~5% of seats open/);
  });

  it('cites live check-ins only when showing the current hour', () => {
    expect(busynessDetailSub('food', 50, true, 38)).toBe(
      '~8 min wait · from 38 check-ins this hour'
    );
    expect(busynessDetailSub('food', 50, false, 38)).toMatch(/tap a bar to peek$/);
  });

  it('singularises a lone check-in', () => {
    expect(busynessDetailSub('food', 50, true, 1)).toMatch(/from 1 check-in this hour$/);
  });

  it('estimates nothing when the hour has no reports', () => {
    // A null occupancy must not be extrapolated into a wait time or seat count.
    expect(busynessDetailSub('food', null, true, 0)).toBe('be the first to check in');
    expect(busynessDetailSub('study', null, false, 0)).toBe('nobody has checked in this hour');
  });
});
