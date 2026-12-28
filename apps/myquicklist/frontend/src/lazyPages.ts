import { lazy } from "react";

// Capture (the entry route) and NotFound stay in the main chunk; every other page
// loads on first visit. Add each new page here and wrap its route in inShell()
// or standalone() in routes.tsx. Kept out of routes.tsx so that file only
// exports routes. A chunk that fails to load reaches the router's errorElement
// (withRouteErrorBoundary in App.tsx), which offers a retry.
export const Lists = lazy(() => import("@/pages/Lists"));
export const Security = lazy(() => import("@/pages/Security"));
export const Login = lazy(() => import("@/pages/Login"));
export const ForgotPassword = lazy(() => import("@/pages/ForgotPassword"));
export const ResetPassword = lazy(() => import("@/pages/ResetPassword"));
export const VerifyEmail = lazy(() => import("@/pages/VerifyEmail"));
