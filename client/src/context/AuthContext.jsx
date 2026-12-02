import { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import { TOKEN_STORAGE_KEY } from '../services/api';
import {
  getCurrentUser,
  loginUser,
  loginWithGoogleToken,
  registerCustomer,
} from '../services/auth.service';

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_STORAGE_KEY));
  const [loading, setLoading] = useState(Boolean(localStorage.getItem(TOKEN_STORAGE_KEY)));

  const persistSession = useCallback((nextToken, nextUser) => {
    localStorage.setItem(TOKEN_STORAGE_KEY, nextToken);
    setToken(nextToken);
    setUser(nextUser);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    setToken(null);
    setUser(null);
  }, []);

  const hydrateSession = useCallback(async () => {
    const storedToken = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (!storedToken) {
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const response = await getCurrentUser();
      const fetchedUser = response.data.user;
      if (fetchedUser?.role !== 'customer') {
        logout();
        return;
      }
      setUser(fetchedUser);
      setToken(storedToken);
    } catch {
      logout();
    } finally {
      setLoading(false);
    }
  }, [logout]);

  useEffect(() => {
    hydrateSession();
  }, [hydrateSession]);

  const login = useCallback(
    async (credentials) => {
      const response = await loginUser(credentials);
      const { token: accessToken, user: loggedInUser } = response.data;
      if (loggedInUser?.role !== 'customer') {
        throw new Error(
          'This portal is for Customers only. Please use the Shop Owner or Admin application for your account.'
        );
      }
      persistSession(accessToken, loggedInUser);
      return loggedInUser;
    },
    [persistSession]
  );

  const register = useCallback(
    async (payload) => {
      const response = await registerCustomer(payload);
      const { token: accessToken, user: registeredUser } = response.data;
      persistSession(accessToken, registeredUser);
      return registeredUser;
    },
    [persistSession]
  );

  const loginWithGoogle = useCallback(
    async (tokenPayload) => {
      const response = await loginWithGoogleToken(tokenPayload);
      const { token: accessToken, user: loggedInUser } = response.data;
      if (loggedInUser?.role !== 'customer') {
        throw new Error(
          'This portal is for Customers only. Please use the Shop Owner or Admin application for your account.'
        );
      }
      persistSession(accessToken, loggedInUser);
      return loggedInUser;
    },
    [persistSession]
  );

  const updateLocalUser = useCallback((nextUser) => {
    setUser(nextUser);
  }, []);

  const value = useMemo(
    () => ({
      user,
      token,
      loading,
      isAuthenticated: Boolean(user && token && user.role === 'customer'),
      login,
      loginWithGoogle,
      register,
      logout,
      refreshUser: hydrateSession,
      updateLocalUser,
    }),
    [user, token, loading, login, loginWithGoogle, register, logout, hydrateSession, updateLocalUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
