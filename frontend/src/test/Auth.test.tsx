import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from "axios";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  resolveDefaultRouteForRoles,
  sanitizeRedirectPath,
  validateRegisterForm,
} from "@/lib/authValidation";
import { appRoutes } from "@/routes/router";
import { apiClient } from "@/services/apiClient";
import {
  clearTokens,
  getAccessToken,
  getRefreshToken,
  notifySessionExpired,
  setTokens,
} from "@/services/tokenStore";
import type { ApiClientError } from "@/types/api";
import type {
  TokenResponse,
  UserMeResponse,
  UserPublicResponse,
  UserRoleName,
} from "@/types/auth";

function makeUserMe(
  roles: UserRoleName[],
  overrides: Partial<UserMeResponse> = {},
): UserMeResponse {
  return {
    id: "11111111-1111-1111-1111-111111111111",
    full_name: "Ramesh Kumar",
    email: "ramesh@example.in",
    phone: "+919876543210",
    roles,
    is_active: true,
    email_verified: false,
    phone_verified: false,
    preferred_lang: "en",
    created_at: "2026-12-26T10:00:00Z",
    updated_at: "2026-12-26T10:00:00Z",
    farmer_profile: roles.includes("farmer")
      ? {
          district: "Cuttack",
          state: "Odisha",
          primary_crops: ["paddy"],
          farming_experience_yrs: 8,
        }
      : null,
    vendor_profile: roles.includes("vendor")
      ? {
          business_name: "Kisan Agri Supplies",
          gst_number: null,
          district: "Cuttack",
          state: "Odisha",
          verification_status: "PENDING",
          latitude: null,
          longitude: null,
        }
      : null,
    buyer_profile: roles.includes("buyer")
      ? {
          buyer_type: "INDIVIDUAL",
          organization_name: null,
        }
      : null,
    ...overrides,
  };
}

function makeTokenResponse(
  roles: UserRoleName[],
  access = "access-tok-1",
  refresh = "refresh-tok-1",
): TokenResponse {
  const user: UserPublicResponse = {
    id: "11111111-1111-1111-1111-111111111111",
    full_name: "Ramesh Kumar",
    email: "ramesh@example.in",
    phone: "+919876543210",
    roles,
    is_active: true,
    email_verified: false,
    phone_verified: false,
    preferred_lang: "en",
    created_at: "2026-12-26T10:00:00Z",
  };
  return {
    access_token: access,
    refresh_token: refresh,
    token_type: "bearer",
    expires_in: 1800,
    user,
  };
}

function makeAxios401(config: InternalAxiosRequestConfig): AxiosError {
  return new AxiosError(
    "Unauthorized",
    "ERR_BAD_REQUEST",
    config,
    {},
    {
      data: {
        error: {
          code: "ACCESS_TOKEN_EXPIRED",
          message: "Access token expired.",
          request_id: "req_401",
        },
      },
      status: 401,
      statusText: "Unauthorized",
      headers: {},
      config,
    },
  );
}

function renderWithQuery(initialEntry: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const router = createMemoryRouter(appRoutes, {
    initialEntries: [initialEntry],
  });
  const utils = render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { ...utils, queryClient, router };
}

