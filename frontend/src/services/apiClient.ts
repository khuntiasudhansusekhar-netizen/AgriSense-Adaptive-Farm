import axios, {
  AxiosError,
  AxiosHeaders,
  type AxiosRequestConfig,
  type InternalAxiosRequestConfig,
} from "axios";

import {
  getAccessToken,
  getRefreshToken,
  getSessionGeneration,
  notifySessionExpired,
  setTokens,
} from "@/services/tokenStore";
import type { ApiClientError, ApiErrorEnvelope } from "@/types/api";
import type { TokenResponse } from "@/types/auth";

declare module "axios" {
  export interface AxiosRequestConfig {
    /** Internal guard preventing infinite refresh loops. */
    _retried?: boolean;
    /** Skip automatic 401 token refresh (e.g., login, register, refresh, logout). */
    _skipAuthRefresh?: boolean;
    /** Skip attaching Bearer token (e.g., public auth endpoints). */
    _skipAuthHeader?: boolean;
  }
}

const DEFAULT_API_BASE_URL = "http://127.0.0.1:8000/api/v1";

/** Base URL configured via VITE_API_BASE_URL (no trailing slash). */
export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL?.trim() || DEFAULT_API_BASE_URL
).replace(/\/+$/, "");

const API_BASE_PATHNAME = (() => {
  try {
    return new URL(API_BASE_URL).pathname.replace(/\/+$/, "");
  } catch {
    return "";
  }
})();

/** Shared Axios client for all FastAPI /api/v1 requests. */
export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10_000,
  headers: {
    Accept: "application/json",
    "Content-Type": "application/json",
  },
});

const AUTH_EXEMPT_PATHS = [
  "/auth/login",
  "/auth/register",
  "/auth/refresh",
  "/auth/logout",
] as const;

function extractPathname(url?: string): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url, API_BASE_URL);
    return parsed.pathname.replace(/\/+$/, "") || "/";
  } catch {
    const withoutFragment = url.split("#", 1)[0];
    const withoutQuery = withoutFragment.split("?", 1)[0];
    return withoutQuery.replace(/\/+$/, "") || "/";
  }
}

function matchesApiPath(url: string | undefined, targetPath: string): boolean {
  const pathname = extractPathname(url);
  if (!pathname) return false;
  if (pathname === targetPath) return true;
  if (API_BASE_PATHNAME && pathname === `${API_BASE_PATHNAME}${targetPath}`) {
    return true;
  }
  return false;
}

function isAuthExemptPath(url?: string): boolean {
  return AUTH_EXEMPT_PATHS.some((path) => matchesApiPath(url, path));
}

function isLogoutPath(url?: string): boolean {
  return matchesApiPath(url, "/auth/logout");
}

/**
 * Extract safe, human-readable 422 validation messages without ever reading
 * or surfacing raw `input` or `ctx` values (prevents leaking passwords/secrets).
 */
function extractSafeValidationDetails(rawDetails: unknown): string[] | undefined {
  if (!Array.isArray(rawDetails)) return undefined;
  const messages: string[] = [];

  for (const item of rawDetails) {
    if (!item || typeof item !== "object") continue;
    const record = item as { loc?: unknown; msg?: unknown };
    if (typeof record.msg !== "string" || !record.msg.trim()) continue;

    const locParts = Array.isArray(record.loc)
      ? record.loc
          .filter((part) => typeof part === "string" || typeof part === "number")
          .filter((part) => part !== "body")
          .map(String)
      : [];
    const fieldLabel = locParts.length > 0 ? locParts.join(".") : "";
    messages.push(
      fieldLabel ? `${fieldLabel}: ${record.msg.trim()}` : record.msg.trim(),
    );
  }

  return messages.length > 0 ? messages : undefined;
}

