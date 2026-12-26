import type { ReactElement } from "react";
import { Navigate, type RouteObject } from "react-router-dom";
import { AuthPageRouteFallback, AuthRequired, LazyRoute, StandaloneLayout, Support } from "@platform/ui";
import GameGrid from "@/pages/GameGrid";
import NotFound from "@/pages/NotFound";
import {
  ForgotPassword,
  LineupDetail,
  LineupPackages,
  LineupUpload,
  LiveCs2,
  LiveCs2Calibrate,
  LiveCs2Setup,
  Login,
  MapGrid,
  MapPage,
  ResetPassword,
  Review,
  Security,
  Settings,
  Sources,
  VerifyEmail,
  ZoneEditPage,
} from "@/lazyPages";
import LineupDetailSkeleton from "@/components/lineup/LineupDetailSkeleton";
import MapPageSkeleton from "@/components/map/MapPageSkeleton";
import ShellRouteFallback from "@/components/routing/ShellRouteFallback";
import RootLayout from "@/RootLayout";
import { canSignIn } from "@/lib/canSignIn";
import { isReadOnly } from "@/lib/readOnly";
import { wowForeverRoutes } from "@/games/wow-forever/routes";

// Read-only sessions (lib/readOnly.ts): serve-only prod mounts no write
// routers, account routes, registration or password reset, and the Discord
// Activity has no sign-in in v1. Forgot / reset / verify would dead-end, so they
// redirect to the public home, and the write <AuthRequired> routes below are
// `unavailable` (redirect home too). /login and /security follow canSignIn()
// instead: serve-only keeps the operator's sign-in (unlinked) for triage + 2FA.
// In full-auth mode every page resolves unchanged.
const readOnly = isReadOnly();
const signInUnavailable = !canSignIn();

function inShell(page: ReactElement, fallback: ReactElement = <ShellRouteFallback />): ReactElement {
  return <LazyRoute fallback={fallback}>{page}</LazyRoute>;
}

function standalone(page: ReactElement): ReactElement {
  return <LazyRoute fallback={<AuthPageRouteFallback />}>{page}</LazyRoute>;
}

function authPageElement(page: ReactElement): ReactElement {
  return readOnly ? <Navigate to="/" replace /> : page;
}

function signInPageElement(page: ReactElement): ReactElement {
  return signInUnavailable ? <Navigate to="/" replace /> : page;
}

// MGA is single-user — no /register route.
//
// MGA uses public-read / auth-write — anyone can browse the lineup library,
// only the operator can mutate content. Public routes render inline; gated
// routes are wrapped in <AuthRequired> which shows a Sign-in CTA when not
// authenticated.
//
// See apps/mygamingassistant/CLAUDE.md → Authentication Model.
//
// Tauri note: The `/live/cs2` and `/live/cs2/setup` routes are mounted for
// ALL builds (web + desktop) so the routes resolve; the page components
// themselves runtime-gate via `isTauri()` and render a "desktop-only
// feature" placeholder in the web bundle.

export const routes: RouteObject[] = [
  {
    element: <RootLayout />,
    children: [
      // Public routes — anyone can browse.
      { index: true, element: <GameGrid /> },
      { path: "/packages", element: inShell(<LineupPackages />) },
      { path: "/live/cs2", element: inShell(<LiveCs2 />) },
      // Direct-link for a single lineup — public for accepted lineups;
      // operator can also reach pending_review/hidden via the admin fallback.
      // Must come BEFORE /:gameSlug so "/lineups/..." doesn't match as a game slug.
      { path: "/lineups/:id", element: inShell(<LineupDetail />, <LineupDetailSkeleton />) },
      // Companion-game pages (api-client constants/companionGames.ts) — also BEFORE /:gameSlug.
      ...wowForeverRoutes,
      { path: "/:gameSlug", element: inShell(<MapGrid />) },
      { path: "/:gameSlug/:mapSlug", element: inShell(<MapPage />, <MapPageSkeleton />) },

      // Auth-required — operator only. Each is wrapped in <AuthRequired>
      // with a tailored ``action`` string so the fallback explains exactly
      // what signing in unlocks.
      {
        path: "/lineups/new",
        element: (
          <AuthRequired action="upload a new lineup" unavailable={readOnly}>
            {inShell(<LineupUpload />)}
          </AuthRequired>
        ),
      },
      {
        path: "/sources",
        element: (
          <AuthRequired action="manage video sources" unavailable={readOnly}>
            {inShell(<Sources />)}
          </AuthRequired>
        ),
      },
      {
        path: "/review",
        element: (
          <AuthRequired action="review pending lineups" unavailable={readOnly}>
            {inShell(<Review />)}
          </AuthRequired>
        ),
      },
      {
        path: "/live/cs2/setup",
        element: (
          <AuthRequired action="install the GSI config" unavailable={readOnly}>
            {inShell(<LiveCs2Setup />)}
          </AuthRequired>
        ),
      },
      {
        path: "/live/cs2/calibrate",
        element: (
          <AuthRequired action="calibrate the minimap CV pipeline" unavailable={readOnly}>
            {inShell(<LiveCs2Calibrate />)}
          </AuthRequired>
        ),
      },
      {
        // Note: this MUST come AFTER `/:gameSlug/:mapSlug` so the more
        // specific path doesn't shadow the plan-mode map view.
        path: "/:gameSlug/:mapSlug/zones/edit",
        element: (
          <AuthRequired action="edit map zones" unavailable={readOnly}>
            {inShell(<ZoneEditPage />, <MapPageSkeleton />)}
          </AuthRequired>
        ),
      },
      {
        path: "/settings",
        element: (
          <AuthRequired action="manage your account" unavailable={readOnly}>
            {inShell(<Settings />)}
          </AuthRequired>
        ),
      },
      {
        path: "/security",
        element: (
          <AuthRequired action="manage account security" unavailable={signInUnavailable}>
            {inShell(<Security />)}
          </AuthRequired>
        ),
      },
    ],
  },
  // Pages outside every shell. StandaloneLayout gives each its one main landmark.
  {
    element: <StandaloneLayout />,
    children: [
      // Public support / donation page — standalone (no shell, no auth). Available
      // in serve_only too (no auth API calls; showTransparency=false).
      // showTransparency=false: MGA serves from Cloudflare R2, not the shared MinIO,
      // so it can't read the shared cost-transparency object. Donation CTA + story +
      // video still render; the cost widget is omitted. See platform_shared/services/
      // transparency + memory/project_mga_prod_storage_r2.md.
      { path: "/support-myfreeapps", element: <Support appName="MyGamingAssistant" showTransparency={false} /> },
      { path: "/login", element: signInPageElement(standalone(<Login />)) },
      { path: "/forgot-password", element: authPageElement(standalone(<ForgotPassword />)) },
      { path: "/reset-password", element: authPageElement(standalone(<ResetPassword />)) },
      { path: "/verify-email", element: authPageElement(standalone(<VerifyEmail />)) },
      { path: "*", element: <NotFound /> },
    ],
  },
];
