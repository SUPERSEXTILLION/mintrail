import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { api, ApiError } from "../lib/api";
import type { AuthConfig, UserProfile } from "../lib/types";

type SessionState = {
  authConfig: AuthConfig | null;
  me: UserProfile | null;
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
  logout: () => Promise<void>;
};

const SessionContext = createContext<SessionState>({
  authConfig: null,
  me: null,
  loading: true,
  error: null,
  reload: async () => {},
  logout: async () => {},
});

export function SessionProvider({ children }: { children: ReactNode }) {
  const [authConfig, setAuthConfig] = useState<AuthConfig | null>(null);
  const [me, setMe] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const cfg = await api<AuthConfig>("/api/v1/auth/config");
      setAuthConfig(cfg);
      try {
        const user = await api<UserProfile>("/api/v1/auth/me");
        setMe(user);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          setMe(null);
        } else {
          setError(err instanceof Error ? err.message : "Failed to verify session");
          setMe(null);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to reach Mintrail backend");
      setMe(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const logout = useCallback(async () => {
    await api("/api/v1/auth/logout", { method: "POST" });
    setMe(null);
  }, []);

  return (
    <SessionContext.Provider value={{ authConfig, me, loading, error, reload, logout }}>
      {children}
    </SessionContext.Provider>
  );
}

export function useSession() {
  return useContext(SessionContext);
}
