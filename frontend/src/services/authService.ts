import { apiClient } from "@/services/apiClient";
import type {
  LoginRequest,
  LogoutRequest,
  LogoutResponse,
  RefreshTokenRequest,
  RegisterRequest,
  TokenResponse,
  UserMeResponse,
  UserPublicResponse,
} from "@/types/auth";

export async function registerUser(
  payload: RegisterRequest,
): Promise<UserPublicResponse> {
  const response = await apiClient.post<UserPublicResponse>(
    "/auth/register",
    payload,
    { _skipAuthHeader: true, _skipAuthRefresh: true },
  );
  return response.data;
}

export async function loginUser(payload: LoginRequest): Promise<TokenResponse> {
  const response = await apiClient.post<TokenResponse>("/auth/login", payload, {
    _skipAuthHeader: true,
    _skipAuthRefresh: true,
  });
  return response.data;
}

export async function refreshSession(
  payload: RefreshTokenRequest,
): Promise<TokenResponse> {
  const response = await apiClient.post<TokenResponse>(
    "/auth/refresh",
    payload,
    { _skipAuthHeader: true, _skipAuthRefresh: true },
  );
  return response.data;
}

export async function logoutUser(
  payload: LogoutRequest,
): Promise<LogoutResponse> {
  const response = await apiClient.post<LogoutResponse>(
    "/auth/logout",
    payload,
    { _skipAuthRefresh: true },
  );
  return response.data;
}

export async function fetchCurrentUser(): Promise<UserMeResponse> {
  const response = await apiClient.get<UserMeResponse>("/users/me");
  return response.data;
}
