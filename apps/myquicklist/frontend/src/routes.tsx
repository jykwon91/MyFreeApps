import { type ReactElement } from "react";
import { type RouteObject } from "react-router-dom";
import { AuthPageRouteFallback, LazyRoute, SettingsPage, StandaloneLayout, Support } from "@platform/ui";
import Capture from "@/pages/Capture";
import NotFound from "@/pages/NotFound";
import RootLayout from "@/RootLayout";
import { ForgotPassword, Lists, Login, ResetPassword, Security, VerifyEmail } from "@/lazyPages";
import ShellRouteFallback from "@/components/routing/ShellRouteFallback";

function inShell(page: ReactElement): ReactElement {
  return <LazyRoute fallback={<ShellRouteFallback />}>{page}</LazyRoute>;
}

function standalone(page: ReactElement): ReactElement {
  return <LazyRoute fallback={<AuthPageRouteFallback />}>{page}</LazyRoute>;
}

// Single-user app: no /register route.

export const routes: RouteObject[] = [
  {
    element: <RootLayout />,
    children: [
      { index: true, element: <Capture /> },
      { path: "/lists", element: inShell(<Lists />) },
      { path: "/settings", element: <SettingsPage /> },
      { path: "/security", element: inShell(<Security />) },
    ],
  },
  // Pages outside the shell. StandaloneLayout gives each its one main landmark.
  {
    element: <StandaloneLayout />,
    children: [
      // Public support / donation page — standalone (no shell, no auth).
      { path: "/support-myfreeapps", element: <Support appName="MyQuickList" /> },
      { path: "/login", element: standalone(<Login />) },
      { path: "/forgot-password", element: standalone(<ForgotPassword />) },
      { path: "/reset-password", element: standalone(<ResetPassword />) },
      { path: "/verify-email", element: standalone(<VerifyEmail />) },
      { path: "*", element: <NotFound /> },
    ],
  },
];
