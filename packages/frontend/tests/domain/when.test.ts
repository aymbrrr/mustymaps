import { describe, expect, it } from 'vitest';
import { ratedAtLabel, relativeLabel, shortDate } from '../../src/domain/when';

const NOW = new Date('2026-09-26T15:00:00Z');

/** `n` minutes before NOW, as an ISO string. */
function minutesAgo(n: number): string {
  return new Date(NOW.getTime() - n * 60_000).toISOString();
}

describe('relativeLabel', () => {
  it('calls the last minute "just now"', () => {
    expect(relativeLabel(minutesAgo(0), NOW)).toBe('just now');
    expect(relativeLabel(minutesAgo(0.5), NOW)).toBe('just now');
  });

  it('counts minutes under an hour', () => {
    expect(relativeLabel(minutesAgo(1), NOW)).toBe('1m ago');
    expect(relativeLabel(minutesAgo(59), NOW)).toBe('59m ago');
  });

  it('counts hours under a day', () => {
    expect(relativeLabel(minutesAgo(60), NOW)).toBe('1h ago');
    expect(relativeLabel(minutesAgo(60 * 23), NOW)).toBe('23h ago');
  });

  it('says yesterday for the second day', () => {
    expect(relativeLabel(minutesAgo(60 * 24), NOW)).toBe('yesterday');
    expect(relativeLabel(minutesAgo(60 * 47), NOW)).toBe('yesterday');
  });

  it('falls back to a date once older than two days', () => {
    expect(relativeLabel(minutesAgo(60 * 48), NOW)).toMatch(/^[a-z]{3} \d+$/);
  });

  it('does not render a future timestamp as a negative age', () => {
    // Device and server clocks disagree; "in -3 hours" must never ship.
    const future = new Date(NOW.getTime() + 3 * 3_600_000).toISOString();
    expect(relativeLabel(future, NOW)).toBe('just now');
  });

  it('is lowercase, matching the brand voice', () => {
    const label = relativeLabel(minutesAgo(60 * 72), NOW);
    expect(label).toBe(label.toLowerCase());
  });
});

describe('shortDate', () => {
  it('formats as a lowercase month and day', () => {
    expect(shortDate('2026-09-26T15:00:00Z')).toBe('sep 26');
    expect(shortDate('2026-01-01T12:00:00Z')).toBe('jan 1');
  });
});

describe('ratedAtLabel', () => {
  it('says "just now" within the hour', () => {
    expect(ratedAtLabel(minutesAgo(5), NOW)).toBe('just now');
    expect(ratedAtLabel(minutesAgo(59), NOW)).toBe('just now');
  });

  it('switches to a date after that', () => {
    expect(ratedAtLabel(minutesAgo(61), NOW)).toMatch(/^[a-z]{3} \d+$/);
  });
});
