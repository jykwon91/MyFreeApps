import { type ReactElement } from "react";
import { Navigate, type RouteObject } from "react-router-dom";
import { AuthPageRouteFallback, LazyRoute, StandaloneLayout, Support } from "@platform/ui";
import NotFound from "@/pages/NotFound";
import {
  AdminDashboard,
  AdminInvites,
  Analyze,
  ApplicationDetail,
  Applications,
  Companies,
  CompanyDetail,
  Dashboard,
  DemoUsers,
  Discover,
  Documents,
  ForgotPassword,
  Login,
  People,
  Profile,
  Register,
  ResetPassword,
  ResumeRefinement,
  Security,
  Settings,
  VerifyEmail,
} from "@/lazyPages";
import ShellRouteFallback from "@/components/routing/ShellRouteFallback";
import DashboardSkeleton from "@/features/dashboard/DashboardSkeleton";
import RootLayout from "@/RootLayout";
import RequireSuperuser from "@/components/RequireSuperuser";
import { ADMIN_ROUTES } from "@/constants/admin-routes";

function inShell(page: ReactElement, fallback: ReactElement = <ShellRouteFallback />): ReactElement {
  return <LazyRoute fallback={fallback}>{page}</LazyRoute>;
}

function standalone(page: ReactElement): ReactElement {
  return <LazyRoute fallback={<AuthPageRouteFallback />}>{page}</LazyRoute>;
}

export const routes: RouteObject[] = [
  {
    element: <RootLayout />,
    children: [
      { index: true, element: <Navigate to="/dashboard" replace /> },
      { path: "/dashboard", element: inShell(<Dashboard />, <DashboardSkeleton />) },
      { path: "/analyze", element: inShell(<Analyze />) },
      { path: "/discover", element: inShell(<Discover />) },
      { path: "/applications", element: inShell(<Applications />) },
      { path: "/applications/:id", element: inShell(<ApplicationDetail />) },
      { path: "/companies", element: inShell(<Companies />) },
      { path: "/companies/:id", element: inShell(<CompanyDetail />) },
      { path: "/people", element: inShell(<People />) },
      { path: "/documents", element: inShell(<Documents />) },
      { path: "/resume", element: inShell(<ResumeRefinement />) },
      { path: "/profile", element: inShell(<Profile />) },
      { path: "/settings", element: inShell(<Settings />) },
      { path: "/security", element: inShell(<Security />) },
      {
        path: ADMIN_ROUTES.DASHBOARD,
        element: inShell(
          <RequireSuperuser>
            <AdminDashboard />
          </RequireSuperuser>,
        ),
      },
      {
        path: ADMIN_ROUTES.DEMO_USERS,
        element: inShell(
          <RequireSuperuser>
            <DemoUsers />
          </RequireSuperuser>,
        ),
      },
      {
        path: ADMIN_ROUTES.INVITES,
        element: inShell(
          <RequireSuperuser>
            <AdminInvites />
          </RequireSuperuser>,
        ),
      },
    ],
  },
  // Pages outside the shell. StandaloneLayout gives each its one main landmark.
  {
    element: <StandaloneLayout />,
    children: [
      // Public support / donation page — standalone (no shell, no auth).
      { path: "/support-myfreeapps", element: <Support appName="MyJobHunter" /> },
      { path: "/login", element: standalone(<Login />) },
      { path: "/register", element: standalone(<Register />) },
      { path: "/forgot-password", element: standalone(<ForgotPassword />) },
      { path: "/reset-password", element: standalone(<ResetPassword />) },
      { path: "/verify-email", element: standalone(<VerifyEmail />) },
      { path: "*", element: <NotFound /> },
    ],
  },
];
