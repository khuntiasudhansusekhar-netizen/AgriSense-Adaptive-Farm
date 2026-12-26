import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useQueryClient } from "@tanstack/react-query";

import {
  fetchCurrentUser,
  loginUser,
  logoutUser,
  registerUser,
} from "@/services/authService";
import {
  beginNewSession,
  clearTokens,
  getAccessToken,
  getRefreshToken,
  getSessionGeneration,
  onSessionExpired,
  setTokens,
} from "@/services/tokenStore";
import type {
  RegisterRequest,
  UserMeResponse,
  UserPublicResponse,
  UserRoleName,
} from "@/types/auth";

export type AuthStatus = "anonymous" | "loading" | "authenticated";

export interface AuthContextValue {
  status: AuthStatus;
  user: UserMeResponse | null;
  isAuthenticated: boolean;
  login: (identifier: string, password: string) => Promise<UserMeResponse>;
  register: (payload: RegisterRequest) => Promise<UserPublicResponse>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<UserMeResponse>;
  hasRole: (role: UserRoleName) => boolean;
  hasAnyRole: (roles: readonly UserRoleName[]) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export interface AuthProviderProps {
  children: ReactNode;
}

/**
 * In-memory authentication provider (Task 3.4 Option A).
 *
 * Security rules:
 * - Access & refresh tokens live strictly in memory (tokenStore.ts).
 * - Roles are loaded exclusively from GET /api/v1/users/me (never decoded from JWTs).
 * - TanStack Query cache is cleared on login, logout, and expired sessions.
 */
export function AuthProvider({ children }: AuthProviderProps) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<AuthStatus>("anonymous");
  const [user, setUser] = useState<UserMeResponse | null>(null);

  const resetLocalSession = useCallback(() => {
    clearTokens();
    queryClient.clear();
    setUser(null);
    setStatus("anonymous");
  }, [queryClient]);

  useEffect(() => {
    return onSessionExpired(() => {
      queryClient.clear();
      setUser(null);
      setStatus("anonymous");
    });
  }, [queryClient]);

  const login = useCallback(
    async (identifier: string, password: string): Promise<UserMeResponse> => {
      // Invalidate any previous session's in-flight refresh or profile call.
      const loginGen = beginNewSession();
      queryClient.clear();
      setUser(null);
      setStatus("loading");
      try {
        const tokenResponse = await loginUser({ identifier, password });
        if (getSessionGeneration() !== loginGen) {
          throw new Error("Login superseded by another session action.");
        }

        setTokens({
          accessToken: tokenResponse.access_token,
          refreshToken: tokenResponse.refresh_token,
        });

        // Always fetch authoritative live roles & profiles from PostgreSQL via /users/me.
        const profile = await fetchCurrentUser();
        if (getSessionGeneration() !== loginGen) {
          throw new Error("Login superseded by another session action.");
        }

        setUser(profile);
        setStatus("authenticated");
        return profile;
      } catch (err) {
        if (getSessionGeneration() === loginGen) {
          resetLocalSession();
        }
        throw err;
      }
    },
    [queryClient, resetLocalSession],
  );

  const register = useCallback(
    async (payload: RegisterRequest): Promise<UserPublicResponse> => {
      // Register does NOT return tokens or auto-sign in.
      return registerUser(payload);
    },
    [],
  );

  const logout = useCallback(async (): Promise<void> => {
    const rt = getRefreshToken();
    const at = getAccessToken();
    try {
      if (rt && at) {
        await logoutUser({ refresh_token: rt });
      }
    } catch {
      // Even if the access/refresh token is already expired or revoked,
      // always clear local authentication state and cached queries.
    } finally {
      resetLocalSession();
    }
  }, [resetLocalSession]);

  const refreshProfile = useCallback(async (): Promise<UserMeResponse> => {
    const profile = await fetchCurrentUser();
    setUser(profile);
    setStatus("authenticated");
    return profile;
  }, []);

  const hasRole = useCallback(
    (role: UserRoleName): boolean => {
      return user?.roles.includes(role) ?? false;
    },
    [user],
  );

  const hasAnyRole = useCallback(
    (roles: readonly UserRoleName[]): boolean => {
      if (!user) return false;
      return roles.some((role) => user.roles.includes(role));
    },
    [user],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      isAuthenticated: status === "authenticated" && user !== null,
      login,
      register,
      logout,
      refreshProfile,
      hasRole,
      hasAnyRole,
    }),
    [status, user, login, register, logout, refreshProfile, hasRole, hasAnyRole],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside an <AuthProvider>.");
  }
  return ctx;
}
