import { type ReactElement } from "react";
import { type RouteObject } from "react-router-dom";
import { AuthPageRouteFallback, LazyRoute, SettingsPage, StandaloneLayout, Support } from "@platform/ui";
import RootLayout from "@/RootLayout";
import Home from "@/pages/Home";
import NotFound from "@/pages/NotFound";
import {
  History,
  HistorySession,
  Practice,
  ForgotPassword,
  Login,
  OnboardingLanguage,
  OnboardingLevel,
  Register,
  ResetPassword,
  Scenarios,
  Security,
  VerifyEmail,
} from "@/lazyPages";
import ShellRouteFallback from "@/components/routing/ShellRouteFallback";


function inShell(page: ReactElement): ReactElement {
  return <LazyRoute fallback={<ShellRouteFallback />}>{page}</LazyRoute>;
}

function standalone(page: ReactElement): ReactElement {
  return <LazyRoute fallback={<AuthPageRouteFallback />}>{page}</LazyRoute>;
}

// Multi-user app -- self-serve /register route enabled (mirrors MyRecipes).
// Add app-specific authenticated routes inside the RootLayout children array.

export const routes: RouteObject[] = [
  {
    element: <RootLayout />,
    children: [
      { index: true, element: <Home /> },
      { path: "/onboarding/language", element: inShell(<OnboardingLanguage />) },
      { path: "/onboarding/level", element: inShell(<OnboardingLevel />) },
      { path: "/scenarios", element: inShell(<Scenarios />) },
      { path: "/practice", element: inShell(<Practice />) },
      { path: "/history", element: inShell(<History />) },
      { path: "/history/:sessionId", element: inShell(<HistorySession />) },
      { path: "/settings", element: <SettingsPage /> },
      { path: "/security", element: inShell(<Security />) },
    ],
  },
  // Pages outside the shell. StandaloneLayout gives each its one main landmark.
  {
    element: <StandaloneLayout />,
    children: [
      // Public support / donation page — standalone (no shell, no auth).
      { path: "/support-myfreeapps", element: <Support appName="MyLanguageTutor" /> },
      { path: "/login", element: standalone(<Login />) },
      { path: "/register", element: standalone(<Register />) },
      { path: "/forgot-password", element: standalone(<ForgotPassword />) },
      { path: "/reset-password", element: standalone(<ResetPassword />) },
      { path: "/verify-email", element: standalone(<VerifyEmail />) },
      { path: "*", element: <NotFound /> },
    ],
  },
];