function toApiClientError(err: AxiosError<ApiErrorEnvelope>): ApiClientError {
  const headerReqId = err.response?.headers?.["x-request-id"];
  const envelope = err.response?.data?.error;
  const requestId =
    envelope?.request_id ||
    (typeof headerReqId === "string" ? headerReqId : undefined);

  if (!err.response) {
    const networkErr = new Error(
      "Cannot reach the FastAPI backend. Verify the server is running and CORS allows this origin.",
    ) as ApiClientError;
    networkErr.name = "ApiClientError";
    networkErr.code = "NETWORK_ERROR";
    networkErr.requestId = requestId;
    return networkErr;
  }

  const httpErr = new Error(
    envelope?.message || `Backend returned HTTP ${err.response.status}.`,
  ) as ApiClientError;
  httpErr.name = "ApiClientError";
  httpErr.status = err.response.status;
  httpErr.code = envelope?.code || `HTTP_${err.response.status}`;
  httpErr.requestId = requestId;
  if (err.response.status === 422) {
    httpErr.details = extractSafeValidationDetails(envelope?.details);
  }
  return httpErr;
}

/** Single-flight promise shared by concurrent 401 responses to avoid replay revocation. */
let refreshInFlight: Promise<string> | null = null;

async function performSingleFlightRefresh(): Promise<string> {
  if (refreshInFlight) {
    return refreshInFlight;
  }

  const currentRefreshToken = getRefreshToken();
  if (!currentRefreshToken) {
    notifySessionExpired();
    const missingErr = new Error("Session expired. Please sign in again.") as ApiClientError;
    missingErr.name = "ApiClientError";
    missingErr.status = 401;
    missingErr.code = "REFRESH_TOKEN_MISSING";
    throw missingErr;
  }

  const startGeneration = getSessionGeneration();

  refreshInFlight = (async () => {
    try {
      const response = await apiClient.post<TokenResponse>(
        "/auth/refresh",
        { refresh_token: currentRefreshToken },
        { _skipAuthHeader: true, _skipAuthRefresh: true },
      );

      // Ignore stale refresh results if logout or a new login occurred while in flight.
      if (getSessionGeneration() !== startGeneration) {
        const staleErr = new Error("Session ended.") as ApiClientError;
        staleErr.name = "ApiClientError";
        staleErr.status = 401;
        staleErr.code = "SESSION_ENDED";
        throw staleErr;
      }

      const { access_token, refresh_token } = response.data;
      setTokens({ accessToken: access_token, refreshToken: refresh_token });
      return access_token;
    } catch (err) {
      if (getSessionGeneration() === startGeneration) {
        notifySessionExpired();
      }
      throw err;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

apiClient.interceptors.request.use((config) => {
  if (config._skipAuthHeader) {
    return config;
  }
  if (isAuthExemptPath(config.url) && !isLogoutPath(config.url)) {
    return config;
  }

  const token = getAccessToken();
  if (token) {
    const headers = AxiosHeaders.from(config.headers);
    if (!headers.has("Authorization")) {
      headers.set("Authorization", `Bearer ${token}`);
    }
    config.headers = headers;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  async (error: unknown) => {
    if (axios.isAxiosError<ApiErrorEnvelope>(error)) {
      const originalConfig = error.config as InternalAxiosRequestConfig | undefined;
      const shouldAttemptRefresh =
        error.response?.status === 401 &&
        originalConfig !== undefined &&
        !originalConfig._retried &&
        !originalConfig._skipAuthRefresh &&
        !isAuthExemptPath(originalConfig.url) &&
        getRefreshToken() !== null;

      if (shouldAttemptRefresh && originalConfig) {
        try {
          const newAccessToken = await performSingleFlightRefresh();
          const retryHeaders = AxiosHeaders.from(originalConfig.headers);
          retryHeaders.set("Authorization", `Bearer ${newAccessToken}`);
          const retryConfig: AxiosRequestConfig = {
            ...originalConfig,
            _retried: true,
            headers: retryHeaders,
          };
          return await apiClient.request(retryConfig);
        } catch (refreshError) {
          return Promise.reject(refreshError);
        }
      }

      return Promise.reject(toApiClientError(error));
    }

    const fallback = new Error(
      error instanceof Error ? error.message : "Unexpected client error.",
    ) as ApiClientError;
    fallback.name = "ApiClientError";
    fallback.code = "CLIENT_ERROR";
    return Promise.reject(fallback);
  },
);
