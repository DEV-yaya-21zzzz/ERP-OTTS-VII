import React, { createContext, useContext, useEffect, useState } from 'react';
import { api } from '../lib/api';

const TOKEN_KEY = 'erp-otts:auth-token';
const USER_KEY = 'erp-otts:auth-user';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const stored = localStorage.getItem(USER_KEY);
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });
  const [store, setStore] = useState(null);
  const [isSetupCompleted, setIsSetupCompleted] = useState(true);
  const [loading, setLoading] = useState(true);
  const [shutterPhase, setShutterPhase] = useState('idle'); // 'idle' | 'closing' | 'hold' | 'opening'
  const [shutterMode, setShutterMode] = useState('login'); // 'login' | 'setup' | 'logout'

  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  const runWithShutter = async (mode, swapFn) => {
    setShutterMode(mode);
    setShutterPhase('closing');
    await wait(430);
    setShutterPhase('hold');
    swapFn();
    await wait(200);
    setShutterPhase('opening');
    await wait(520);
    setShutterPhase('idle');
  };

  const checkStatus = async () => {
    setLoading(true);
    try {
      const status = await api.auth.status();
      setIsSetupCompleted(status.is_setup_completed);
      setStore(status.store);

      const token = localStorage.getItem(TOKEN_KEY);
      if (token && status.is_setup_completed) {
        try {
          const meData = await api.auth.me();
          setUser(meData.user);
          setStore(meData.store);
          localStorage.setItem(USER_KEY, JSON.stringify(meData.user));
        } catch {
          // Token expired or invalid
          localStorage.removeItem(TOKEN_KEY);
          localStorage.removeItem(USER_KEY);
          setUser(null);
        }
      } else if (!status.is_setup_completed) {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(USER_KEY);
        setUser(null);
      }
    } catch (err) {
      console.error('Failed to check auth status:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    checkStatus();
    const onUnauthorized = () => {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
      setUser(null);
    };
    window.addEventListener('erp:unauthorized', onUnauthorized);
    return () => window.removeEventListener('erp:unauthorized', onUnauthorized);
  }, []);

  const login = async (credentials) => {
    const res = await api.auth.login(credentials);
    if (res.success && res.token) {
      await runWithShutter('login', () => {
        localStorage.setItem(TOKEN_KEY, res.token);
        localStorage.setItem(USER_KEY, JSON.stringify(res.user));
        setUser(res.user);
        if (res.store) setStore(res.store);
        window.dispatchEvent(new CustomEvent('erp:auth-ready'));
      });
      return res;
    }
    throw new Error(res.error || 'فشل تسجيل الدخول');
  };

  const setup = async (setupData) => {
    const res = await api.auth.setup(setupData);
    if (res.success && res.token) {
      await runWithShutter('setup', () => {
        localStorage.setItem(TOKEN_KEY, res.token);
        localStorage.setItem(USER_KEY, JSON.stringify(res.user));
        setUser(res.user);
        if (res.store) setStore(res.store);
        setIsSetupCompleted(true);
        window.dispatchEvent(new CustomEvent('erp:auth-ready'));
      });
      return res;
    }
    throw new Error(res.error || 'فشل إعداد النظام');
  };

  const updateStoreState = (nextStore) => {
    if (nextStore) setStore(nextStore);
  };

  const updateUserHasPin = (hasPin) => {
    setUser((prev) => (prev ? { ...prev, has_pin: !!hasPin } : prev));
  };

  const logout = () => {
    if (shutterPhase !== 'idle') return;
    runWithShutter('logout', () => {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
      setUser(null);
    });
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        store,
        isAuthenticated: !!user,
        isSetupCompleted,
        loading,
        shutterPhase,
        shutterMode,
        login,
        setup,
        logout,
        refreshStatus: checkStatus,
        updateStoreState,
        updateUserHasPin,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
}

