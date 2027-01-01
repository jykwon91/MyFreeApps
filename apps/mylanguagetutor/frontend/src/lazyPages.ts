import { lazy } from "react";

// Home (the entry route) and NotFound stay in the main chunk; every other page
// loads on first visit. Kept out of routes.tsx so that file only exports routes. A chunk that fails to load reaches the router's
// errorElement (withRouteErrorBoundary in App.tsx), which offers a retry.
export const OnboardingLanguage = lazy(() => import("@/pages/OnboardingLanguage"));
export const OnboardingLevel = lazy(() => import("@/pages/OnboardingLevel"));
export const Scenarios = lazy(() => import("@/pages/Scenarios"));
export const Practice = lazy(() => import("@/pages/Practice"));
export const Security = lazy(() => import("@/pages/Security"));
export const Login = lazy(() => import("@/pages/Login"));
export const Register = lazy(() => import("@/pages/Register"));
export const ForgotPassword = lazy(() => import("@/pages/ForgotPassword"));
export const ResetPassword = lazy(() => import("@/pages/ResetPassword"));
export const VerifyEmail = lazy(() => import("@/pages/VerifyEmail"));
export const History = lazy(() => import("@/pages/History"));
export const HistorySession = lazy(() => import("@/pages/HistorySession"));
