/** TypeScript DTOs mirroring FastAPI /api/v1/auth and /api/v1/users/me schemas. */

export type SelfRegisterRole = "farmer" | "vendor" | "buyer";
export type UserRoleName = SelfRegisterRole | "admin";
export type PreferredLanguage = "en" | "hi" | "or";

export interface RegisterRequest {
  full_name: string;
  email?: string | null;
  phone?: string | null;
  password: string;
  roles: SelfRegisterRole[];
  preferred_lang: PreferredLanguage;
  vendor_business_name?: string | null;
}

export interface LoginRequest {
  identifier: string;
  password: string;
}

export interface RefreshTokenRequest {
  refresh_token: string;
}

export interface LogoutRequest {
  refresh_token: string;
}

export interface UserPublicResponse {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  roles: UserRoleName[];
  is_active: boolean;
  email_verified: boolean;
  phone_verified: boolean;
  preferred_lang: string;
  created_at: string;
}

export interface TokenResponse {
  access_token: string;
  refresh_token: string;
  token_type: "bearer";
  expires_in: number;
  user: UserPublicResponse;
}

export interface LogoutResponse {
  message: string;
}

export interface FarmerProfileSummary {
  district: string | null;
  state: string | null;
  primary_crops: string[] | null;
  farming_experience_yrs: number | null;
}

export interface VendorProfileSummary {
  business_name: string;
  gst_number: string | null;
  district: string | null;
  state: string | null;
  verification_status: string;
  latitude: string | null;
  longitude: string | null;
}

export interface BuyerProfileSummary {
  buyer_type: string;
  organization_name: string | null;
}

export interface UserMeResponse {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  roles: UserRoleName[];
  is_active: boolean;
  email_verified: boolean;
  phone_verified: boolean;
  preferred_lang: string;
  created_at: string;
  updated_at: string;
  farmer_profile: FarmerProfileSummary | null;
  vendor_profile: VendorProfileSummary | null;
  buyer_profile: BuyerProfileSummary | null;
}

export interface AuthTokenPair {
  accessToken: string;
  refreshToken: string;
}
