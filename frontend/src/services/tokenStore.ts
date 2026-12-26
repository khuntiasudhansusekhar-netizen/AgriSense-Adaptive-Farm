import type { AuthTokenPair } from "@/types/auth";

/**
 * Strict IN-MEMORY token store (Task 3.4 Option A).
 *
 * Security invariants:
 * - Access and refresh tokens NEVER touch localStorage, sessionStorage, cookies, or logs.
 * - Reloading the browser tab clears memory and requires signing in again.
 * - `sessionGeneration` invalidates any in-flight refresh that started before logout/clear.
 */
let accessToken: string | null = null;
let refreshToken: string | null = null;
let sessionGeneration = 0;

type SessionExpiredListener = () => void;
const expiredListeners = new Set<SessionExpiredListener>();

export function getAccessToken(): string | null {
  return accessToken;
}

export function getRefreshToken(): string | null {
  return refreshToken;
}

export function getSessionGeneration(): number {
  return sessionGeneration;
}

export function setTokens(pair: AuthTokenPair): void {
  accessToken = pair.accessToken;
  refreshToken = pair.refreshToken;
}

/**
 * Start a fresh session generation, clearing any prior tokens and invalidating
 * any in-flight refresh or profile request started under an earlier session.
 */
export function beginNewSession(): number {
  accessToken = null;
  refreshToken = null;
  sessionGeneration += 1;
  return sessionGeneration;
}

export function clearTokens(): void {
  accessToken = null;
  refreshToken = null;
  sessionGeneration += 1;
}

export function onSessionExpired(listener: SessionExpiredListener): () => void {
  expiredListeners.add(listener);
  return () => {
    expiredListeners.delete(listener);
  };
}

export function notifySessionExpired(): void {
  clearTokens();
  for (const listener of expiredListeners) {
    listener();
  }
}
