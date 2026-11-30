import { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import { TOKEN_STORAGE_KEY } from '../services/api';
import { getCurrentUser, loginUser, registerCustomer } from '../services/auth.service';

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
      setUser(response.data.user);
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

  const value = useMemo(
    () => ({
      user,
      token,
      loading,
      isAuthenticated: Boolean(user && token),
      login,
      register,
      logout,
      refreshUser: hydrateSession,
    }),
    [user, token, loading, login, register, logout, hydrateSession]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
