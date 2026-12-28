import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  sumDisplayedFarmArea,
  validateFarmForm,
  validatePlotForm,
} from "@/lib/farmValidation";
import { appRoutes } from "@/routes/router";
import { apiClient } from "@/services/apiClient";
import { clearTokens } from "@/services/tokenStore";
import type { ApiClientError } from "@/types/api";
import type { TokenResponse, UserMeResponse, UserRoleName } from "@/types/auth";
import type { FarmListResponse, FarmResponse, PlotResponse } from "@/types/farm";

const FARMER_ID = "11111111-1111-1111-1111-111111111111";
const FARM_1_ID = "22222222-2222-2222-2222-222222222222";
const FARM_2_ID = "33333333-3333-3333-3333-333333333333";
const PLOT_1_ID = "44444444-4444-4444-4444-444444444444";

function makeUserMe(roles: UserRoleName[] = ["farmer"]): UserMeResponse {
  return {
    id: FARMER_ID,
    full_name: "Ramesh Kumar",
    email: "ramesh@example.in",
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
          farming_experience_yrs: 8,
        }
      : null,
    vendor_profile: null,
    buyer_profile: null,
  };
}

function makeTokenResponse(roles: UserRoleName[] = ["farmer"]): TokenResponse {
  return {
    access_token: "access-tok-farmer",
    refresh_token: "refresh-tok-farmer",
    token_type: "bearer",
    expires_in: 1800,
    user: {
      id: FARMER_ID,
      full_name: "Ramesh Kumar",
      email: "ramesh@example.in",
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

function makeFarm(overrides: Partial<FarmResponse> = {}): FarmResponse {
  return {
    id: FARM_1_ID,
    owner_id: FARMER_ID,
    name: "East Paddy Field",
    total_area_acres: "4.50",
    district: "Cuttack",
    state: "Odisha",
    latitude: "20.462521",
    longitude: "85.882989",
    is_active: true,
    created_at: "2026-12-27T05:00:00Z",
    updated_at: "2026-12-27T05:00:00Z",
    ...overrides,
  };
}

function makePlot(overrides: Partial<PlotResponse> = {}): PlotResponse {
  return {
    id: PLOT_1_ID,
    farm_id: FARM_1_ID,
    name: "North Plot",
    area_acres: "2.25",
    soil_type: "Alluvial",
    latitude: "20.462600",
    longitude: "85.883100",
    is_active: true,
    created_at: "2026-12-27T05:05:00Z",
    updated_at: "2026-12-27T05:05:00Z",
    ...overrides,
  };
}

function makeListResponse(
  items: FarmResponse[],
  overrides: Partial<FarmListResponse> = {},
): FarmListResponse {
  return {
    items,
    page: 1,
    page_size: 20,
    total: items.length,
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

async function renderSignedIn(
  initialEntry: string,
  roles: UserRoleName[] = ["farmer"],
) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  const router = createMemoryRouter(appRoutes, {
    initialEntries: [initialEntry],
  });

  vi.spyOn(apiClient, "post").mockResolvedValueOnce(
    axiosOk(makeTokenResponse(roles)),
  );

  const utils = render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );

  fireEvent.change(screen.getByLabelText("Email or Phone Number"), {
    target: { value: "ramesh@example.in" },
  });
  fireEvent.change(screen.getByLabelText("Password"), {
    target: { value: "ValidPass#2026" },
  });
  fireEvent.click(screen.getByRole("button", { name: /^Sign In$/i }));

  return { ...utils, router, queryClient };
}

describe("Farmer Dashboard & Farm Detail (Task 4.3)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    clearTokens();
  });

  it("validates farm and plot forms including paired coordinates and positive area", () => {
    expect(
      validateFarmForm({
        name: "A",
        totalAreaAcres: "0",
        district: "",
        state: "",
        latitude: "20.46",
        longitude: "",
      }).errors,
    ).toMatchObject({
      name: expect.stringMatching(/2 and 120/i),
      totalAreaAcres: expect.stringMatching(/greater than 0/i),
      longitude: expect.stringMatching(/longitude/i),
    });

    expect(
      validatePlotForm({
        name: "North Plot",
        areaAcres: "-2",
        soilType: "Clay",
        latitude: "95",
        longitude: "190",
      }).errors,
    ).toMatchObject({
      areaAcres: expect.stringMatching(/positive|greater/i),
      latitude: expect.stringMatching(/-90 and 90/i),
      longitude: expect.stringMatching(/-180 and 180/i),
    });

    expect(
      sumDisplayedFarmArea([
        { total_area_acres: "4.50" },
        { total_area_acres: null },
        { total_area_acres: "1.25" },
      ]),
    ).toBe("5.75");
    expect(sumDisplayedFarmArea([{ total_area_acres: null }])).toBeNull();
  });

  it("redirects anonymous users to /login and blocks buyer/vendor roles", async () => {
    const anonRouter = createMemoryRouter(appRoutes, {
      initialEntries: ["/farmer"],
    });
    const { unmount } = render(
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider router={anonRouter} />
      </QueryClientProvider>,
    );
    expect(await screen.findByRole("heading", { name: "Sign In" })).toBeInTheDocument();
    unmount();

    // Buyer cannot access /farmer
    vi.spyOn(apiClient, "get").mockResolvedValueOnce(axiosOk(makeUserMe(["buyer"])));
    const { router } = await renderSignedIn("/farmer", ["buyer"]);
    expect(await screen.findByText("403 — Access Denied")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/farmer");
  });

  it("shows loading skeleton, renders multiple real farms, handles archived toggle, and displays zero fake data", async () => {
    let resolveFarms!: (val: ReturnType<typeof axiosOk<FarmListResponse>>) => void;
    const farm1 = makeFarm();
    const farm2 = makeFarm({
      id: FARM_2_ID,
      name: "West Vegetable Plot",
      total_area_acres: "2.25",
      district: "Puri",
      state: "Odisha",
      is_active: true,
    });
    const archivedFarm = makeFarm({
      id: "55555555-5555-5555-5555-555555555555",
      name: "Old Lease Farm",
      total_area_acres: "1.00",
      is_active: false,
    });

    const getSpy = vi.spyOn(apiClient, "get").mockImplementation((url, config) => {
      if (url === "/users/me") {
        return Promise.resolve(axiosOk(makeUserMe(["farmer"])));
      }
      const params = config?.params as { include_archived?: boolean } | undefined;
      if (url === "/farms" && params?.include_archived === true) {
        return Promise.resolve(
          axiosOk(makeListResponse([farm1, farm2, archivedFarm])),
        );
      }
      if (url === "/farms") {
        return new Promise((resolve) => {
          resolveFarms = resolve;
        });
      }
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });

    await renderSignedIn("/farmer", ["farmer"]);
    expect(await screen.findByLabelText("Loading farms")).toBeInTheDocument();

    resolveFarms(axiosOk(makeListResponse([farm1, farm2], { total: 2 })));

    expect(await screen.findByText("East Paddy Field")).toBeInTheDocument();
    expect(screen.getByText("West Vegetable Plot")).toBeInTheDocument();
    expect(screen.getByText("6.75 acres")).toBeInTheDocument();
    // Exact GPS coordinates must NEVER appear on dashboard list
    expect(document.body.textContent).not.toContain("20.462521");
    expect(document.body.textContent).not.toContain("85.882989");
    // Planned modules honestly labelled; zero fake sensor/weather/revenue strings
    expect(screen.getAllByText("Planned — Not yet connected").length).toBeGreaterThan(0);
    expect(document.body.textContent).not.toMatch(/soil moisture: \d+%/i);
    expect(document.body.textContent).not.toMatch(/revenue/i);

    // Toggle archived farms on -> requests include_archived=true
    fireEvent.click(screen.getByLabelText("Show archived"));
    expect(await screen.findByText("Old Lease Farm")).toBeInTheDocument();
    expect(getSpy).toHaveBeenCalledWith("/farms", {
      params: { page: 1, page_size: 20, include_archived: true },
    });
  });

  it("shows empty state when farmer has no farms and recovers from API error with Retry", async () => {
    let farmCalls = 0;
    vi.spyOn(apiClient, "get").mockImplementation(async (url) => {
      if (url === "/users/me") return axiosOk(makeUserMe(["farmer"]));
      if (url === "/farms") {
        farmCalls += 1;
        if (farmCalls === 1) {
          throw makeApiError(
            500,
            "INTERNAL_SERVER_ERROR",
            "An unexpected server error occurred.",
            "req_farm_500",
          );
        }
        return axiosOk(makeListResponse([]));
      }
      throw new Error(`Unexpected GET ${url}`);
    });

    await renderSignedIn("/farmer", ["farmer"]);
    expect(
      await screen.findByText(/Unable to Load Farms \(INTERNAL_SERVER_ERROR\)/),
    ).toBeInTheDocument();
    expect(screen.getByText(/req_farm_500/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(
      await screen.findByText("You have not added any farms yet."),
    ).toBeInTheDocument();
  });

  it("creates, edits, and soft-archives a farm on the dashboard", async () => {
    const farm1 = makeFarm();
    let currentFarms: FarmResponse[] = [];

    vi.spyOn(apiClient, "get").mockImplementation(async (url) => {
      if (url === "/users/me") return axiosOk(makeUserMe(["farmer"]));
      if (url === "/farms") return axiosOk(makeListResponse(currentFarms));
      throw new Error(`Unexpected GET ${url}`);
    });
    const postSpy = vi.spyOn(apiClient, "post").mockImplementation(async (url, data) => {
      if (url === "/auth/login") return axiosOk(makeTokenResponse(["farmer"]));
      if (url === "/farms") {
        const created = makeFarm({ name: (data as { name: string }).name });
        currentFarms = [created];
        return axiosOk(created);
      }
      throw new Error(`Unexpected POST ${url}`);
    });
    const patchSpy = vi.spyOn(apiClient, "patch").mockImplementation(async (_url, data) => {
      const updated = makeFarm({ name: (data as { name: string }).name });
      currentFarms = [updated];
      return axiosOk(updated);
    });
    const deleteSpy = vi.spyOn(apiClient, "delete").mockImplementation(async () => {
      currentFarms = [];
      return axiosOk(makeFarm({ is_active: false }));
    });

    // Reset login mock sequence since renderSignedIn adds mockResolvedValueOnce
    postSpy.mockReset().mockImplementation(async (url, data) => {
      if (url === "/auth/login") return axiosOk(makeTokenResponse(["farmer"]));
      if (url === "/farms") {
        const created = makeFarm({ name: (data as { name: string }).name });
        currentFarms = [created];
        return axiosOk(created);
      }
      throw new Error(`Unexpected POST ${url}`);
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    const router = createMemoryRouter(appRoutes, { initialEntries: ["/farmer"] });
    render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    fireEvent.change(screen.getByLabelText("Email or Phone Number"), {
      target: { value: "ramesh@example.in" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "ValidPass#2026" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^Sign In$/i }));

    expect(
      await screen.findByText("You have not added any farms yet."),
    ).toBeInTheDocument();

    // Create farm
    fireEvent.click(screen.getAllByRole("button", { name: "Add Farm" })[0]);
    fireEvent.change(screen.getByLabelText("Farm Name"), {
      target: { value: "East Paddy Field" },
    });
    fireEvent.change(screen.getByLabelText("Total Area (acres)"), {
      target: { value: "4.50" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save Farm" }));

    expect(await screen.findByText("Farm Created")).toBeInTheDocument();
    expect(postSpy).toHaveBeenCalledWith(
      "/farms",
      expect.objectContaining({ name: "East Paddy Field", total_area_acres: "4.50" }),
    );
    expect(postSpy.mock.calls[1][1]).not.toHaveProperty("owner_id");
    expect(await screen.findByText(farm1.name)).toBeInTheDocument();

    // Edit farm
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    fireEvent.change(screen.getByLabelText("Farm Name"), {
      target: { value: "East Paddy Renamed" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));

    expect(await screen.findByText("Farm Updated")).toBeInTheDocument();
    expect(patchSpy).toHaveBeenCalledWith(
      `/farms/${FARM_1_ID}`,
      expect.objectContaining({ name: "East Paddy Renamed" }),
    );

    // Archive farm (with confirmation)
    fireEvent.click(screen.getByRole("button", { name: "Archive" }));
    expect(screen.getByText(/Archive “East Paddy Renamed”\?/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Confirm Archive" }));

    expect(await screen.findByText("Farm Archived")).toBeInTheDocument();
    expect(deleteSpy).toHaveBeenCalledWith(`/farms/${FARM_1_ID}`);
  });

  it("renders farm detail with collapsed Private — Owner Only GPS, manages plots, and surfaces 409 conflicts", async () => {
    const farmNoCoords = makeFarm({ latitude: null, longitude: null });
    let plots: PlotResponse[] = [makePlot()];

    vi.spyOn(apiClient, "get").mockImplementation(async (url) => {
      if (url === "/users/me") return axiosOk(makeUserMe(["farmer"]));
      if (url === `/farms/${FARM_1_ID}`) return axiosOk(farmNoCoords);
      if (url === `/farms/${FARM_1_ID}/plots`) return axiosOk(plots);
      throw new Error(`Unexpected GET ${url}`);
    });

    const postSpy = vi.spyOn(apiClient, "post").mockImplementation(async (url) => {
      if (url === "/auth/login") return axiosOk(makeTokenResponse(["farmer"]));
      if (url === `/farms/${FARM_1_ID}/plots`) {
        throw makeApiError(
          409,
          "DUPLICATE_PLOT_NAME",
          "A plot with this name already exists in this farm.",
        );
      }
      throw new Error(`Unexpected POST ${url}`);
    });
    vi.spyOn(apiClient, "patch").mockImplementation(async (_url, data) => {
      const updated = makePlot({ name: (data as { name: string }).name });
      plots = [updated];
      return axiosOk(updated);
    });
    vi.spyOn(apiClient, "delete").mockImplementation(async () => {
      plots = [];
      return axiosOk(makePlot({ is_active: false }));
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    const router = createMemoryRouter(appRoutes, {
      initialEntries: [`/farmer/farms/${FARM_1_ID}`],
    });
    render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    fireEvent.change(screen.getByLabelText("Email or Phone Number"), {
      target: { value: "ramesh@example.in" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "ValidPass#2026" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^Sign In$/i }));

    expect(await screen.findByRole("heading", { name: "East Paddy Field" })).toBeInTheDocument();
    expect(await screen.findByText("North Plot")).toBeInTheDocument();

    // Private — Owner Only GPS section is collapsed by default
    const gpsToggle = screen.getByRole("button", { name: /Private — Owner Only/i });
    expect(gpsToggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText(/never shown on public pages/i)).not.toBeInTheDocument();
    fireEvent.click(gpsToggle);
    expect(gpsToggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Not provided")).toBeInTheDocument();

    // Create plot hitting 409 DUPLICATE_PLOT_NAME
    fireEvent.click(screen.getByRole("button", { name: "Add Plot" }));
    fireEvent.change(screen.getByLabelText("Plot Name"), {
      target: { value: "North Plot" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save Plot" }));
    expect(
      await screen.findByText(/Unable to Save Plot \(DUPLICATE_PLOT_NAME\)/),
    ).toBeInTheDocument();
    expect(postSpy).toHaveBeenCalledWith(
      `/farms/${FARM_1_ID}/plots`,
      expect.objectContaining({ name: "North Plot" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    // Edit plot
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    fireEvent.change(screen.getByLabelText("Plot Name"), {
      target: { value: "North Plot Updated" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save Plot Changes" }));
    expect(await screen.findByText("Plot Updated")).toBeInTheDocument();

    // Archive plot
    fireEvent.click(screen.getByRole("button", { name: "Archive" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm Archive Plot" }));
    expect(await screen.findByText("Plot Archived")).toBeInTheDocument();
  });

  it("handles 404 farm not found and 409 FARM_ARCHIVED when adding a plot to an archived farm", async () => {
    // 1. 404 generic message (no ownership leakage) AND must NOT request /plots
    const getSpy404 = vi.spyOn(apiClient, "get").mockImplementation(async (url) => {
      if (url === "/users/me") return axiosOk(makeUserMe(["farmer"]));
      throw makeApiError(404, "RESOURCE_NOT_FOUND", "Farm not found.");
    });

    const { unmount } = await renderSignedIn(`/farmer/farms/${FARM_2_ID}`, ["farmer"]);
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "Farm not found or unavailable.",
      }),
    ).toBeInTheDocument();
    expect(
      getSpy404.mock.calls.some(([url]) => String(url).includes("/plots")),
    ).toBe(false);
    unmount();

    // 2. Archived farm displays warning and surfaces 409 FARM_ARCHIVED on plot submit
    vi.restoreAllMocks();
    clearTokens();
    vi.spyOn(apiClient, "get").mockImplementation(async (url) => {
      if (url === "/users/me") return axiosOk(makeUserMe(["farmer"]));
      if (url === `/farms/${FARM_1_ID}`) return axiosOk(makeFarm({ is_active: false }));
      if (url === `/farms/${FARM_1_ID}/plots`) return axiosOk([]);
      throw new Error(`Unexpected GET ${url}`);
    });
    vi.spyOn(apiClient, "post").mockImplementation(async (url) => {
      if (url === "/auth/login") return axiosOk(makeTokenResponse(["farmer"]));
      if (url === `/farms/${FARM_1_ID}/plots`) {
        throw makeApiError(
          409,
          "FARM_ARCHIVED",
          "Cannot create or reactivate a plot under an archived farm.",
        );
      }
      throw new Error(`Unexpected POST ${url}`);
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    const router = createMemoryRouter(appRoutes, {
      initialEntries: [`/farmer/farms/${FARM_1_ID}`],
    });
    render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    fireEvent.change(screen.getByLabelText("Email or Phone Number"), {
      target: { value: "ramesh@example.in" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "ValidPass#2026" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^Sign In$/i }));

    expect(await screen.findByText("Archived Farm")).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: "Add Plot" })[0]);
    fireEvent.change(screen.getByLabelText("Plot Name"), {
      target: { value: "Blocked Plot" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save Plot" }));

    await waitFor(() => {
      expect(
        screen.getByText(/Unable to Save Plot \(FARM_ARCHIVED\)/),
      ).toBeInTheDocument();
    });
  });

  it("decrements to previous page when archiving the last active farm on page 2", async () => {
    const page1Farm = makeFarm({ id: FARM_1_ID, name: "Page One Farm" });
    const page2Farm = makeFarm({ id: FARM_2_ID, name: "Last Farm On Page Two" });
    let archived = false;

    const getSpy = vi.spyOn(apiClient, "get").mockImplementation(async (url, config) => {
      if (url === "/users/me") return axiosOk(makeUserMe(["farmer"]));
      if (url === "/farms") {
        const requestedPage = (config?.params as { page?: number } | undefined)?.page ?? 1;
        if (requestedPage === 2 && !archived) {
          return axiosOk(makeListResponse([page2Farm], { page: 2, page_size: 20, total: 21 }));
        }
        return axiosOk(
          makeListResponse([page1Farm], {
            page: 1,
            page_size: 20,
            total: archived ? 20 : 21,
          }),
        );
      }
      throw new Error(`Unexpected GET ${url}`);
    });
    vi.spyOn(apiClient, "post").mockImplementation(async (url) => {
      if (url === "/auth/login") return axiosOk(makeTokenResponse(["farmer"]));
      throw new Error(`Unexpected POST ${url}`);
    });
    const deleteSpy = vi.spyOn(apiClient, "delete").mockImplementation(async () => {
      archived = true;
      return axiosOk({ ...page2Farm, is_active: false });
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    const router = createMemoryRouter(appRoutes, { initialEntries: ["/farmer"] });
    render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    fireEvent.change(screen.getByLabelText("Email or Phone Number"), {
      target: { value: "ramesh@example.in" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "ValidPass#2026" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^Sign In$/i }));

    expect(await screen.findByText("Page One Farm")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByText("Last Farm On Page Two")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Archive" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm Archive" }));

    expect(await screen.findByText("Farm Archived")).toBeInTheDocument();
    expect(deleteSpy).toHaveBeenCalledWith(`/farms/${FARM_2_ID}`);
    expect(await screen.findByText("Page One Farm")).toBeInTheDocument();
    expect(screen.getByText(/Page 1 of 1 \(20 farms total\)/)).toBeInTheDocument();
    expect(getSpy).toHaveBeenLastCalledWith("/farms", {
      params: { page: 1, page_size: 20, include_archived: false },
    });
  });
});
