import { createBrowserRouter, type RouteObject } from "react-router-dom";

import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { PLATFORM_MODULES } from "@/config/modules";
import { RootLayout } from "@/layouts/RootLayout";
import { FarmDetailPage } from "@/pages/FarmDetailPage";
import { FarmerDashboardPage } from "@/pages/FarmerDashboardPage";
import { HomePage } from "@/pages/HomePage";
import { LoginPage } from "@/pages/LoginPage";
import { ModulePlaceholderPage } from "@/pages/ModulePlaceholderPage";
import { NotFoundPage } from "@/pages/NotFoundPage";
import { ProfilePage } from "@/pages/ProfilePage";
import { RegisterPage } from "@/pages/RegisterPage";
import { VendorDashboardPage } from "@/pages/VendorDashboardPage";

export const appRoutes: RouteObject[] = [
  {
    path: "/",
    element: <RootLayout />,
    children: [
      { index: true, element: <HomePage /> },
      { path: "login", element: <LoginPage /> },
      { path: "register", element: <RegisterPage /> },
      {
        path: "profile",
        element: (
          <ProtectedRoute>
            <ProfilePage />
          </ProtectedRoute>
        ),
      },
      {
        path: "farmer",
        element: (
          <ProtectedRoute allowedRoles={["farmer"]}>
            <FarmerDashboardPage />
          </ProtectedRoute>
        ),
      },
      {
        path: "farmer/farms/:farmId",
        element: (
          <ProtectedRoute allowedRoles={["farmer"]}>
            <FarmDetailPage />
          </ProtectedRoute>
        ),
      },
      {
        path: "vendor",
        element: (
          <ProtectedRoute allowedRoles={["vendor"]}>
            <VendorDashboardPage />
          </ProtectedRoute>
        ),
      },
      ...PLATFORM_MODULES.filter(
        (mod) => mod.id !== "farmer" && mod.id !== "vendor",
      ).map((mod) => ({
        path: mod.path.replace(/^\//, ""),
        element: mod.allowedRoles ? (
          <ProtectedRoute allowedRoles={mod.allowedRoles}>
            <ModulePlaceholderPage module={mod} />
          </ProtectedRoute>
        ) : (
          <ModulePlaceholderPage module={mod} />
        ),
      })),
      { path: "*", element: <NotFoundPage /> },
    ],
  },
];

export const router = createBrowserRouter(appRoutes);
