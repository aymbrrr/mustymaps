import { describe, expect, it } from 'vitest';
import {
  describeLeaderboard,
  RankableRating,
  rankLeaderboard,
} from '../../src/domain/leaderboard';

const ME = { profileId: 'me', name: 'hailey', handle: 'hailey' };

function rating(profileId: string, spotId: string, overrides: Partial<RankableRating> = {}): RankableRating {
  return {
    profileId,
    spotId,
    hasReview: false,
    name: profileId,
    handle: profileId,
    ...overrides,
  };
}

describe('describeLeaderboard', () => {
  it('names the scope so the line never contradicts the chip', () => {
    expect(describeLeaderboard('ratings', 'all')).toBe('spots you’ve rated · all time');
    expect(describeLeaderboard('ratings', 'week')).toBe('spots you’ve rated · this week');
  });
});

describe('rankLeaderboard', () => {
  it('counts one point per rating row', () => {
    const board = rankLeaderboard(
      'ratings',
      'all',
      [rating('a', 'klib'), rating('a', 'uu'), rating('b', 'klib')],
      ME
    );

    expect(board.entries.map((entry) => [entry.handle, entry.value])).toEqual([
      ['a', 2],
      ['b', 1],
      ['hailey', 0],
    ]);
  });

  it('counts only ratings that carry written text as reviews', () => {
    const board = rankLeaderboard(
      'reviews',
      'all',
      [
        rating('a', 'klib', { hasReview: true }),
        rating('a', 'uu'),
        rating('b', 'klib', { hasReview: true }),
        rating('b', 'uu', { hasReview: true }),
      ],
      ME
    );

    expect(board.entries.find((entry) => entry.handle === 'a')?.value).toBe(1);
    expect(board.entries.find((entry) => entry.handle === 'b')?.value).toBe(2);
  });

  it('counts a spot once however many times it was rated', () => {
    const board = rankLeaderboard(
      'spots',
      'all',
      [rating('a', 'klib'), rating('a', 'klib'), rating('a', 'uu')],
      ME
    );

    expect(board.entries.find((entry) => entry.handle === 'a')?.value).toBe(2);
  });

  it('drops people with nothing to show on this metric, but never me', () => {
    const board = rankLeaderboard('reviews', 'all', [rating('a', 'klib')], ME);

    expect(board.entries.map((entry) => entry.handle)).toEqual(['hailey']);
    expect(board.me).toMatchObject({ rank: 1, value: 0 });
  });

  it('ranks me from my own rows rather than a separate count', () => {
    const board = rankLeaderboard(
      'ratings',
      'all',
      [rating('me', 'klib'), rating('me', 'uu'), rating('a', 'klib')],
      ME
    );

    expect(board.me).toMatchObject({ rank: 1, value: 2 });
    expect(board.entries[0]).toMatchObject({ isMe: true, handle: 'hailey', sub: 'that’s you' });
  });

  it('prefers my current name over whatever the rating rows carry', () => {
    const board = rankLeaderboard(
      'ratings',
      'all',
      [rating('me', 'klib', { name: 'old name', handle: 'oldhandle' })],
      ME
    );

    expect(board.entries[0]).toMatchObject({ name: 'hailey', handle: 'hailey' });
  });

  it('exposes the real profile id so a row opens that profile', () => {
    const board = rankLeaderboard('ratings', 'all', [rating('abc-123', 'klib')], ME);

    expect(board.entries[0].userId).toBe('abc-123');
  });

  it('says what it takes to pass the person above', () => {
    const board = rankLeaderboard(
      'ratings',
      'all',
      [rating('a', 'klib'), rating('a', 'uu'), rating('a', 'vg'), rating('me', 'klib')],
      ME
    );

    expect(board.me.gapToNext).toBe('3 more to pass @a');
  });

  it('congratulates the leader instead of naming a gap', () => {
    const board = rankLeaderboard('ratings', 'all', [rating('me', 'klib')], ME);

    expect(board.me).toMatchObject({ rank: 1 });
    expect(board.me.gapToNext).toMatch(/#1/);
  });

  it('breaks ties on handle so the order is stable between loads', () => {
    const board = rankLeaderboard('ratings', 'all', [rating('zoe', 'klib'), rating('amy', 'uu')], ME);

    expect(board.entries.map((entry) => entry.handle)).toEqual(['amy', 'zoe', 'hailey']);
  });

  it('numbers ranks from one with no gaps', () => {
    const board = rankLeaderboard(
      'ratings',
      'all',
      [rating('a', 'klib'), rating('a', 'uu'), rating('b', 'klib')],
      ME
    );

    expect(board.entries.map((entry) => entry.rank)).toEqual([1, 2, 3]);
  });

  it('reports the unit and echoes the requested metric and scope', () => {
    const board = rankLeaderboard('spots', 'week', [], ME);

    expect(board).toMatchObject({ metric: 'spots', scope: 'week', unit: 'spots' });
  });

  it('still ranks me when nobody has rated anything', () => {
    const board = rankLeaderboard('ratings', 'all', [], ME);

    expect(board.entries).toHaveLength(1);
    expect(board.entries[0]).toMatchObject({ isMe: true, value: 0, rank: 1 });
  });
});
