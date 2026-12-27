import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { appRoutes } from "@/routes/router";
import { apiClient } from "@/services/apiClient";
import { clearTokens } from "@/services/tokenStore";
import type { ApiClientError, HealthResponse } from "@/types/api";
import type {
  TokenResponse,
  UserMeResponse,
  UserRoleName,
  VendorProfileSummary,
} from "@/types/auth";

const VENDOR_USER_ID = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";

function makeVendorProfile(
  overrides: Partial<VendorProfileSummary> = {},
): VendorProfileSummary {
  return {
    business_name: "Kisan Agri Inputs",
    gst_number: "21ABCDE1234F1Z5",
    district: "Cuttack",
    state: "Odisha",
    verification_status: "PENDING",
    latitude: "20.462521",
    longitude: "85.882989",
    ...overrides,
  };
}

function makeUserMe(
  roles: UserRoleName[],
  overrides: Partial<UserMeResponse> = {},
): UserMeResponse {
  return {
    id: VENDOR_USER_ID,
    full_name: "Asha Sahoo",
    email: "asha.private@example.in",
    phone: "+919876543210",
    roles,
    is_active: true,
    email_verified: false,
    phone_verified: false,
    preferred_lang: "en",
    created_at: "2026-12-27T05:00:00Z",
    updated_at: "2026-12-27T05:00:00Z",
    farmer_profile: roles.includes("farmer")
      ? {
          district: "Cuttack",
          state: "Odisha",
          primary_crops: ["paddy"],
          farming_experience_yrs: 6,
        }
      : null,
    vendor_profile: roles.includes("vendor") ? makeVendorProfile() : null,
    buyer_profile: roles.includes("buyer")
      ? {
          buyer_type: "INDIVIDUAL",
          organization_name: null,
        }
      : null,
    ...overrides,
  };
}

function makeTokenResponse(roles: UserRoleName[]): TokenResponse {
  return {
    access_token: "access-tok-vendor",
    refresh_token: "refresh-tok-vendor",
    token_type: "bearer",
    expires_in: 1800,
    user: {
      id: VENDOR_USER_ID,
      full_name: "Asha Sahoo",
      email: "asha.private@example.in",
      phone: "+919876543210",
      roles,
      is_active: true,
      email_verified: false,
      phone_verified: false,
      preferred_lang: "en",
      created_at: "2026-12-27T05:00:00Z",
    },
  };
}

function makeHealthResponse(
  overrides: Partial<HealthResponse> = {},
): HealthResponse {
  return {
    status: "ok",
    service: "AgriSense API",
    version: "0.1.0",
    environment: "development",
    default_currency: "INR",
    iot_simulator_mode: true,
    physical_pump_automation_enabled: false,
    auto_irrigation_enabled: false,
    regulated_inputs_enabled: false,
    timestamp_utc: "2026-12-27T12:00:00Z",
    ...overrides,
  };
}

function axiosOk<T>(data: T) {
  return {
    data,
    status: 200,
    statusText: "OK",
    headers: {},
    config: {},
  };
}

function makeApiError(
  status: number,
  code: string,
  message: string,
  requestId?: string,
): ApiClientError {
  const err = new Error(message) as ApiClientError;
  err.name = "ApiClientError";
  err.status = status;
  err.code = code;
  err.requestId = requestId;
  return err;
}

function renderApp(initialEntry: string) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  const router = createMemoryRouter(appRoutes, {
    initialEntries: [initialEntry],
  });
  const utils = render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { ...utils, router, queryClient };
}

async function signInViaVendorRedirect(
  roles: UserRoleName[],
  options: {
    userMe?: UserMeResponse;
    health?: HealthResponse | Error;
  } = {},
) {
  const userMe = options.userMe ?? makeUserMe(roles);

  vi.spyOn(apiClient, "post").mockResolvedValueOnce(
    axiosOk(makeTokenResponse(roles)),
  );
  const getSpy = vi.spyOn(apiClient, "get").mockImplementation(async (url) => {
    if (url === "/users/me") {
      return axiosOk(userMe);
    }
    if (url === "/health") {
      if (options.health instanceof Error) {
        throw options.health;
      }
      return axiosOk(options.health ?? makeHealthResponse());
    }
    throw new Error(`Unexpected GET ${url}`);
  });

  const view = renderApp("/vendor");

  fireEvent.change(screen.getByLabelText("Email or Phone Number"), {
    target: { value: "asha.private@example.in" },
  });
  fireEvent.change(screen.getByLabelText("Password"), {
    target: { value: "ValidPass#2026" },
  });
  fireEvent.click(screen.getByRole("button", { name: /^Sign In$/i }));

  return { ...view, getSpy };
}

