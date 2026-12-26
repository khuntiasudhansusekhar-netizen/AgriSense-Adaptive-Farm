import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { formatINR } from "@/lib/format";
import { appRoutes } from "@/routes/router";
import { apiClient } from "@/services/apiClient";
import type { ApiClientError, HealthResponse } from "@/types/api";

const MOCK_HEALTH_PAYLOAD: HealthResponse = {
  status: "ok",
  service: "AgriSense Adaptive Farm",
  version: "0.1.0",
  environment: "development",
  default_currency: "INR",
  iot_simulator_mode: true,
  physical_pump_automation_enabled: false,
  auto_irrigation_enabled: false,
  regulated_inputs_enabled: false,
  timestamp_utc: "2026-12-21T10:30:00Z",
};

const MOCK_AXIOS_RESPONSE = {
  data: MOCK_HEALTH_PAYLOAD,
  status: 200,
  statusText: "OK",
  headers: { "x-request-id": "req_test123456" },
  config: {},
};

function renderRoute(initialEntry = "/") {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const router = createMemoryRouter(appRoutes, {
    initialEntries: [initialEntry],
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

describe("AgriSense Frontend Foundation (Task 2.5)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("shows loading state while checking backend health", () => {
    vi.spyOn(apiClient, "get").mockImplementation(
      () => new Promise(() => {}),
    );

    renderRoute("/");
    expect(screen.getByText("Checking FastAPI backend connection…")).toBeInTheDocument();
    expect(screen.getByText("Checking…")).toBeInTheDocument();
  });

  it("displays connected backend data and disabled safety flags", async () => {
    vi.spyOn(apiClient, "get").mockResolvedValue(MOCK_AXIOS_RESPONSE);

    renderRoute("/");

    expect(await screen.findByText("Connected")).toBeInTheDocument();
    expect(screen.getByText("v0.1.0")).toBeInTheDocument();
    expect(screen.getByText("INR (₹)")).toBeInTheDocument();
    expect(screen.getByText("SIMULATED (ON)")).toBeInTheDocument();
    expect(screen.getAllByText("DISABLED")).toHaveLength(2);
    expect(screen.getByText("GATED (DISABLED)")).toBeInTheDocument();
    expect(screen.getByText("req_test123456")).toBeInTheDocument();
  });

  it("shows offline error alert and retries when backend is unreachable", async () => {
    const offlineError = new Error("Cannot reach the FastAPI backend.") as ApiClientError;
    offlineError.code = "NETWORK_ERROR";
    offlineError.requestId = "req_err999";

    const spy = vi
      .spyOn(apiClient, "get")
      .mockRejectedValueOnce(offlineError)
      .mockResolvedValueOnce(MOCK_AXIOS_RESPONSE);

    renderRoute("/");

    expect(await screen.findByText("Backend Offline")).toBeInTheDocument();
    expect(screen.getByText(/Unable to reach backend \(NETWORK_ERROR\)/)).toBeInTheDocument();
    expect(screen.getByText("req_err999")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Retry Connection/i }));

    await waitFor(() => {
      expect(screen.getByText("Connected")).toBeInTheDocument();
    });
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it("renders public marketplace placeholder and protects role module routes", async () => {
    vi.spyOn(apiClient, "get").mockResolvedValue(MOCK_AXIOS_RESPONSE);

    const { unmount: unmountMarket } = renderRoute("/marketplace");
    expect(screen.getByText("Planned – Not Yet Implemented")).toBeInTheDocument();
    unmountMarket();

    for (const path of [
      "/farmer",
      "/smart-farm",
      "/irrigation",
      "/vendor",
      "/buyer",
      "/admin",
    ]) {
      const { unmount } = renderRoute(path);
      expect(await screen.findByRole("heading", { name: "Sign In" })).toBeInTheDocument();
      unmount();
    }
  });

  it("renders 404 page for unknown routes", () => {
    vi.spyOn(apiClient, "get").mockResolvedValue(MOCK_AXIOS_RESPONSE);

    renderRoute("/no-such-page");
    expect(screen.getByText("404 — Page Not Found")).toBeInTheDocument();
  });

  it("formats INR amounts accurately", () => {
    expect(formatINR("1250.50")).toContain("1,250.50");
    expect(formatINR(100000)).toContain("1,00,000.00");
    expect(formatINR("not-a-number")).toBe("₹0.00");
  });
});
