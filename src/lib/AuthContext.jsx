import React, { createContext, useState, useContext, useEffect } from 'react';
import { base44 } from '@/api/base44Client';

const AuthContext = createContext();

// Wraps a promise with a timeout — prevents infinite loading if the SDK hangs
function withTimeout(promise, ms = 8000) {
  return Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error('AUTH_TIMEOUT')), ms)
    ),
  ]);
}

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);
  const [isLoadingPublicSettings] = useState(false);
  const [authError, setAuthError] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);

  useEffect(() => {
    checkUserAuth();
  }, []);

  const checkUserAuth = async () => {
    console.log('[Finança] Initializing app...');
    console.log('[Finança] Loading authentication...');
    setIsLoadingAuth(true);
    setAuthError(null);

    try {
      const currentUser = await withTimeout(base44.auth.me(), 8000);
      console.log('[Finança] Loading user... OK');
      setUser(currentUser);
      setIsAuthenticated(true);
      console.log('[Finança] Finished initialization.');
    } catch (error) {
      setIsAuthenticated(false);
      setUser(null);

      const status = error?.status || error?.response?.status;
      const isTimeout = error?.message === 'AUTH_TIMEOUT';

      if (isTimeout) {
        console.error('[Finança] Auth check timed out after 8s. Check network connectivity.');
        // Treat timeout like unauthenticated — redirect to login
        setAuthError({ type: 'auth_required', message: 'Authentication timed out' });
      } else if (status === 401 || status === 403) {
        console.log('[Finança] User not authenticated, redirecting to login.');
        setAuthError({ type: 'auth_required', message: 'Authentication required' });
      } else if (error?.type === 'user_not_registered' || error?.message?.includes('not registered')) {
        console.error('[Finança] User not registered.');
        setAuthError({ type: 'user_not_registered', message: 'User not registered' });
      } else {
        // Any unknown error: don't hang — treat as unauthenticated
        console.error('[Finança] Auth check failed with unknown error:', error?.message || error);
        setAuthError({ type: 'auth_required', message: 'Authentication required' });
      }
    } finally {
      setIsLoadingAuth(false);
      setAuthChecked(true);
    }
  };

  const logout = () => {
    setUser(null);
    setIsAuthenticated(false);
    base44.auth.logout('/login');
  };

  const navigateToLogin = () => {
    base44.auth.redirectToLogin(window.location.href);
  };

  return (
    <AuthContext.Provider value={{
      user,
      isAuthenticated,
      isLoadingAuth,
      isLoadingPublicSettings,
      authError,
      authChecked,
      logout,
      navigateToLogin,
      checkUserAuth,
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};
