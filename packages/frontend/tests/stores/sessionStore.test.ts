import { beforeEach, describe, expect, it, vi } from 'vitest';

// The only native dependency in the logic layer: lib/supabase pulls in
// expo-sqlite at import time, which has no Node build. The store only reaches
// for supabase inside initialize(), which these tests do not exercise.
vi.mock('../../src/lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: null } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    },
  },
}));

import { useSessionStore } from '../../src/stores/sessionStore';
import { configureBackend } from '../../src/data/backend';
import { createInMemoryBackend } from '../../src/data/InMemoryBackend';
import { DEFAULT_SETTINGS } from '../../src/domain/models';

const EMAIL = 'hailey@calpoly.edu';
const PASSWORD = 'password1';

const initialState = useSessionStore.getState();
const store = () => useSessionStore.getState();

beforeEach(() => {
  configureBackend(createInMemoryBackend());
  useSessionStore.setState(initialState, true);
});

describe('initial state', () => {
  it('starts signed out and not yet ready', () => {
    expect(store()).toMatchObject({
      status: 'signedOut',
      me: null,
      pendingEmail: '',
      isBusy: false,
      isReady: false,
    });
  });
});

describe('signIn', () => {
  it('signs in and hydrates the profile', async () => {
    const failure = await store().signIn(EMAIL, PASSWORD);

    expect(failure).toBeNull();
    expect(store().status).toBe('signedIn');
    expect(store().me).toMatchObject({ id: 'me' });
  });

  it('loads settings on sign-in', async () => {
    await store().signIn(EMAIL, PASSWORD);
    expect(store().settings).toEqual(DEFAULT_SETTINGS);
  });

  it('returns the error message and stays signed out on failure', async () => {
    const failure = await store().signIn('hailey@gmail.com', PASSWORD);

    expect(failure).toMatch(/@calpoly\.edu/);
    expect(store().status).toBe('signedOut');
    expect(store().me).toBeNull();
  });

  it('clears the busy flag after a failure', async () => {
    await store().signIn('hailey@gmail.com', PASSWORD);
    expect(store().isBusy).toBe(false);
  });

  it('clears the busy flag after success', async () => {
    await store().signIn(EMAIL, PASSWORD);
    expect(store().isBusy).toBe(false);
  });
});

describe('signUp', () => {
  it('moves to the code screen and remembers the email', async () => {
    const failure = await store().signUp(EMAIL, PASSWORD);

    expect(failure).toBeNull();
    expect(store()).toMatchObject({ status: 'awaitingCode', pendingEmail: EMAIL });
  });

  it('reports a rejected email without changing status', async () => {
    const failure = await store().signUp('hailey@gmail.com', PASSWORD);

    expect(failure).toMatch(/@calpoly\.edu/);
    expect(store().status).toBe('signedOut');
  });

  it('reports a too-short password', async () => {
    expect(await store().signUp(EMAIL, 'short')).toMatch(/8\+/);
  });

  it('clears the busy flag whether it succeeds or fails', async () => {
    await store().signUp(EMAIL, PASSWORD);
    expect(store().isBusy).toBe(false);

    await store().signUp('hailey@gmail.com', PASSWORD);
    expect(store().isBusy).toBe(false);
  });
});

describe('verifyCode', () => {
  beforeEach(async () => {
    await store().signUp(EMAIL, PASSWORD);
  });

  it('signs in on a valid code', async () => {
    const failure = await store().verifyCode('123456');

    expect(failure).toBeNull();
    expect(store().status).toBe('signedIn');
  });

  it('clears the pending email once signed in', async () => {
    await store().verifyCode('123456');
    expect(store().pendingEmail).toBe('');
  });

  // A wrong code must leave the user on the code screen, not bounce them back.
  it('keeps the user awaiting a code on failure', async () => {
    const failure = await store().verifyCode('123');

    expect(failure).toMatch(/6 digits/);
    expect(store()).toMatchObject({ status: 'awaitingCode', pendingEmail: EMAIL });
  });
});

describe('resendCode', () => {
  it('resends to the pending email without changing status', async () => {
    await store().signUp(EMAIL, PASSWORD);
    await expect(store().resendCode()).resolves.toBeUndefined();

    expect(store()).toMatchObject({ status: 'awaitingCode', pendingEmail: EMAIL });
  });
});

describe('editEmail', () => {
  it('returns to the signed-out screens', async () => {
    await store().signUp(EMAIL, PASSWORD);
    store().editEmail();

    expect(store().status).toBe('signedOut');
  });
});

describe('signOut', () => {
  it('clears the session', async () => {
    await store().signIn(EMAIL, PASSWORD);
    await store().signOut();

    expect(store()).toMatchObject({ status: 'signedOut', me: null, pendingEmail: '' });
  });
});

describe('deleteAccount', () => {
  it('clears the session when the port succeeds', async () => {
    await store().signIn(EMAIL, PASSWORD);
    const failure = await store().deleteAccount();

    expect(failure).toBeNull();
    expect(store()).toMatchObject({ status: 'signedOut', me: null });
  });
});

describe('saveProfile', () => {
  it('writes the draft through and updates me', async () => {
    await store().signIn(EMAIL, PASSWORD);
    const me = store().me!;
    await store().saveProfile({ name: 'hailey', handle: me.handle, majorYear: me.majorYear, bio: me.bio });

    expect(store().me).toMatchObject({ name: 'hailey', handle: me.handle });
  });

  it('leaves fields outside the draft untouched', async () => {
    await store().signIn(EMAIL, PASSWORD);
    const me = store().me!;
    await store().saveProfile({ name: 'hailey', handle: me.handle, majorYear: me.majorYear, bio: me.bio });

    expect(store().me).toMatchObject({ email: me.email, followers: me.followers });
  });
});

describe('toggleSetting', () => {
  beforeEach(async () => {
    await store().signIn(EMAIL, PASSWORD);
  });

  it('flips the value in state', async () => {
    const before = store().settings.haptics;
    await store().toggleSetting('haptics');

    expect(store().settings.haptics).toBe(!before);
  });

  it('persists so a fresh sign-in sees the new value', async () => {
    await store().toggleSetting('haptics');
    const toggled = store().settings.haptics;

    await store().signOut();
    await store().signIn(EMAIL, PASSWORD);

    expect(store().settings.haptics).toBe(toggled);
  });

  it('leaves the other settings alone', async () => {
    await store().toggleSetting('haptics');

    expect(store().settings).toMatchObject({
      notifs: DEFAULT_SETTINGS.notifs,
      publicProfile: DEFAULT_SETTINGS.publicProfile,
    });
  });
});

describe('requestPasswordReset', () => {
  it('accepts a cal poly email', async () => {
    expect(await store().requestPasswordReset(EMAIL)).toBeNull();
  });

  it('reports a rejected email', async () => {
    expect(await store().requestPasswordReset('hailey@gmail.com')).toMatch(/@calpoly\.edu/);
  });
});
