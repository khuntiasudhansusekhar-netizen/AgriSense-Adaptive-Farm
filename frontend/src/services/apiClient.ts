import axios, { AxiosError } from "axios";

import type { ApiClientError, ApiErrorEnvelope } from "@/types/api";

const DEFAULT_API_BASE_URL = "http://127.0.0.1:8000/api/v1";

/** Base URL configured via VITE_API_BASE_URL (no trailing slash). */
export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL?.trim() || DEFAULT_API_BASE_URL
).replace(/\/+$/, "");

/** Shared Axios client for all FastAPI /api/v1 requests. */
export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10_000,
  headers: {
    Accept: "application/json",
    "Content-Type": "application/json",
  },
});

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
  return httpErr;
}

apiClient.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (axios.isAxiosError<ApiErrorEnvelope>(error)) {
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
