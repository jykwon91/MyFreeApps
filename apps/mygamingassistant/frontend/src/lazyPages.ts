import { lazy } from "react";

// GameGrid (the entry route) and NotFound stay in the main chunk; every other core page
// loads on first visit. Kept out of routes.tsx so that file only exports routes. A chunk
// that fails to load reaches the router's errorElement (withRouteErrorBoundary in
// App.tsx), which offers a retry. The WoW pages lazy-load in games/wow-forever/routes.tsx.
export const LineupDetail = lazy(() => import("@/pages/LineupDetail"));
export const LineupPackages = lazy(() => import("@/pages/LineupPackages"));
export const LineupUpload = lazy(() => import("@/pages/LineupUpload"));
export const LiveCs2 = lazy(() => import("@/pages/LiveCs2"));
export const LiveCs2Calibrate = lazy(() => import("@/pages/LiveCs2Calibrate"));
export const LiveCs2Setup = lazy(() => import("@/pages/LiveCs2Setup"));
export const MapGrid = lazy(() => import("@/pages/MapGrid"));
export const MapPage = lazy(() => import("@/pages/MapPage"));
export const Review = lazy(() => import("@/pages/Review"));
export const Security = lazy(() => import("@/pages/Security"));
export const Settings = lazy(() => import("@/pages/Settings"));
export const Sources = lazy(() => import("@/pages/Sources"));
export const ZoneEditPage = lazy(() => import("@/pages/ZoneEditPage"));
export const Login = lazy(() => import("@/pages/Login"));
export const ForgotPassword = lazy(() => import("@/pages/ForgotPassword"));
export const ResetPassword = lazy(() => import("@/pages/ResetPassword"));
export const VerifyEmail = lazy(() => import("@/pages/VerifyEmail"));
