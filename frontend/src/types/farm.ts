/** TypeScript DTOs mirroring FastAPI /api/v1/farms schemas (Task 4.2). */

export interface FarmResponse {
  id: string;
  owner_id: string;
  name: string;
  total_area_acres: string | null;
  district: string | null;
  state: string | null;
  latitude: string | null;
  longitude: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface FarmListResponse {
  items: FarmResponse[];
  page: number;
  page_size: number;
  total: number;
}

export interface FarmCreateRequest {
  name: string;
  total_area_acres?: string | null;
  district?: string | null;
  state?: string | null;
  latitude?: string | null;
  longitude?: string | null;
}

export interface FarmUpdateRequest {
  name?: string;
  total_area_acres?: string | null;
  district?: string | null;
  state?: string | null;
  latitude?: string | null;
  longitude?: string | null;
  is_active?: boolean;
}

export interface PlotResponse {
  id: string;
  farm_id: string;
  name: string;
  area_acres: string | null;
  soil_type: string | null;
  latitude: string | null;
  longitude: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface PlotCreateRequest {
  name: string;
  area_acres?: string | null;
  soil_type?: string | null;
  latitude?: string | null;
  longitude?: string | null;
}

export interface PlotUpdateRequest {
  name?: string;
  area_acres?: string | null;
  soil_type?: string | null;
  latitude?: string | null;
  longitude?: string | null;
  is_active?: boolean;
}

export interface ListFarmsParams {
  page?: number;
  pageSize?: number;
  includeArchived?: boolean;
}
