import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api, clearSession, getStoredUser, getToken } from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => getStoredUser());
  const [loading, setLoading] = useState(() => Boolean(getToken()));
  const [consent, setConsent] = useState(null);
  const [profile, setProfile] = useState(null);

  const refreshConsent = useCallback(async () => {
    if (!getToken()) {
      setConsent(null);
      return null;
    }
    try {
      const c = await api.getConsent();
      setConsent(c);
      return c;
    } catch {
      setConsent(null);
      return null;
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!getToken()) {
      setProfile(null);
      return null;
    }
    try {
      const p = await api.getProfile();
      setProfile(p);
      return p;
    } catch {
      setProfile(null);
      return null;
    }
  }, []);

  const syncUser = useCallback(async () => {
    if (!getToken()) {
      setUser(null);
      setProfile(null);
      setLoading(false);
      return;
    }
    try {
      const me = await api.me();
      setUser(me);
      localStorage.setItem('gymmind_user', JSON.stringify(me));
      await Promise.all([refreshConsent(), refreshProfile()]);
    } catch {
      clearSession();
      setUser(null);
      setConsent(null);
      setProfile(null);
    } finally {
      setLoading(false);
    }
  }, [refreshConsent, refreshProfile]);

  useEffect(() => {
    syncUser();
  }, [syncUser]);

  const login = async (email, password) => {
    const res = await api.login(email, password);
    setUser(res.user);
    await Promise.all([refreshConsent(), refreshProfile()]);
    return res;
  };

  const register = async (fullName, email, password) => {
    const res = await api.register(fullName, email, password);
    setUser(res.user);
    await Promise.all([refreshConsent(), refreshProfile()]);
    return res;
  };

  const logout = () => {
    clearSession();
    setUser(null);
    setConsent(null);
    setProfile(null);
  };

  const updateProfile = async (payload) => {
    const updated = await api.updateProfile(payload);
    setProfile(updated);
    return updated;
  };

  const grantConsent = async () => {
    const res = await api.saveConsent({
      health_data: true,
      ai_processing: true,
      terms_version: '1.0',
    });
    setConsent({ ...res, withdrawn_at: null });
    await refreshConsent();
    return res;
  };

  const withdrawConsent = async () => {
    await api.withdrawConsent();
    setConsent({ health_data: false, ai_processing: false, withdrawn_at: new Date().toISOString() });
    await refreshConsent();
  };

  const hasHealthConsent = Boolean(consent?.health_data && !consent?.withdrawn_at);
  const profileCompleted = Boolean(profile?.profile_completed);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        consent,
        profile,
        profileCompleted,
        hasHealthConsent,
        refreshConsent,
        refreshProfile,
        updateProfile,
        grantConsent,
        withdrawConsent,
        login,
        register,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
