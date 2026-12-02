import { describe, expect, it } from 'vitest';
import {
  BUSY_LEVEL_COLORS,
  CHART_HOURS,
  busyColor,
  busyLevelFor,
  busyLevelName,
  busyLiveLabel,
  clockLabel,
  hourIndexFor,
  hourLabel,
  miniBarColor,
  occupancyAt,
  UNKNOWN_BUSY_COLOR,
  UNKNOWN_BUSY_LABEL,
} from '../../src/domain/busyness';
import { colors } from '../../src/theme/tokens';

/** Local helper so a test reads as a wall-clock time, not a Date constructor. */
function at(hours: number, minutes = 0): Date {
  return new Date(2026, 0, 15, hours, minutes);
}

describe('busyLevelFor', () => {
  it.each([
    [0, 0],
    [19, 0],
    [20, 1],
    [39, 1],
    [40, 2],
    [59, 2],
    [60, 3],
    [79, 3],
    [80, 4],
    [100, 4],
  ])('maps occupancy %i to level %i', (occupancy, level) => {
    expect(busyLevelFor(occupancy)).toBe(level);
  });
});

describe('busyLevelName', () => {
  it.each([
    [10, 'dead'],
    [30, 'chill'],
    [50, 'lively'],
    [70, 'busy'],
    [90, 'packed'],
  ])('names occupancy %i as "%s"', (occupancy, name) => {
    expect(busyLevelName(occupancy)).toBe(name);
  });
});

describe('occupancyAt', () => {
  const curve = [10, 20, 30];

  it('returns the reading when the hour has check-ins', () => {
    expect(occupancyAt(curve, [4, 4, 4], 1)).toBe(20);
  });

  it('returns null when nobody reported that hour', () => {
    // The whole point: a zero-filled curve must not read as "dead".
    expect(occupancyAt(curve, [0, 0, 0], 1)).toBeNull();
  });

  it('returns null past the end of the arrays', () => {
    expect(occupancyAt(curve, [4, 4, 4], 9)).toBeNull();
  });

  it('reports a genuine zero occupancy as zero, not unknown', () => {
    expect(occupancyAt([0, 0, 0], [6, 6, 6], 0)).toBe(0);
  });
});

describe('busyLiveLabel', () => {
  it('appends the live suffix to the level name', () => {
    expect(busyLiveLabel(50)).toBe('lively rn');
    expect(busyLiveLabel(0)).toBe('dead rn');
  });

  it('refuses to call an unreported spot dead', () => {
    expect(busyLiveLabel(null)).toBe(UNKNOWN_BUSY_LABEL);
    expect(busyLiveLabel(null)).not.toContain('dead');
  });
});

describe('busyColor', () => {
  it('returns the colour matching the level', () => {
    expect(busyColor(10)).toBe(BUSY_LEVEL_COLORS[0]);
    expect(busyColor(90)).toBe(BUSY_LEVEL_COLORS[4]);
  });

  it('returns a distinct colour for every level', () => {
    const picked = [10, 30, 50, 70, 90].map(busyColor);
    expect(new Set(picked).size).toBe(5);
  });

  it('uses a colour for unknown that no real level uses', () => {
    expect(busyColor(null)).toBe(UNKNOWN_BUSY_COLOR);
    expect(BUSY_LEVEL_COLORS).not.toContain(UNKNOWN_BUSY_COLOR);
  });
});

describe('hourLabel', () => {
  it('labels noon as 12p rather than 0p', () => {
    expect(hourLabel(12)).toBe('12p');
  });

  it.each([
    [7, '7a'],
    [11, '11a'],
    [13, '1p'],
    [23, '11p'],
  ])('labels hour %i as "%s"', (hour, label) => {
    expect(hourLabel(hour)).toBe(label);
  });
});

describe('hourIndexFor', () => {
  it('indexes 7am as the first slot', () => {
    expect(hourIndexFor(at(7))).toBe(0);
  });

  it('indexes 2pm as slot 7', () => {
    expect(hourIndexFor(at(14))).toBe(7);
  });

  it('indexes 11pm as the last slot', () => {
    expect(hourIndexFor(at(23))).toBe(CHART_HOURS - 1);
  });

  // Outside 7am-11pm the chart still needs a "now" bar, so the index clamps.
  it('clamps before the window opens', () => {
    expect(hourIndexFor(at(3))).toBe(0);
    expect(hourIndexFor(at(0))).toBe(0);
  });

  it('clamps after the window closes', () => {
    expect(hourIndexFor(at(23, 59))).toBe(CHART_HOURS - 1);
  });
});

describe('clockLabel', () => {
  it('renders midnight and noon as 12, not 0', () => {
    expect(clockLabel(at(0, 5))).toBe('12:05 am');
    expect(clockLabel(at(12, 0))).toBe('12:00 pm');
  });

  it('zero-pads minutes', () => {
    expect(clockLabel(at(14, 4))).toBe('2:04 pm');
  });

  it('uses lowercase meridiem', () => {
    expect(clockLabel(at(9, 30))).toBe('9:30 am');
    expect(clockLabel(at(14, 14))).toBe('2:14 pm');
  });
});

describe('miniBarColor', () => {
  it('highlights the current hour', () => {
    expect(miniBarColor(5, 5)).toBe(colors.polyGreen);
  });

  it('dims hours already past', () => {
    expect(miniBarColor(3, 5)).toBe(colors.barPast);
  });

  it('uses the upcoming tone for later hours', () => {
    expect(miniBarColor(9, 5)).toBe(colors.serenity);
  });
});
