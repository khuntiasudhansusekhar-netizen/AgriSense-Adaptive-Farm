/** Response payload returned by FastAPI GET /api/v1/health. */
export interface HealthResponse {
  status: string;
  service: string;
  version: string;
  environment: string;
  default_currency: string;
  iot_simulator_mode: boolean;
  physical_pump_automation_enabled: boolean;
  auto_irrigation_enabled: boolean;
  regulated_inputs_enabled: boolean;
  timestamp_utc: string;
}

/** Standard error envelope returned by the AgriSense FastAPI backend. */
export interface ApiErrorEnvelope {
  error: {
    code: string;
    message: string;
    details?: unknown;
    request_id?: string;
  };
}

/** Normalized client error preserving backend code, safe details, and X-Request-ID. */
export interface ApiClientError extends Error {
  status?: number;
  code: string;
  details?: string[];
  requestId?: string;
}

export interface HealthResult {
  data: HealthResponse;
  requestId?: string;
}
