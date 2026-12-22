import { useQuery } from "@tanstack/react-query";

import { apiClient } from "@/services/apiClient";
import type { ApiClientError, HealthResponse, HealthResult } from "@/types/api";

export const HEALTH_QUERY_KEY = ["backend", "health"] as const;

/** Fetch live liveness & safety mode flags from GET /api/v1/health. */
export async function fetchHealth(): Promise<HealthResult> {
  const response = await apiClient.get<HealthResponse>("/health");
  const headerReqId = response.headers?.["x-request-id"];
  return {
    data: response.data,
    requestId: typeof headerReqId === "string" ? headerReqId : undefined,
  };
}

/** TanStack Query hook for polling/refreshing backend health status. */
export function useHealthQuery() {
  return useQuery<HealthResult, ApiClientError>({
    queryKey: HEALTH_QUERY_KEY,
    queryFn: fetchHealth,
    refetchOnWindowFocus: false,
    staleTime: 15_000,
  });
}
