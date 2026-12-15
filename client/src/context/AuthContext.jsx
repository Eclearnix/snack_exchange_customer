import { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import { TOKEN_STORAGE_KEY } from '../services/api';
import {
  getCurrentUser,
  loginUser,
  loginWithGoogleToken,
  registerCustomer,
  verifyCounterPin,
} from '../services/auth.service';

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_STORAGE_KEY));
  const [loading, setLoading] = useState(Boolean(localStorage.getItem(TOKEN_STORAGE_KEY)));
  const [counterPinRequired, setCounterPinRequired] = useState(false);

  const persistSession = useCallback((nextToken, nextUser, pinRequired = false) => {
    localStorage.setItem(TOKEN_STORAGE_KEY, nextToken);
    setToken(nextToken);
    setUser(nextUser);
    setCounterPinRequired(Boolean(pinRequired));
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    setToken(null);
    setUser(null);
    setCounterPinRequired(false);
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
      setCounterPinRequired(Boolean(response.data.counterPinRequired));
    } catch (err) {
      if (err?.status === 401 || err?.status === 403) {
        logout();
      }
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
      const { token: accessToken, user: loggedInUser, counterPinRequired: pinReq } = response.data;
      if (loggedInUser?.role !== 'customer') {
        throw new Error(
          'This portal is for Customers only. Please use the Shop Owner or Admin application for your account.'
        );
      }
      persistSession(accessToken, loggedInUser, pinReq);
      return loggedInUser;
    },
    [persistSession]
  );

  const register = useCallback(
    async (payload) => {
      const response = await registerCustomer(payload);
      const { token: accessToken, user: registeredUser, counterPinRequired: pinReq } = response.data;
      persistSession(accessToken, registeredUser, pinReq);
      return registeredUser;
    },
    [persistSession]
  );

  const loginWithGoogle = useCallback(
    async (tokenPayload) => {
      const response = await loginWithGoogleToken(tokenPayload);
      const { token: accessToken, user: loggedInUser, counterPinRequired: pinReq } = response.data;
      if (loggedInUser?.role !== 'customer') {
        throw new Error(
          'This portal is for Customers only. Please use the Shop Owner or Admin application for your account.'
        );
      }
      persistSession(accessToken, loggedInUser, pinReq);
      return loggedInUser;
    },
    [persistSession]
  );

  const verifyCounterPinCode = useCallback(
    async (pin) => {
      const response = await verifyCounterPin(pin);
      const { token: nextToken, user: nextUser } = response.data;
      persistSession(nextToken, nextUser || user, false);
      return nextUser || user;
    },
    [persistSession, user]
  );

  const updateLocalUser = useCallback((nextUser) => {
    setUser(nextUser);
  }, []);

  const value = useMemo(
    () => ({
      user,
      token,
      loading,
      counterPinRequired,
      isAuthenticated: Boolean(user && token && user.role === 'customer'),
      login,
      loginWithGoogle,
      register,
      logout,
      verifyCounterPinCode,
      refreshUser: hydrateSession,
      updateLocalUser,
    }),
    [
      user,
      token,
      loading,
      counterPinRequired,
      login,
      loginWithGoogle,
      register,
      logout,
      verifyCounterPinCode,
      hydrateSession,
      updateLocalUser,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
