import { describe, expect, it } from 'vitest';
import { NOTE_MAX_LENGTH, validate } from '../../src/lib/validation';

describe('validate.note', () => {
  it('trims surrounding whitespace', () => {
    expect(validate.note('  good seats  ')).toBe('good seats');
  });

  it('truncates to the column limit', () => {
    expect(validate.note('a'.repeat(400))).toHaveLength(NOTE_MAX_LENGTH);
  });

  it('leaves a note within the limit untouched', () => {
    expect(validate.note('quiet upstairs')).toBe('quiet upstairs');
  });
});

describe('validate.busyness', () => {
  it.each([1, 2, 3])('accepts %i', (value) => {
    expect(validate.busyness(value)).toBe(value);
  });

  it('rounds to the nearest level', () => {
    expect(validate.busyness(2.4)).toBe(2);
    expect(validate.busyness(2.6)).toBe(3);
  });

  // Out-of-range values would trip a CHECK constraint and surface as an opaque
  // database error, so they are rejected before they reach Supabase.
  it.each([0, 4, -1, NaN])('rejects %p', (value) => {
    expect(() => validate.busyness(value)).toThrow('Busyness must be 1, 2, or 3');
  });
});

describe('validate.waitMinutes', () => {
  it('clamps negatives to zero', () => {
    expect(validate.waitMinutes(-5)).toBe(0);
  });

  it('clamps above the two-hour ceiling', () => {
    expect(validate.waitMinutes(200)).toBe(120);
  });

  it('rounds fractional minutes', () => {
    expect(validate.waitMinutes(7.6)).toBe(8);
  });

  it('passes through an in-range value', () => {
    expect(validate.waitMinutes(45)).toBe(45);
  });
});

describe('validate.email', () => {
  it('trims and lowercases', () => {
    expect(validate.email('  Hailey@CalPoly.EDU ')).toBe('hailey@calpoly.edu');
  });
});

describe('validate.isCalPolyEmail', () => {
  it('accepts a cal poly address regardless of case', () => {
    expect(validate.isCalPolyEmail('hailey@calpoly.edu')).toBe(true);
    expect(validate.isCalPolyEmail('Hailey@CalPoly.EDU')).toBe(true);
  });

  it('accepts an address with stray whitespace', () => {
    expect(validate.isCalPolyEmail(' hailey@calpoly.edu ')).toBe(true);
  });

  it('rejects other domains', () => {
    expect(validate.isCalPolyEmail('hailey@gmail.com')).toBe(false);
  });

  // The regex is anchored at the end so a lookalike domain cannot slip through.
  it('rejects a domain that merely contains calpoly.edu', () => {
    expect(validate.isCalPolyEmail('hailey@calpoly.edu.evil.com')).toBe(false);
  });

  it('rejects a bare username', () => {
    expect(validate.isCalPolyEmail('hailey')).toBe(false);
  });
});
