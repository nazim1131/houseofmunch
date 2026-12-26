import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { OwnerSessionView } from "@/types/api";
import {
  ApiError,
  configureApiAuthHandlers,
  performSingleFlightRefresh,
} from "@/services/api-client";
import { authApi } from "@/services/auth-api";
import {
  syncDevicePushTokenOnAuth,
  unregisterDevicePushTokenOnLogout,
} from "@/services/push-service";
import { queryClient } from "@/services/query-client";
import { secureStorage } from "@/services/secure-storage";
import {
  connectRealtimeSocket,
  disconnectRealtimeSocket,
  setRealtimeAuthErrorListener,
  updateRealtimeSocketToken,
} from "@/services/socket-client";
import { classifyRestoreFailure } from "@/utils/auth-recovery";

export type AuthStatus = "restoring" | "authenticated" | "offline" | "unauthenticated";

interface AuthContextValue {
  status: AuthStatus;
  session: OwnerSessionView | null;
  offlineMessage: string | null;
  login: (email: string, password: string) => Promise<OwnerSessionView>;
  logout: () => Promise<void>;
  restoreSession: () => Promise<void>;
  updateSession: (next: OwnerSessionView) => void;
  clearSessionAfterPasswordChange: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>("restoring");
  const [session, setSession] = useState<OwnerSessionView | null>(null);
  const [offlineMessage, setOfflineMessage] = useState<string | null>(null);

  const clearLocalAuthState = useCallback(async () => {
    disconnectRealtimeSocket();
    await secureStorage.clearSessionTokens();
    queryClient.clear();
    setSession(null);
    setOfflineMessage(null);
    setStatus("unauthenticated");
  }, []);

  const performRestoreSession = useCallback(async () => {
    try {
      const storedAccess = await secureStorage.getAccessToken();
      const storedRefresh = await secureStorage.getRefreshToken();

      if (!storedAccess && !storedRefresh) {
        setSession(null);
        setStatus("unauthenticated");
        return;
      }

      if (storedAccess) {
        try {
          const verifiedSession = await authApi.getMe(storedAccess);
          if (verifiedSession.role !== "admin") {
            await clearLocalAuthState();
            return;
          }
          setSession(verifiedSession);
          setOfflineMessage(null);
          setStatus("authenticated");
          await connectRealtimeSocket(storedAccess);
          void syncDevicePushTokenOnAuth();
          return;
        } catch (err) {
          if (err instanceof ApiError) {
            const outcome = classifyRestoreFailure(err);
            if (outcome === "offline") {
              // Preserve SecureStore credentials during transient network/5xx outage.
              setOfflineMessage(
                err.message || "Unable to reach the House of Munch server. Check your connection.",
              );
              setStatus("offline");
              return;
            }
            if (outcome === "forbidden") {
              setSession(null);
              setStatus("unauthenticated");
              return;
            }
          }
          // Only HTTP 401 falls through to single-flight refresh token exchange.
        }
      }

      const { accessToken, shouldExpireSession } = await performSingleFlightRefresh();
      if (!accessToken) {
        if (!shouldExpireSession) {
          setOfflineMessage("Unable to reach the House of Munch server. Check your connection.");
          setStatus("offline");
        }
        return;
      }

      const verifiedAfterRefresh = await authApi.getMe(accessToken);
      if (verifiedAfterRefresh.role !== "admin") {
        await clearLocalAuthState();
        return;
      }
      setSession(verifiedAfterRefresh);
      setOfflineMessage(null);
      setStatus("authenticated");
      await connectRealtimeSocket(accessToken);
      void syncDevicePushTokenOnAuth();
    } catch (err) {
      if (err instanceof ApiError) {
        const outcome = classifyRestoreFailure(err);
        if (outcome === "unauthorized") {
          await clearLocalAuthState();
          return;
        }
        if (outcome === "forbidden") {
          setSession(null);
          setStatus("unauthenticated");
          return;
        }
        setOfflineMessage(
          err.message || "Unable to reach the House of Munch server. Check your connection.",
        );
        setStatus("offline");
        return;
      }
      setOfflineMessage("Unable to reach the House of Munch server. Check your connection.");
      setStatus("offline");
    }
  }, [clearLocalAuthState]);

  const restoreSession = useCallback(async () => {
    setStatus("restoring");
    setOfflineMessage(null);
    await performRestoreSession();
  }, [performRestoreSession]);

  useEffect(() => {
    configureApiAuthHandlers({
      refresh: async (refreshToken) => {
        const res = await authApi.refreshMobile(refreshToken);
        return {
          accessToken: res.accessToken,
          refreshToken: res.refreshToken,
          session: res.session,
        };
      },
      onTokensRotated: (nextAccessToken, nextSession) => {
        setSession(nextSession);
        setOfflineMessage(null);
        setStatus("authenticated");
        updateRealtimeSocketToken(nextAccessToken);
      },
      onSessionExpired: async () => {
        await clearLocalAuthState();
      },
    });

    setRealtimeAuthErrorListener(() => {
      void performSingleFlightRefresh();
    });

    const restoreTimer = setTimeout(() => {
      void performRestoreSession();
    }, 0);

    return () => {
      clearTimeout(restoreTimer);
      setRealtimeAuthErrorListener(null);
      configureApiAuthHandlers(null);
      disconnectRealtimeSocket();
    };
  }, [clearLocalAuthState, performRestoreSession]);

  const login = useCallback(async (email: string, password: string) => {
    const result = await authApi.loginOwnerMobile(email, password);
    if (result.session.role !== "admin") {
      throw new ApiError("Owner mobile access is restricted to the Owner Admin.", {
        status: 403,
      });
    }
    await secureStorage.saveSessionTokens(result.accessToken, result.refreshToken);
    setSession(result.session);
    setOfflineMessage(null);
    setStatus("authenticated");
    await connectRealtimeSocket(result.accessToken);
    void syncDevicePushTokenOnAuth();
    return result.session;
  }, []);

  const logout = useCallback(async () => {
    const [storedRefresh, storedAccess] = await Promise.all([
      secureStorage.getRefreshToken(),
      secureStorage.getAccessToken(),
    ]);
    await unregisterDevicePushTokenOnLogout();
    await clearLocalAuthState();
    await authApi.logoutMobile(storedRefresh, storedAccess);
  }, [clearLocalAuthState]);

  const updateSession = useCallback((next: OwnerSessionView) => {
    setSession(next);
  }, []);

  const clearSessionAfterPasswordChange = useCallback(async () => {
    await clearLocalAuthState();
  }, [clearLocalAuthState]);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      session,
      offlineMessage,
      login,
      logout,
      restoreSession,
      updateSession,
      clearSessionAfterPasswordChange,
    }),
    [
      status,
      session,
      offlineMessage,
      login,
      logout,
      restoreSession,
      updateSession,
      clearSessionAfterPasswordChange,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside <AuthProvider>.");
  }
  return ctx;
}
