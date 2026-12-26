import { type ReactElement } from "react";
import { type RouteObject } from "react-router-dom";
import { AuthPageRouteFallback, LazyRoute, SettingsPage, StandaloneLayout, Support } from "@platform/ui";
import Home from "@/pages/Home";
import NotFound from "@/pages/NotFound";
import RootLayout from "@/RootLayout";
import { ForgotPassword, Login, ResetPassword, Security, VerifyEmail } from "@/lazyPages";
import ShellRouteFallback from "@/components/routing/ShellRouteFallback";

function inShell(page: ReactElement): ReactElement {
  return <LazyRoute fallback={<ShellRouteFallback />}>{page}</LazyRoute>;
}

function standalone(page: ReactElement): ReactElement {
  return <LazyRoute fallback={<AuthPageRouteFallback />}>{page}</LazyRoute>;
}

// Scaffolded app -- single-user, no /register route.
// Add app-specific authenticated routes inside the RootLayout children array.

export const routes: RouteObject[] = [
  {
    element: <RootLayout />,
    children: [
      { index: true, element: <Home /> },
      { path: "/settings", element: <SettingsPage /> },
      { path: "/security", element: inShell(<Security />) },
    ],
  },
  // Pages outside the shell. StandaloneLayout gives each its one main landmark.
  {
    element: <StandaloneLayout />,
    children: [
      // Public support / donation page — standalone (no shell, no auth).
      { path: "/support-myfreeapps", element: <Support appName="__APP_DISPLAY_NAME__" /> },
      { path: "/login", element: standalone(<Login />) },
      { path: "/forgot-password", element: standalone(<ForgotPassword />) },
      { path: "/reset-password", element: standalone(<ResetPassword />) },
      { path: "/verify-email", element: standalone(<VerifyEmail />) },
      { path: "*", element: <NotFound /> },
    ],
  },
];