describe("Vendor Dashboard (Task 4.4)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    clearTokens();
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  it("redirects anonymous users to /login while preserving /vendor destination", async () => {
    const { router } = renderApp("/vendor");

    expect(
      await screen.findByRole("heading", { name: /^Sign In$/i }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/login");
    expect(router.state.location.state).toMatchObject({ from: "/vendor" });
  });

  it("denies access to farmer-only users", async () => {
    await signInViaVendorRedirect(["farmer"]);

    expect(await screen.findByText(/403 — Access Denied/i)).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { level: 1, name: "Vendor Dashboard" }),
    ).not.toBeInTheDocument();
  });

  it("denies access to buyer-only users", async () => {
    await signInViaVendorRedirect(["buyer"]);

    expect(await screen.findByText(/403 — Access Denied/i)).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { level: 1, name: "Vendor Dashboard" }),
    ).not.toBeInTheDocument();
  });

  it("denies access to admin-only users", async () => {
    await signInViaVendorRedirect(["admin"]);

    expect(await screen.findByText(/403 — Access Denied/i)).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { level: 1, name: "Vendor Dashboard" }),
    ).not.toBeInTheDocument();
  });

  it("allows vendor-only users and displays welcome message with profile details", async () => {
    await signInViaVendorRedirect(["vendor"]);

    expect(
      await screen.findByRole("heading", { level: 1, name: "Vendor Dashboard" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Welcome back, Asha Sahoo/i)).toBeInTheDocument();
    expect(screen.getByText("Kisan Agri Inputs")).toBeInTheDocument();
    expect(screen.getByText("21ABCDE1234F1Z5")).toBeInTheDocument();
    expect(screen.getByText("Cuttack")).toBeInTheDocument();
    expect(screen.getByText("Odisha")).toBeInTheDocument();

    // Privacy check: email and phone are not rendered on Vendor Dashboard
    expect(screen.queryByText("asha.private@example.in")).not.toBeInTheDocument();
    expect(screen.queryByText("+919876543210")).not.toBeInTheDocument();
  });

  it("allows multi-role farmer + vendor users", async () => {
    await signInViaVendorRedirect(["farmer", "vendor"]);

    expect(
      await screen.findByRole("heading", { level: 1, name: "Vendor Dashboard" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Kisan Agri Inputs")).toBeInTheDocument();
  });

  it("renders buyer + vendor users via hasAnyRole vendor check", async () => {
    await signInViaVendorRedirect(["buyer", "vendor"]);

    expect(
      await screen.findByRole("heading", { level: 1, name: "Vendor Dashboard" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Kisan Agri Inputs")).toBeInTheDocument();
  });

  it.each([
    { status: "PENDING", expectedLabel: "PENDING", expectedSummary: /pending administrative review/i },
    { status: "VERIFIED", expectedLabel: "VERIFIED", expectedSummary: /account is verified/i },
    { status: "REJECTED", expectedLabel: "REJECTED", expectedSummary: /rejected by administration/i },
    { status: "SUSPENDED", expectedLabel: "SUSPENDED", expectedSummary: /currently suspended/i },
    { status: "CUSTOM_UNEXPECTED", expectedLabel: "Unknown", expectedSummary: /not assumed to be verified/i },
    { status: "", expectedLabel: "Not available", expectedSummary: /currently unavailable/i },
  ])(
    "renders verification status '$status' safely",
    async ({ status, expectedLabel, expectedSummary }) => {
      await signInViaVendorRedirect(["vendor"], {
        userMe: makeUserMe(["vendor"], {
          vendor_profile: makeVendorProfile({ verification_status: status }),
        }),
      });

      expect(
        await screen.findByRole("heading", { level: 1, name: "Vendor Dashboard" }),
      ).toBeInTheDocument();
      expect(screen.getAllByText(expectedLabel).length).toBeGreaterThanOrEqual(1);
      expect(screen.getByText(expectedSummary)).toBeInTheDocument();
      if (status !== "VERIFIED") {
        expect(screen.queryByText("VERIFIED")).not.toBeInTheDocument();
      }
    },
  );

  it("displays an empty state when vendor role exists without vendor_profile", async () => {
    await signInViaVendorRedirect(["vendor"], {
      userMe: makeUserMe(["vendor"], { vendor_profile: null }),
    });

    expect(
      await screen.findByRole("heading", { level: 1, name: "Vendor Dashboard" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Vendor profile not available")).toBeInTheDocument();
    expect(screen.queryByText("Kisan Agri Inputs")).not.toBeInTheDocument();
    expect(screen.queryByText("Private — Owner Only")).not.toBeInTheDocument();
  });

  it("keeps business coordinates collapsed inside Private — Owner Only until toggled", async () => {
    await signInViaVendorRedirect(["vendor"]);

    expect(
      await screen.findByRole("heading", { level: 1, name: "Vendor Dashboard" }),
    ).toBeInTheDocument();

    const toggle = screen.getByRole("button", { name: /Private — Owner Only/i });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("20.462521")).not.toBeInTheDocument();
    expect(screen.queryByText("85.882989")).not.toBeInTheDocument();

    fireEvent.click(toggle);

    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("20.462521")).toBeInTheDocument();
    expect(screen.getByText("85.882989")).toBeInTheDocument();
  });

  it("displays 'Not provided' for null GST, location, and coordinates", async () => {
    await signInViaVendorRedirect(["vendor"], {
      userMe: makeUserMe(["vendor"], {
        vendor_profile: makeVendorProfile({
          gst_number: null,
          district: null,
          state: null,
          latitude: null,
          longitude: null,
        }),
      }),
    });

    expect(
      await screen.findByRole("heading", { level: 1, name: "Vendor Dashboard" }),
    ).toBeInTheDocument();
    expect(screen.getAllByText("Not provided").length).toBeGreaterThanOrEqual(3);

    fireEvent.click(screen.getByRole("button", { name: /Private — Owner Only/i }));
    const gpsPanel = document.getElementById("private-vendor-gps-panel");
    expect(gpsPanel).not.toBeNull();
    expect(within(gpsPanel!).getByText("Not provided")).toBeInTheDocument();
  });

  it("refreshes profile from GET /users/me and handles failure safely", async () => {
    let usersMeCallCount = 0;
    let shouldFailRefresh = false;

    vi.spyOn(apiClient, "post").mockResolvedValueOnce(
      axiosOk(makeTokenResponse(["vendor"])),
    );
    vi.spyOn(apiClient, "get").mockImplementation(async (url) => {
      if (url === "/users/me") {
        usersMeCallCount += 1;
        if (shouldFailRefresh) {
          throw makeApiError(
            500,
            "INTERNAL_SERVER_ERROR",
            "Sensitive database stack detail",
            "req_vendor_refresh_fail",
          );
        }
        return axiosOk(
          makeUserMe(["vendor"], {
            vendor_profile: makeVendorProfile({
              verification_status: usersMeCallCount >= 2 ? "VERIFIED" : "PENDING",
            }),
          }),
        );
      }
      if (url === "/health") {
        return axiosOk(makeHealthResponse());
      }
      throw new Error(`Unexpected GET ${url}`);
    });

    renderApp("/vendor");

    fireEvent.change(screen.getByLabelText("Email or Phone Number"), {
      target: { value: "asha.private@example.in" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "ValidPass#2026" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^Sign In$/i }));

    expect(
      await screen.findByRole("heading", { level: 1, name: "Vendor Dashboard" }),
    ).toBeInTheDocument();
    expect(usersMeCallCount).toBe(1);

    fireEvent.click(screen.getByRole("button", { name: /Refresh Profile/i }));
    expect(await screen.findByText("Profile Refreshed")).toBeInTheDocument();
    expect(usersMeCallCount).toBe(2);
    expect(screen.getAllByText("VERIFIED").length).toBeGreaterThanOrEqual(1);

    // Failure case must show safe message without internal error details
    shouldFailRefresh = true;
    fireEvent.click(screen.getByRole("button", { name: /Refresh Profile/i }));
    expect(await screen.findByText("Refresh Failed")).toBeInTheDocument();
    expect(
      screen.getByText(/Unable to refresh your profile right now/i),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/Sensitive database stack detail/i),
    ).not.toBeInTheDocument();
    expect(screen.getByText(/req_vendor_refresh_fail/)).toBeInTheDocument();
  });

  it("displays regulated inputs safety notice with live disabled status", async () => {
    await signInViaVendorRedirect(["vendor"], {
      health: makeHealthResponse({ regulated_inputs_enabled: false }),
    });

    expect(
      await screen.findByRole("heading", { level: 1, name: "Vendor Dashboard" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Regulated Inputs Safety Notice")).toBeInTheDocument();
    expect(
      screen.getByText(/seeds, fertilizers, and pesticides/i),
    ).toBeInTheDocument();
    expect(await screen.findByText("Disabled (Gated)")).toBeInTheDocument();
  });

  it("shows safe unavailable state when health query fails without inventing status", async () => {
    await signInViaVendorRedirect(["vendor"], {
      health: makeApiError(503, "SERVICE_UNAVAILABLE", "Health unreachable"),
    });

    expect(
      await screen.findByRole("heading", { level: 1, name: "Vendor Dashboard" }),
    ).toBeInTheDocument();
    expect(await screen.findByText("Status unavailable")).toBeInTheDocument();
    expect(screen.queryByText("Disabled (Gated)")).not.toBeInTheDocument();
    expect(screen.queryByText("Enabled")).not.toBeInTheDocument();
  });

  it("lists all seven planned vendor capabilities marked Planned — Not yet connected", async () => {
    await signInViaVendorRedirect(["vendor"]);

    expect(
      await screen.findByRole("heading", { level: 1, name: "Vendor Dashboard" }),
    ).toBeInTheDocument();

    const capabilities = [
      "Product management",
      "Inventory management",
      "Order management",
      "Customer reviews",
      "Buyer messaging",
      "Earnings summary",
      "Licence verification",
    ];
    for (const name of capabilities) {
      expect(screen.getByText(name)).toBeInTheDocument();
    }

    // 7 table rows + 1 note in Business Profile Summary description
    const plannedLabels = screen.getAllByText("Planned — Not yet connected");
    expect(plannedLabels.length).toBeGreaterThanOrEqual(7);
  });

  it("renders no fake business metrics or demo records", async () => {
    await signInViaVendorRedirect(["vendor"]);

    expect(
      await screen.findByRole("heading", { level: 1, name: "Vendor Dashboard" }),
    ).toBeInTheDocument();

    const bodyText = document.body.textContent ?? "";
    expect(bodyText).not.toMatch(/₹\s?\d/);
    expect(bodyText).not.toMatch(/\b\d+\s+(orders|products|reviews|items in stock)\b/i);
    expect(bodyText).not.toMatch(/pump control|soil moisture/i);
  });

  it("provides working navigation links to /marketplace and /profile", async () => {
    await signInViaVendorRedirect(["vendor"]);

    expect(
      await screen.findByRole("heading", { level: 1, name: "Vendor Dashboard" }),
    ).toBeInTheDocument();

    await waitFor(() => {
      expect(
        screen.getByRole("link", { name: /Browse Marketplace/i }),
      ).toHaveAttribute("href", "/marketplace");
      expect(
        screen.getByRole("link", { name: /View My Profile/i }),
      ).toHaveAttribute("href", "/profile");
    });

    fireEvent.click(screen.getByRole("link", { name: /Browse Marketplace/i }));
    expect(
      await screen.findByRole("heading", { level: 1, name: "e-AgriMarket" }),
    ).toBeInTheDocument();
  });
});