describe("AgriSense Frontend Auth (Task 3.4)", () => {
  const originalAdapter = apiClient.defaults.adapter;

  beforeEach(() => {
    vi.restoreAllMocks();
    clearTokens();
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  afterEach(() => {
    apiClient.defaults.adapter = originalAdapter;
    clearTokens();
  });

  it("never offers admin self-registration and validates register rules", () => {
    renderWithQuery("/register");

    expect(screen.queryByDisplayValue("admin")).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Administrator/i)).not.toBeInTheDocument();

    // Uncheck default farmer role so no role is selected
    fireEvent.click(screen.getByRole("checkbox", { name: /Farmer/i }));
    fireEvent.click(screen.getByRole("button", { name: /Create Account/i }));

    expect(
      screen.getByText(/Full name must be between 2 and 120 characters/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Provide at least an email address or a phone number/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Password must be between 8 and 128 characters/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Select at least one account role/i),
    ).toBeInTheDocument();

    // Vendor role requires business name
    const { errors } = validateRegisterForm({
      fullName: "Kisan Store",
      email: "vendor@example.in",
      phone: "",
      password: "StrongPassword#2026",
      roles: ["vendor"],
      preferredLang: "en",
      vendorBusinessName: "   ",
    });
    expect(errors.vendorBusinessName).toMatch(/required/i);
  });

  it("registers multi-role farmer + vendor account and redirects to /login without storing tokens", async () => {
    const postSpy = vi.spyOn(apiClient, "post").mockResolvedValueOnce({
      data: {
        id: "22222222-2222-2222-2222-222222222222",
        full_name: "Sita Devi",
        email: "sita@example.in",
        phone: "+919876543210",
        roles: ["farmer", "vendor"],
        is_active: true,
        email_verified: false,
        phone_verified: false,
        preferred_lang: "hi",
        created_at: "2026-12-26T10:00:00Z",
      },
      status: 201,
      statusText: "Created",
      headers: {},
      config: {},
    });

    renderWithQuery("/register");

    fireEvent.change(screen.getByLabelText("Full Name"), {
      target: { value: "Sita Devi" },
    });
    fireEvent.change(screen.getByLabelText("Email Address"), {
      target: { value: "Sita@Example.in" },
    });
    fireEvent.change(screen.getByLabelText("Phone Number"), {
      target: { value: "+91 98765-43210" },
    });
    fireEvent.change(screen.getByLabelText(/^Password \(8/i), {
      target: { value: "StrongPass#2026" },
    });
    fireEvent.click(screen.getByRole("checkbox", { name: /Agricultural Vendor/i }));
    fireEvent.change(screen.getByLabelText("Vendor Business Name"), {
      target: { value: "Sita Agri Store" },
    });
    fireEvent.change(screen.getByLabelText("Preferred Language"), {
      target: { value: "hi" },
    });

    fireEvent.click(screen.getByRole("button", { name: /Create Account/i }));

    expect(await screen.findByText("Account Created")).toBeInTheDocument();
    expect(postSpy).toHaveBeenCalledWith(
      "/auth/register",
      {
        full_name: "Sita Devi",
        email: "sita@example.in",
        phone: "+919876543210",
        password: "StrongPass#2026",
        roles: ["farmer", "vendor"],
        preferred_lang: "hi",
        vendor_business_name: "Sita Agri Store",
      },
      expect.objectContaining({ _skipAuthHeader: true, _skipAuthRefresh: true }),
    );
    // Strict Option A: registration never stores tokens or touches web storage
    expect(getAccessToken()).toBeNull();
    expect(getRefreshToken()).toBeNull();
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);
  });

  it("displays 409 duplicate registration error cleanly without leaking passwords", async () => {
    const dupErr = new Error(
      "An account with this email or phone already exists.",
    ) as ApiClientError;
    dupErr.status = 409;
    dupErr.code = "HTTP_409";
    dupErr.requestId = "req_dup_409";
    vi.spyOn(apiClient, "post").mockRejectedValueOnce(dupErr);

    renderWithQuery("/register");

    fireEvent.change(screen.getByLabelText("Full Name"), {
      target: { value: "Duplicate User" },
    });
    fireEvent.change(screen.getByLabelText("Email Address"), {
      target: { value: "dup@example.in" },
    });
    fireEvent.change(screen.getByLabelText(/^Password \(8/i), {
      target: { value: "SuperSecret#999" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Create Account/i }));

    expect(await screen.findByText(/Registration Failed \(HTTP_409\)/)).toBeInTheDocument();
    expect(screen.getByText(/already exists/i)).toBeInTheDocument();
    expect(screen.getByText(/req_dup_409/)).toBeInTheDocument();
    expect(document.body.textContent).not.toContain("SuperSecret#999");
  });

  it("signs in farmer, vendor, buyer, and multi-role users using authoritative /users/me roles", async () => {
    const cases: Array<{
      roles: UserRoleName[];
      expectedHeading: string;
      forbiddenPath?: string;
    }> = [
      { roles: ["farmer"], expectedHeading: "Farmer Dashboard", forbiddenPath: "/vendor" },
      { roles: ["vendor"], expectedHeading: "Vendor Dashboard", forbiddenPath: "/farmer" },
      { roles: ["buyer"], expectedHeading: "Buyer Dashboard", forbiddenPath: "/admin" },
      { roles: ["farmer", "buyer"], expectedHeading: "Ramesh Kumar" },
    ];

    for (const tc of cases) {
      clearTokens();
      vi.restoreAllMocks();
      vi.spyOn(apiClient, "post").mockResolvedValueOnce({
        data: makeTokenResponse(tc.roles),
        status: 200,
        statusText: "OK",
        headers: {},
        config: {},
      });
      // /users/me returns authoritative roles; /farms returns empty list (D5)
      vi.spyOn(apiClient, "get").mockImplementation(async (url) => {
        if (url === "/farms") {
          return {
            data: { items: [], page: 1, page_size: 20, total: 0 },
            status: 200,
            statusText: "OK",
            headers: {},
            config: {},
          };
        }
        return {
          data: makeUserMe(tc.roles),
          status: 200,
          statusText: "OK",
          headers: {},
          config: {},
        };
      });

      const { router, unmount } = renderWithQuery("/login");

      fireEvent.change(screen.getByLabelText("Email or Phone Number"), {
        target: { value: "ramesh@example.in" },
      });
      fireEvent.change(screen.getByLabelText("Password"), {
        target: { value: "ValidPass#2026" },
      });
      fireEvent.click(screen.getByRole("button", { name: /^Sign In$/i }));

      expect(
        await screen.findByRole("heading", { name: tc.expectedHeading }),
      ).toBeInTheDocument();
      // Tokens strictly in memory, never in web storage
      expect(getAccessToken()).toBe("access-tok-1");
      expect(getRefreshToken()).toBe("refresh-tok-1");
      expect(window.localStorage.length).toBe(0);
      expect(window.sessionStorage.length).toBe(0);

      if (tc.forbiddenPath) {
        await act(async () => {
          await router.navigate(tc.forbiddenPath!);
        });
        expect(await screen.findByText("403 — Access Denied")).toBeInTheDocument();
      }
      unmount();
    }
  });

  it("shows login failure message on 401 INVALID_CREDENTIALS and keeps tokens empty", async () => {
    const authErr = new Error("Invalid email/phone or password.") as ApiClientError;
    authErr.status = 401;
    authErr.code = "INVALID_CREDENTIALS";
    vi.spyOn(apiClient, "post").mockRejectedValueOnce(authErr);

    renderWithQuery("/login");

    fireEvent.change(screen.getByLabelText("Email or Phone Number"), {
      target: { value: "wrong@example.in" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "WrongPass#1" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^Sign In$/i }));

    expect(
      await screen.findByText(/Unable to Sign In \(INVALID_CREDENTIALS\)/),
    ).toBeInTheDocument();
    expect(getAccessToken()).toBeNull();
    expect(getRefreshToken()).toBeNull();
  });

  it("uses a single-flight /auth/refresh call for simultaneous 401 responses and retries both", async () => {
    setTokens({ accessToken: "expired-access", refreshToken: "valid-refresh-1" });
    let refreshCalls = 0;
    const seenAuthHeaders: Record<string, string[]> = {};

    apiClient.defaults.adapter = async (config) => {
      const url = config.url ?? "";
      const headers = AxiosHeaders.from(config.headers);
      const authHeader = String(headers.get("Authorization") ?? "");

      if (url.includes("/auth/refresh")) {
        refreshCalls += 1;
        await new Promise((resolve) => setTimeout(resolve, 25));
        return {
          data: makeTokenResponse(["farmer"], "fresh-access-2", "rotated-refresh-2"),
          status: 200,
          statusText: "OK",
          headers: {},
          config,
        };
      }

      seenAuthHeaders[url] = [...(seenAuthHeaders[url] ?? []), authHeader];
      if (authHeader === "Bearer expired-access") {
        throw makeAxios401(config);
      }

      return {
        data: { ok: true, url },
        status: 200,
        statusText: "OK",
        headers: {},
        config,
      };
    };

    const [res1, res2] = await Promise.all([
      apiClient.get("/users/me"),
      apiClient.get("/users/me/addresses"),
    ]);

    expect(refreshCalls).toBe(1);
    expect(res1.status).toBe(200);
    expect(res2.status).toBe(200);
    expect(getAccessToken()).toBe("fresh-access-2");
    expect(getRefreshToken()).toBe("rotated-refresh-2");
    expect(seenAuthHeaders["/users/me"]).toEqual([
      "Bearer expired-access",
      "Bearer fresh-access-2",
    ]);
    expect(seenAuthHeaders["/users/me/addresses"]).toEqual([
      "Bearer expired-access",
      "Bearer fresh-access-2",
    ]);
  });

  it("clears tokens and query cache when refresh fails or when logout returns 401", async () => {
    // 1. Failed refresh clears session & query cache
    setTokens({ accessToken: "expired-access", refreshToken: "revoked-refresh" });
    let refreshAttempts = 0;

    apiClient.defaults.adapter = async (config) => {
      const url = config.url ?? "";
      if (url.includes("/auth/refresh")) {
        refreshAttempts += 1;
        throw makeAxios401(config);
      }
      throw makeAxios401(config);
    };

    await expect(apiClient.get("/users/me")).rejects.toMatchObject({ status: 401 });
    expect(refreshAttempts).toBe(1);
    expect(getAccessToken()).toBeNull();
    expect(getRefreshToken()).toBeNull();

    // 2. Logout clears tokens and query cache even if POST /auth/logout returns 401
    apiClient.defaults.adapter = originalAdapter;
    const postSpy = vi
      .spyOn(apiClient, "post")
      .mockResolvedValueOnce({
        data: makeTokenResponse(["farmer"], "tok-a", "rt-a"),
        status: 200,
        statusText: "OK",
        headers: {},
        config: {},
      })
      .mockRejectedValueOnce(Object.assign(new Error("Expired"), { status: 401, code: "ACCESS_TOKEN_EXPIRED" }));
    vi.spyOn(apiClient, "get").mockImplementation(async (url) => {
      if (url === "/farms") {
        return {
          data: { items: [], page: 1, page_size: 20, total: 0 },
          status: 200,
          statusText: "OK",
          headers: {},
          config: {},
        };
      }
      return {
        data: makeUserMe(["farmer"]),
        status: 200,
        statusText: "OK",
        headers: {},
        config: {},
      };
    });

    const { queryClient } = renderWithQuery("/login");
    fireEvent.change(screen.getByLabelText("Email or Phone Number"), {
      target: { value: "ramesh@example.in" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "ValidPass#2026" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^Sign In$/i }));
    await screen.findByRole("heading", { name: "Farmer Dashboard" });

    queryClient.setQueryData(["sensitive-data"], { secret: 123 });
    fireEvent.click(screen.getAllByRole("button", { name: /Sign Out/i })[0]);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Sign In" })).toBeInTheDocument();
    });
    expect(postSpy).toHaveBeenCalledWith(
      "/auth/logout",
      { refresh_token: "rt-a" },
      expect.objectContaining({ _skipAuthRefresh: true }),
    );
    expect(getAccessToken()).toBeNull();
    expect(getRefreshToken()).toBeNull();
    expect(queryClient.getQueryData(["sensitive-data"])).toBeUndefined();
  });

  it("blocks open redirects and resolves safe role-based landing routes", () => {
    expect(sanitizeRedirectPath("/profile")).toBe("/profile");
    expect(sanitizeRedirectPath("/farmer?tab=overview")).toBe("/farmer?tab=overview");
    expect(sanitizeRedirectPath("//evil.example")).toBeNull();
    expect(sanitizeRedirectPath("https://evil.example/phish")).toBeNull();
    expect(sanitizeRedirectPath("/\\evil.example")).toBeNull();
    expect(sanitizeRedirectPath("/login")).toBeNull();
    expect(sanitizeRedirectPath("/register")).toBeNull();
    expect(sanitizeRedirectPath(null)).toBeNull();

    expect(resolveDefaultRouteForRoles(["farmer"])).toBe("/farmer");
    expect(resolveDefaultRouteForRoles(["vendor"])).toBe("/vendor");
    expect(resolveDefaultRouteForRoles(["buyer"])).toBe("/buyer");
    expect(resolveDefaultRouteForRoles(["admin"])).toBe("/admin");
    expect(resolveDefaultRouteForRoles(["farmer", "buyer"])).toBe("/profile");
  });

  it("trims whitespace passwords in register validation to match backend behavior", () => {
    const { errors, payload } = validateRegisterForm({
      fullName: "Space Tester",
      email: "space@example.in",
      phone: "",
      password: "   12345   ",
      roles: ["farmer"],
      preferredLang: "en",
      vendorBusinessName: "",
    });
    expect(payload).toBeNull();
    expect(errors.password).toMatch(/8 and 128/i);
  });

  it("normalizes formatted phone number on login", async () => {
    const postSpy = vi.spyOn(apiClient, "post").mockResolvedValueOnce({
      data: makeTokenResponse(["buyer"]),
      status: 200,
      statusText: "OK",
      headers: {},
      config: {},
    });
    vi.spyOn(apiClient, "get").mockResolvedValueOnce({
      data: makeUserMe(["buyer"]),
      status: 200,
      statusText: "OK",
      headers: {},
      config: {},
    });

    renderWithQuery("/login");
    fireEvent.change(screen.getByLabelText("Email or Phone Number"), {
      target: { value: " +91 98765-43210 " },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "ValidPass#2026" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^Sign In$/i }));

    expect(
      await screen.findByRole("heading", { name: "Buyer Dashboard" }),
    ).toBeInTheDocument();
    expect(postSpy).toHaveBeenCalledWith(
      "/auth/login",
      { identifier: "+919876543210", password: "ValidPass#2026" },
      expect.objectContaining({ _skipAuthHeader: true, _skipAuthRefresh: true }),
    );
  });

  it("surfaces safe 422 field details without leaking password input values", async () => {
    apiClient.defaults.adapter = async (config) => {
      throw new AxiosError(
        "Unprocessable",
        "ERR_BAD_REQUEST",
        config,
        {},
        {
          data: {
            error: {
              code: "VALIDATION_ERROR",
              message: "Invalid request input.",
              request_id: "req_422_safe",
              details: [
                {
                  loc: ["body", "email"],
                  msg: "value is not a valid email address",
                  input: "bad-email",
                },
                {
                  loc: ["body", "password"],
                  msg: "String should have at least 8 characters",
                  input: "SuperSecretRawPw!",
                },
              ],
            },
          },
          status: 422,
          statusText: "Unprocessable Content",
          headers: {},
          config,
        },
      );
    };

    renderWithQuery("/register");
    fireEvent.change(screen.getByLabelText("Full Name"), {
      target: { value: "Field Error User" },
    });
    fireEvent.change(screen.getByLabelText("Email Address"), {
      target: { value: "valid@example.in" },
    });
    fireEvent.change(screen.getByLabelText(/^Password \(8/i), {
      target: { value: "ClientOk#2026" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Create Account/i }));

    expect(
      await screen.findByText(/Registration Failed \(VALIDATION_ERROR\)/),
    ).toBeInTheDocument();
    expect(
      screen.getByText("email: value is not a valid email address"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("password: String should have at least 8 characters"),
    ).toBeInTheDocument();
    expect(document.body.textContent).not.toContain("SuperSecretRawPw!");
  });

  it("clears tokens and stays anonymous when /users/me fails during login", async () => {
    vi.spyOn(apiClient, "post").mockResolvedValueOnce({
      data: makeTokenResponse(["farmer"], "temp-access", "temp-refresh"),
      status: 200,
      statusText: "OK",
      headers: {},
      config: {},
    });
    vi.spyOn(apiClient, "get").mockRejectedValueOnce(
      Object.assign(new Error("Profile unavailable."), {
        status: 500,
        code: "INTERNAL_SERVER_ERROR",
      }),
    );

    renderWithQuery("/login");
    fireEvent.change(screen.getByLabelText("Email or Phone Number"), {
      target: { value: "ramesh@example.in" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "ValidPass#2026" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^Sign In$/i }));

    expect(
      await screen.findByText(/Unable to Sign In \(INTERNAL_SERVER_ERROR\)/),
    ).toBeInTheDocument();
    expect(getAccessToken()).toBeNull();
    expect(getRefreshToken()).toBeNull();
  });

  it("discards stale refresh completion after logout via sessionGeneration", async () => {
    setTokens({ accessToken: "expired-access", refreshToken: "refresh-before-logout" });

    let resolveRefresh!: (value: unknown) => void;
    apiClient.defaults.adapter = async (config) => {
      if (config.url?.includes("/auth/refresh")) {
        return await new Promise((resolve) => {
          resolveRefresh = resolve;
        }).then((data) => ({
          data,
          status: 200,
          statusText: "OK",
          headers: {},
          config,
        }));
      }
      throw makeAxios401(config);
    };

    const pendingRequest = apiClient.get("/users/me");
    await new Promise((resolve) => setTimeout(resolve, 10));

    // User logs out while refresh is still in flight
    clearTokens();
    resolveRefresh(makeTokenResponse(["farmer"], "stale-access", "stale-refresh"));

    await expect(pendingRequest).rejects.toMatchObject({ code: "SESSION_ENDED" });
    expect(getAccessToken()).toBeNull();
    expect(getRefreshToken()).toBeNull();
  });

  it("does not exempt query-string auth paths and replaces lowercase Authorization header cleanly on retry", async () => {
    setTokens({ accessToken: "expired-access", refreshToken: "valid-refresh-1" });
    const capturedRetryHeaders: AxiosHeaders[] = [];

    apiClient.defaults.adapter = async (config) => {
      const headers = AxiosHeaders.from(config.headers);
      if (config.url?.includes("/auth/refresh") && !config.url.includes("?next=")) {
        return {
          data: makeTokenResponse(["farmer"], "fresh-access-2", "rotated-refresh-2"),
          status: 200,
          statusText: "OK",
          headers: {},
          config,
        };
      }

      if (headers.get("Authorization") === "Bearer expired-access") {
        throw makeAxios401(config);
      }
      capturedRetryHeaders.push(headers);
      return {
        data: { ok: true },
        status: 200,
        statusText: "OK",
        headers: {},
        config,
      };
    };

    // URL containing /auth/login ONLY in query string must still attach token & refresh on 401
    const res = await apiClient.get("/audit?next=/auth/login", {
      headers: AxiosHeaders.from({ authorization: "Bearer expired-access" }),
    });
    expect(res.status).toBe(200);
    expect(capturedRetryHeaders).toHaveLength(1);
    expect(capturedRetryHeaders[0].get("Authorization")).toBe("Bearer fresh-access-2");
    const authKeys = Object.keys(capturedRetryHeaders[0].toJSON()).filter(
      (k) => k.toLowerCase() === "authorization",
    );
    expect(authKeys).toHaveLength(1);
  });

  it("restores safe state.from after login and redirects to /login on session expiry while mounted", async () => {
    vi.spyOn(apiClient, "post").mockResolvedValueOnce({
      data: makeTokenResponse(["farmer"], "tok-r", "rt-r"),
      status: 200,
      statusText: "OK",
      headers: {},
      config: {},
    });
    vi.spyOn(apiClient, "get").mockImplementation(async (url) => {
      if (url === "/farms") {
        return {
          data: { items: [], page: 1, page_size: 20, total: 0 },
          status: 200,
          statusText: "OK",
          headers: {},
          config: {},
        };
      }
      return {
        data: makeUserMe(["farmer"]),
        status: 200,
        statusText: "OK",
        headers: {},
        config: {},
      };
    });

    const { router, queryClient } = renderWithQuery("/irrigation");
    expect(await screen.findByRole("heading", { name: "Sign In" })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Email or Phone Number"), {
      target: { value: "ramesh@example.in" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "ValidPass#2026" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^Sign In$/i }));

    // Restores originally requested protected page (/irrigation)
    expect(
      await screen.findByRole("heading", { name: "Irrigation Management" }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/irrigation");

    queryClient.setQueryData(["irrigation-state"], { pump: "OFF" });

    // Simulate failed refresh while protected page is mounted
    await act(async () => {
      notifySessionExpired();
    });

    expect(await screen.findByRole("heading", { name: "Sign In" })).toBeInTheDocument();
    expect(getAccessToken()).toBeNull();
    expect(getRefreshToken()).toBeNull();
    expect(queryClient.getQueryData(["irrigation-state"])).toBeUndefined();
  });
});
