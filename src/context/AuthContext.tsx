import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { apiRequest } from '../services/api';
import { AdminProfile, OrderRecord, UserProfile } from '../types';

interface AuthContextValue {
  user: UserProfile | null;
  userToken: string | null;
  admin: AdminProfile | null;
  adminToken: string | null;
  setCustomerSession: (token: string, user: UserProfile) => void;
  updateCustomerProfileState: (user: UserProfile) => void;
  logoutCustomer: () => void;
  setAdminSession: (token: string, admin: AdminProfile) => void;
  logoutAdmin: () => void;
  refreshCustomer: () => Promise<void>;
  refreshAdmin: () => Promise<boolean>;
  subscribeOrderUpdates: (handler: (order: OrderRecord) => void) => () => void;
  subscribeAdminUpdates: (handlers: {
    onOrderCreated?: (order: OrderRecord) => void;
    onOrderUpdated?: (order: OrderRecord) => void;
    onInventoryUpdated?: () => void;
  }) => () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const CUSTOMER_TOKEN_KEY = 'pizzanova_customer_token';
const CUSTOMER_PROFILE_KEY = 'pizzanova_customer_profile';
const ADMIN_TOKEN_KEY = 'pizzanova_admin_token';
const ADMIN_PROFILE_KEY = 'pizzanova_admin_profile';

function readStoredString(key: string): string | null {
  try {
    const val = localStorage.getItem(key);
    return val && val.trim() ? val : null;
  } catch {
    return null;
  }
}

function readStoredJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeStoredString(key: string, value: string | null): void {
  try {
    if (value) {
      localStorage.setItem(key, value);
    } else {
      localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage quota / restricted storage errors
  }
}

function writeStoredJson(key: string, value: unknown | null): void {
  try {
    if (value) {
      localStorage.setItem(key, JSON.stringify(value));
    } else {
      localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage quota / restricted storage errors
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(() => {
    const token = readStoredString(CUSTOMER_TOKEN_KEY);
    return token ? readStoredJson<UserProfile>(CUSTOMER_PROFILE_KEY) : null;
  });
  const [userToken, setUserToken] = useState<string | null>(() =>
    readStoredString(CUSTOMER_TOKEN_KEY)
  );
  const [admin, setAdmin] = useState<AdminProfile | null>(() => {
    const token = readStoredString(ADMIN_TOKEN_KEY);
    return token ? readStoredJson<AdminProfile>(ADMIN_PROFILE_KEY) : null;
  });
  const [adminToken, setAdminToken] = useState<string | null>(() =>
    readStoredString(ADMIN_TOKEN_KEY)
  );

  const [customerSocket, setCustomerSocket] = useState<Socket | null>(null);
  const [adminSocket, setAdminSocket] = useState<Socket | null>(null);

  useEffect(() => {
    if (!userToken) {
      setCustomerSocket(null);
      return;
    }
    const socket = io({
      auth: { token: userToken },
      transports: ['websocket', 'polling'],
    });
    setCustomerSocket(socket);
    return () => {
      socket.disconnect();
      setCustomerSocket((prev) => (prev === socket ? null : prev));
    };
  }, [userToken]);

  useEffect(() => {
    if (!adminToken) {
      setAdminSocket(null);
      return;
    }
    const socket = io({
      auth: { token: adminToken },
      transports: ['websocket', 'polling'],
    });
    setAdminSocket(socket);
    return () => {
      socket.disconnect();
      setAdminSocket((prev) => (prev === socket ? null : prev));
    };
  }, [adminToken]);

  const setCustomerSession = useCallback((token: string, profile: UserProfile) => {
    writeStoredString(CUSTOMER_TOKEN_KEY, token);
    writeStoredJson(CUSTOMER_PROFILE_KEY, profile);
    setUserToken(token);
    setUser(profile);
  }, []);

  const updateCustomerProfileState = useCallback((profile: UserProfile) => {
    writeStoredJson(CUSTOMER_PROFILE_KEY, profile);
    setUser(profile);
  }, []);

  const logoutCustomer = useCallback(() => {
    writeStoredString(CUSTOMER_TOKEN_KEY, null);
    writeStoredJson(CUSTOMER_PROFILE_KEY, null);
    setUserToken(null);
    setUser(null);
  }, []);

  const setAdminSession = useCallback((token: string, profile: AdminProfile) => {
    writeStoredString(ADMIN_TOKEN_KEY, token);
    writeStoredJson(ADMIN_PROFILE_KEY, profile);
    setAdminToken(token);
    setAdmin(profile);
  }, []);

  const logoutAdmin = useCallback(() => {
    writeStoredString(ADMIN_TOKEN_KEY, null);
    writeStoredJson(ADMIN_PROFILE_KEY, null);
    setAdminToken(null);
    setAdmin(null);
  }, []);

  const refreshCustomer = useCallback(async () => {
    if (!userToken) return;
    try {
      const data = await apiRequest<{ user: UserProfile }>('/api/auth/me', { token: userToken });
      if (data?.user?.id) {
        writeStoredJson(CUSTOMER_PROFILE_KEY, data.user);
        setUser(data.user);
      }
    } catch {
      writeStoredString(CUSTOMER_TOKEN_KEY, null);
      writeStoredJson(CUSTOMER_PROFILE_KEY, null);
      setUserToken(null);
      setUser(null);
    }
  }, [userToken]);

  const refreshAdmin = useCallback(async (): Promise<boolean> => {
    if (!adminToken) return false;
    try {
      const data = await apiRequest<{ admin: AdminProfile }>('/api/admin/me', { token: adminToken });
      if (data?.admin?.role === 'admin') {
        writeStoredJson(ADMIN_PROFILE_KEY, data.admin);
        setAdmin(data.admin);
        return true;
      }
      writeStoredString(ADMIN_TOKEN_KEY, null);
      writeStoredJson(ADMIN_PROFILE_KEY, null);
      setAdminToken(null);
      setAdmin(null);
      return false;
    } catch {
      writeStoredString(ADMIN_TOKEN_KEY, null);
      writeStoredJson(ADMIN_PROFILE_KEY, null);
      setAdminToken(null);
      setAdmin(null);
      return false;
    }
  }, [adminToken]);

  useEffect(() => {
    if (!userToken) return;
    let cancelled = false;
    apiRequest<{ user: UserProfile }>('/api/auth/me', { token: userToken })
      .then((data) => {
        if (!cancelled && data?.user?.id) {
          writeStoredJson(CUSTOMER_PROFILE_KEY, data.user);
          setUser(data.user);
        }
      })
      .catch(() => {
        if (!cancelled) {
          writeStoredString(CUSTOMER_TOKEN_KEY, null);
          writeStoredJson(CUSTOMER_PROFILE_KEY, null);
          setUserToken(null);
          setUser(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [userToken]);

  useEffect(() => {
    if (!adminToken) return;
    let cancelled = false;
    apiRequest<{ admin: AdminProfile }>('/api/admin/me', { token: adminToken })
      .then((data) => {
        if (!cancelled && data?.admin?.role === 'admin') {
          writeStoredJson(ADMIN_PROFILE_KEY, data.admin);
          setAdmin(data.admin);
        } else if (!cancelled) {
          writeStoredString(ADMIN_TOKEN_KEY, null);
          writeStoredJson(ADMIN_PROFILE_KEY, null);
          setAdminToken(null);
          setAdmin(null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          writeStoredString(ADMIN_TOKEN_KEY, null);
          writeStoredJson(ADMIN_PROFILE_KEY, null);
          setAdminToken(null);
          setAdmin(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [adminToken]);

  const subscribeOrderUpdates = useCallback(
    (handler: (order: OrderRecord) => void) => {
      if (!customerSocket) return () => {};
      customerSocket.on('order:created', handler);
      customerSocket.on('order:statusUpdated', handler);
      return () => {
        customerSocket.off('order:created', handler);
        customerSocket.off('order:statusUpdated', handler);
      };
    },
    [customerSocket]
  );

  const subscribeAdminUpdates = useCallback(
    (handlers: {
      onOrderCreated?: (order: OrderRecord) => void;
      onOrderUpdated?: (order: OrderRecord) => void;
      onInventoryUpdated?: () => void;
    }) => {
      if (!adminSocket) return () => {};
      if (handlers.onOrderCreated) adminSocket.on('order:created', handlers.onOrderCreated);
      if (handlers.onOrderUpdated) adminSocket.on('order:statusUpdated', handlers.onOrderUpdated);
      if (handlers.onInventoryUpdated) {
        adminSocket.on('inventory:updated', handlers.onInventoryUpdated);
      }
      return () => {
        if (handlers.onOrderCreated) adminSocket.off('order:created', handlers.onOrderCreated);
        if (handlers.onOrderUpdated) adminSocket.off('order:statusUpdated', handlers.onOrderUpdated);
        if (handlers.onInventoryUpdated) {
          adminSocket.off('inventory:updated', handlers.onInventoryUpdated);
        }
      };
    },
    [adminSocket]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        userToken,
        admin,
        adminToken,
        setCustomerSession,
        updateCustomerProfileState,
        logoutCustomer,
        setAdminSession,
        logoutAdmin,
        refreshCustomer,
        refreshAdmin,
        subscribeOrderUpdates,
        subscribeAdminUpdates,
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
