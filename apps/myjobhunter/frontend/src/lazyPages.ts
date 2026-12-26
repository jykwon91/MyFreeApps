import { lazy } from "react";

// Only NotFound stays in the main chunk; every other page loads on first visit. Kept out of
// routes.tsx so that file only exports routes. A chunk that fails to load reaches the router's
// errorElement (withRouteErrorBoundary in App.tsx), which offers a retry.
export const Dashboard = lazy(() => import("@/pages/Dashboard"));
export const Analyze = lazy(() => import("@/pages/Analyze"));
export const Discover = lazy(() => import("@/pages/Discover"));
export const Applications = lazy(() => import("@/pages/Applications"));
export const ApplicationDetail = lazy(() => import("@/pages/ApplicationDetail"));
export const Companies = lazy(() => import("@/pages/Companies"));
export const CompanyDetail = lazy(() => import("@/pages/CompanyDetail"));
export const Documents = lazy(() => import("@/pages/Documents"));
export const People = lazy(() => import("@/pages/People"));
export const Profile = lazy(() => import("@/pages/Profile"));
export const ResumeRefinement = lazy(() => import("@/pages/ResumeRefinement"));
export const Security = lazy(() => import("@/pages/Security"));
export const Settings = lazy(() => import("@/pages/Settings"));
export const Login = lazy(() => import("@/pages/Login"));
export const Register = lazy(() => import("@/pages/Register"));
export const ForgotPassword = lazy(() => import("@/pages/ForgotPassword"));
export const ResetPassword = lazy(() => import("@/pages/ResetPassword"));
export const VerifyEmail = lazy(() => import("@/pages/VerifyEmail"));
export const AdminDashboard = lazy(() => import("@/pages/admin/AdminDashboard"));
export const DemoUsers = lazy(() => import("@/pages/admin/DemoUsers"));
export const AdminInvites = lazy(() => import("@/pages/admin/Invites"));
