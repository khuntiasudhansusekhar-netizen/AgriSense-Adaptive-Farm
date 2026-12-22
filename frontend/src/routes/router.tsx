import { createBrowserRouter, type RouteObject } from "react-router-dom";

import { PLATFORM_MODULES } from "@/config/modules";
import { RootLayout } from "@/layouts/RootLayout";
import { HomePage } from "@/pages/HomePage";
import { ModulePlaceholderPage } from "@/pages/ModulePlaceholderPage";
import { NotFoundPage } from "@/pages/NotFoundPage";

export const appRoutes: RouteObject[] = [
  {
    path: "/",
    element: <RootLayout />,
    children: [
      { index: true, element: <HomePage /> },
      ...PLATFORM_MODULES.map((mod) => ({
        path: mod.path.replace(/^\//, ""),
        element: <ModulePlaceholderPage module={mod} />,
      })),
      { path: "*", element: <NotFoundPage /> },
    ],
  },
];

export const router = createBrowserRouter(appRoutes);
