import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Profile } from './types';
import { store } from './store';

interface AuthValue {
  profile: Profile | null;
  loading: boolean;
  refresh: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, fullName: string) => Promise<{ needsVerification: boolean }>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const mounted = useRef(true);

  const refresh = useCallback(async () => {
    const next = await store.loadProfile();
    if (mounted.current) setProfile(next);
  }, []);

  useEffect(() => {
    mounted.current = true;
    (async () => {
      try {
        await refresh();
      } finally {
        if (mounted.current) setLoading(false);
      }
    })();
    const off = store.onAuthChange(() => {
      void refresh();
    });
    return () => {
      mounted.current = false;
      off();
    };
  }, [refresh]);

  const value = useMemo<AuthValue>(
    () => ({
      profile,
      loading,
      refresh,
      async signIn(email, password) {
        await store.signIn(email, password);
        const next = await store.loadProfile();
        setProfile(next);
        if (!next) throw new Error('Signed in, but the profile could not be loaded.');
      },
      async signUp(email, password, fullName) {
        await store.signUp(email, password, fullName);
        const next = await store.loadProfile();
        setProfile(next);
        return { needsVerification: !next };
      },
      async signOut() {
        await store.signOut();
        setProfile(null);
      },
    }),
    [profile, loading, refresh],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
