import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { apiClient } from "@/services/apiClient";
import type { ApiClientError } from "@/types/api";
import type {
  FarmCreateRequest,
  FarmListResponse,
  FarmResponse,
  FarmUpdateRequest,
  ListFarmsParams,
  PlotCreateRequest,
  PlotResponse,
  PlotUpdateRequest,
} from "@/types/farm";

export const farmKeys = {
  all: (userId: string) => ["farms", userId] as const,
  lists: (userId: string) => ["farms", userId, "list"] as const,
  list: (userId: string, page: number, pageSize: number, includeArchived: boolean) =>
    ["farms", userId, "list", { page, pageSize, includeArchived }] as const,
  detail: (userId: string, farmId: string) =>
    ["farms", userId, "detail", farmId] as const,
  plotsAll: (userId: string, farmId: string) =>
    ["farms", userId, "plots", farmId] as const,
  plots: (userId: string, farmId: string, includeArchived: boolean) =>
    ["farms", userId, "plots", farmId, { includeArchived }] as const,
};

export async function listFarms({
  page = 1,
  pageSize = 20,
  includeArchived = false,
}: ListFarmsParams = {}): Promise<FarmListResponse> {
  const response = await apiClient.get<FarmListResponse>("/farms", {
    params: {
      page,
      page_size: pageSize,
      include_archived: includeArchived,
    },
  });
  return response.data;
}

export async function getFarm(farmId: string): Promise<FarmResponse> {
  const response = await apiClient.get<FarmResponse>(`/farms/${farmId}`);
  return response.data;
}

export async function createFarm(
  payload: FarmCreateRequest,
): Promise<FarmResponse> {
  const response = await apiClient.post<FarmResponse>("/farms", payload);
  return response.data;
}

export async function updateFarm(
  farmId: string,
  payload: FarmUpdateRequest,
): Promise<FarmResponse> {
  const response = await apiClient.patch<FarmResponse>(
    `/farms/${farmId}`,
    payload,
  );
  return response.data;
}

export async function archiveFarm(farmId: string): Promise<FarmResponse> {
  const response = await apiClient.delete<FarmResponse>(`/farms/${farmId}`);
  return response.data;
}

export async function listPlots(
  farmId: string,
  includeArchived = false,
): Promise<PlotResponse[]> {
  const response = await apiClient.get<PlotResponse[]>(
    `/farms/${farmId}/plots`,
    {
      params: { include_archived: includeArchived },
    },
  );
  return response.data;
}

export async function createPlot(
  farmId: string,
  payload: PlotCreateRequest,
): Promise<PlotResponse> {
  const response = await apiClient.post<PlotResponse>(
    `/farms/${farmId}/plots`,
    payload,
  );
  return response.data;
}

export async function updatePlot(
  farmId: string,
  plotId: string,
  payload: PlotUpdateRequest,
): Promise<PlotResponse> {
  const response = await apiClient.patch<PlotResponse>(
    `/farms/${farmId}/plots/${plotId}`,
    payload,
  );
  return response.data;
}

export async function archivePlot(
  farmId: string,
  plotId: string,
): Promise<PlotResponse> {
  const response = await apiClient.delete<PlotResponse>(
    `/farms/${farmId}/plots/${plotId}`,
  );
  return response.data;
}

// ---------------------------------------------------------------------------
// TanStack Query hooks (strictly scoped by authenticated userId)
// ---------------------------------------------------------------------------

export function useFarmsQuery(
  userId: string | undefined,
  page: number,
  pageSize: number,
  includeArchived: boolean,
) {
  return useQuery<FarmListResponse, ApiClientError>({
    queryKey: farmKeys.list(userId ?? "anonymous", page, pageSize, includeArchived),
    queryFn: () => listFarms({ page, pageSize, includeArchived }),
    enabled: Boolean(userId),
    staleTime: 15_000,
  });
}

export function useFarmDetailQuery(
  userId: string | undefined,
  farmId: string | undefined,
) {
  return useQuery<FarmResponse, ApiClientError>({
    queryKey: farmKeys.detail(userId ?? "anonymous", farmId ?? ""),
    queryFn: () => getFarm(farmId!),
    enabled: Boolean(userId && farmId),
    staleTime: 15_000,
  });
}

export function useFarmPlotsQuery(
  userId: string | undefined,
  farmId: string | undefined,
  includeArchived: boolean,
) {
  return useQuery<PlotResponse[], ApiClientError>({
    queryKey: farmKeys.plots(userId ?? "anonymous", farmId ?? "", includeArchived),
    queryFn: () => listPlots(farmId!, includeArchived),
    enabled: Boolean(userId && farmId),
    staleTime: 15_000,
  });
}

export function useCreateFarmMutation(userId: string) {
  const queryClient = useQueryClient();
  return useMutation<FarmResponse, ApiClientError, FarmCreateRequest>({
    mutationFn: createFarm,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: farmKeys.lists(userId) });
    },
  });
}

export function useUpdateFarmMutation(userId: string) {
  const queryClient = useQueryClient();
  return useMutation<
    FarmResponse,
    ApiClientError,
    { farmId: string; payload: FarmUpdateRequest }
  >({
    mutationFn: ({ farmId, payload }) => updateFarm(farmId, payload),
    onSuccess: (_data, { farmId }) => {
      queryClient.invalidateQueries({ queryKey: farmKeys.lists(userId) });
      queryClient.invalidateQueries({ queryKey: farmKeys.detail(userId, farmId) });
      queryClient.invalidateQueries({ queryKey: farmKeys.plotsAll(userId, farmId) });
    },
  });
}

export function useArchiveFarmMutation(userId: string) {
  const queryClient = useQueryClient();
  return useMutation<FarmResponse, ApiClientError, string>({
    mutationFn: archiveFarm,
    onSuccess: (_data, farmId) => {
      queryClient.invalidateQueries({ queryKey: farmKeys.lists(userId) });
      queryClient.invalidateQueries({ queryKey: farmKeys.detail(userId, farmId) });
      queryClient.invalidateQueries({ queryKey: farmKeys.plotsAll(userId, farmId) });
    },
  });
}

export function useCreatePlotMutation(userId: string, farmId: string) {
  const queryClient = useQueryClient();
  return useMutation<PlotResponse, ApiClientError, PlotCreateRequest>({
    mutationFn: (payload) => createPlot(farmId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: farmKeys.plotsAll(userId, farmId) });
    },
  });
}

export function useUpdatePlotMutation(userId: string, farmId: string) {
  const queryClient = useQueryClient();
  return useMutation<
    PlotResponse,
    ApiClientError,
    { plotId: string; payload: PlotUpdateRequest }
  >({
    mutationFn: ({ plotId, payload }) => updatePlot(farmId, plotId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: farmKeys.plotsAll(userId, farmId) });
    },
  });
}

export function useArchivePlotMutation(userId: string, farmId: string) {
  const queryClient = useQueryClient();
  return useMutation<PlotResponse, ApiClientError, string>({
    mutationFn: (plotId) => archivePlot(farmId, plotId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: farmKeys.plotsAll(userId, farmId) });
    },
  });
}
