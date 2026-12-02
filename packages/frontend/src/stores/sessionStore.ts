/**
 * Session, profile and settings state. Delegates every side effect to the
 * AuthGateway / ProfileRepository / SettingsRepository ports.
 */
import { create } from 'zustand';
import { backend } from '../data/backend';
import { supabase } from '../lib/supabase';
import { AppSettings, DEFAULT_SETTINGS, Me, MeDraft } from '../domain/models';
import { attempt } from './attempt';

export type SessionStatus = 'signedOut' | 'signedIn';

interface SessionState {
  status: SessionStatus;
  me: Me | null;
  settings: AppSettings;
  isBusy: boolean;
  /** False until the stored session has been checked, so we don't flash the intro. */
  isReady: boolean;

  initialize: () => () => void;
  signIn: (email: string, password: string) => Promise<string | null>;
  signUp: (email: string, password: string) => Promise<string | null>;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<string | null>;
  saveProfile: (draft: MeDraft) => Promise<void>;
  toggleSetting: (key: keyof AppSettings) => Promise<void>;
}

type SetState = (partial: Partial<SessionState>) => void;

async function hydrateSignedIn(set: SetState): Promise<void> {
  const [me, settings] = await Promise.all([
    backend().profiles.getMe(),
    backend().settings.load(),
  ]);
  set({ status: 'signedIn', me, settings });
}

export const useSessionStore = create<SessionState>((set, get) => ({
  status: 'signedOut',
  me: null,
  settings: DEFAULT_SETTINGS,
  isBusy: false,
  isReady: false,

  /**
   * Restores a stored session on launch and follows it afterwards, so a cold
   * start lands you back in the app. Returns an unsubscribe function.
   */
  initialize: () => {
    void supabase.auth.getSession().then(async ({ data }) => {
      if (data.session) await hydrateSignedIn(set);
      set({ isReady: true });
    });

    const { data } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (session) await hydrateSignedIn(set);
      else if (event === 'SIGNED_OUT') set({ status: 'signedOut', me: null });
    });

    return () => data.subscription.unsubscribe();
  },

  signIn: async (email, password) => {
    set({ isBusy: true });
    const failure = await attempt(() => backend().auth.signIn(email, password));
    if (failure) {
      set({ isBusy: false });
      return failure;
    }
    await hydrateSignedIn(set);
    set({ isBusy: false });
    return null;
  },

  /**
   * The project must auto-confirm sign-ups. There is no way to deliver a
   * verification code — the built-in mailer only reaches team members — so if
   * confirmation is still switched on we say so instead of stranding the user
   * on a screen that cannot be completed.
   */
  signUp: async (email, password) => {
    set({ isBusy: true });
    try {
      const { needsVerification } = await backend().auth.signUp(email, password);
      if (needsVerification) return 'we can’t finish sign-up yet — email confirmation is still on.';
      await hydrateSignedIn(set);
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : 'something went wrong.';
    } finally {
      set({ isBusy: false });
    }
  },

  signOut: async () => {
    await backend().auth.signOut();
    set({ status: 'signedOut', me: null });
  },

  deleteAccount: async () => {
    const failure = await attempt(() => backend().auth.deleteAccount());
    if (failure) return failure;
    set({ status: 'signedOut', me: null });
    return null;
  },

  saveProfile: async (draft) => {
    const me = await backend().profiles.updateMe(draft);
    set({ me });
  },

  toggleSetting: async (key) => {
    const settings = { ...get().settings, [key]: !get().settings[key] };
    set({ settings });
    await backend().settings.save(settings);
  },
}));
