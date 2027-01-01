import { Suspense, type ReactElement } from "react";
import { BrowserRouter, Route, Navigate } from "react-router-dom";
import { Provider } from "react-redux";
import { store } from "@/shared/store";
import { AuthPageRouteFallback, LazyRoute, StandaloneLayout, StepUpModal, Support, useIsAuthenticated } from "@platform/ui";
import Layout from "@/app/components/Layout";
import ShellRouteFallback from "@/shared/components/ShellRouteFallback";
import DashboardRouteFallback from "@/app/features/dashboard/DashboardRouteFallback";
import RequireRole from "@/shared/components/RequireRole";
import RequireOrg from "@/shared/components/RequireOrg";
import RequireOnboardingNeeded from "@/shared/components/RequireOnboardingNeeded";
import RequireOrgRole from "@/shared/components/RequireOrgRole";
import ErrorBoundary from "@/shared/components/ErrorBoundary";
import ReportedRoutes from "@/shared/components/ReportedRoutes";
import { Toaster } from "@platform/ui";
import Forbidden from "@/app/pages/Forbidden";

import AdminSkeleton from "@/admin/components/AdminSkeleton";
import {
  About,
  Admin,
  Analytics,
  ApplicantDetail,
  Applicants,
  AttributionReview,
  Budget,
  Calendar,
  CashFlow,
  CostMonitoring,
  Dashboard,
  Demo,
  Documents,
  FinancialAccounts,
  ForgotPassword,
  Inquiries,
  InquiryDetail,
  InsurancePolicies,
  InsurancePolicyDetail,
  Integrations,
  Investments,
  InviteAccept,
  LeaseDetail,
  LeaseNew,
  LeaseTemplateDetail,
  LeaseTemplates,
  Leases,
  ListingDetail,
  Listings,
  Login,
  Members,
  MonthlyExpenses,
  MortgagePayoff,
  Mortgages,
  NetWorth,
  OAuthCallback,
  Onboarding,
  PendingReceipts,
  PersonalFinances,
  PlaidOAuthReturn,
  PlaidPhoneReturn,
  PrivacyPolicy,
  Properties,
  PublicInquiryForm,
  PublicWelcomeManual,
  Reconciliation,
  Register,
  ReplyTemplates,
  ResetPassword,
  Savings,
  Security,
  SmsConsents,
  SmsSignup,
  SmsSignupLink,
  SpendingCategories,
  SystemHealth,
  TaxDocuments,
  TaxReport,
  TaxReturnDetail,
  TaxReturns,
  TaxReview,
  Tenants,
  TermsOfService,
  Transactions,
  UserActivity,
  UtilityPlans,
  VendorDetail,
  Vendors,
  VerifyEmail,
  WelcomeManualDetail,
  WelcomeManuals,
  AdminLayout,
} from "@/lazyPages";

function inShell(page: ReactElement): ReactElement {
  return <LazyRoute fallback={<ShellRouteFallback />}>{page}</LazyRoute>;
}

function standalone(page: ReactElement): ReactElement {
  return <LazyRoute fallback={<AuthPageRouteFallback />}>{page}</LazyRoute>;
}

function RequireAuth({ children }: { children: React.ReactNode }) {
  const authenticated = useIsAuthenticated();
  return authenticated ? <>{children}</> : <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <Provider store={store}>
      <ErrorBoundary>
        <Toaster />
        <StepUpModal />
        <BrowserRouter>
          <ReportedRoutes>
            {/* Pages outside Layout and AdminLayout. StandaloneLayout gives each its one main landmark. */}
            <Route element={<StandaloneLayout />}>
              <Route path="/login" element={standalone(<Login />)} />
              <Route path="/register" element={standalone(<Register />)} />
              <Route path="/privacy" element={standalone(<PrivacyPolicy />)} />
              <Route path="/terms" element={standalone(<TermsOfService />)} />
              <Route path="/about" element={standalone(<About />)} />
              <Route path="/sms-signup" element={standalone(<SmsSignup />)} />
              <Route path="/sms-signup/:token" element={standalone(<SmsSignupLink />)} />
              <Route path="/support-myfreeapps" element={<Support appName="MyBookkeeper" />} />
              <Route path="/forgot-password" element={standalone(<ForgotPassword />)} />
              <Route path="/reset-password" element={standalone(<ResetPassword />)} />
              <Route path="/invite/:token" element={standalone(<InviteAccept />)} />
              <Route path="/oauth-callback" element={standalone(<OAuthCallback />)} />
              <Route path="/verify-email" element={standalone(<VerifyEmail />)} />
              {/* Where Safari lands when an OAuth bank's return link doesn't open the iPhone app. */}
              <Route path="/mobile/plaid-oauth" element={standalone(<PlaidPhoneReturn />)} />
              {/* Public inquiry form (T0) — unauthenticated, no Layout. */}
              <Route path="/apply/:slug" element={standalone(<PublicInquiryForm />)} />
              {/* Public PIN-protected welcome manual guide — unauthenticated, no Layout. */}
              <Route path="/guide/:token" element={standalone(<PublicWelcomeManual />)} />
              <Route
                path="/onboarding"
                element={
                  <RequireAuth>
                    <RequireOnboardingNeeded>
                      {standalone(<Onboarding />)}
                    </RequireOnboardingNeeded>
                  </RequireAuth>
                }
              />
            </Route>
            <Route
              path="/"
              element={
                <RequireAuth>
                  <RequireOrg>
                    <Layout />
                  </RequireOrg>
                </RequireAuth>
              }
            >
              <Route
                index
                element={
                  <LazyRoute fallback={<DashboardRouteFallback />}>
                    <Dashboard />
                  </LazyRoute>
                }
              />
              <Route path="transactions" element={inShell(<Transactions />)} />
              <Route path="documents" element={inShell(<Documents />)} />
              <Route path="properties" element={inShell(<Properties />)} />
              <Route path="listings" element={inShell(<Listings />)} />
              <Route path="listings/:listingId" element={inShell(<ListingDetail />)} />
              <Route path="welcome-manuals" element={inShell(<WelcomeManuals />)} />
              <Route path="welcome-manuals/:manualId" element={inShell(<WelcomeManualDetail />)} />
              <Route path="calendar" element={inShell(<Calendar />)} />
              <Route path="inquiries" element={inShell(<Inquiries />)} />
              <Route path="inquiries/:inquiryId" element={inShell(<InquiryDetail />)} />
              <Route path="applicants" element={inShell(<Applicants />)} />
              <Route path="applicants/:applicantId" element={inShell(<ApplicantDetail />)} />
              <Route path="tenants" element={inShell(<Tenants />)} />
              <Route path="tenants/:applicantId" element={inShell(<ApplicantDetail />)} />
              <Route path="sms-consents" element={inShell(<SmsConsents />)} />
              <Route path="leases" element={inShell(<Leases />)} />
              <Route path="leases/new" element={inShell(<LeaseNew />)} />
              <Route path="leases/:leaseId" element={inShell(<LeaseDetail />)} />
              <Route path="lease-templates" element={inShell(<LeaseTemplates />)} />
              <Route path="lease-templates/:templateId" element={inShell(<LeaseTemplateDetail />)} />
              <Route path="vendors" element={inShell(<Vendors />)} />
              <Route path="vendors/:vendorId" element={inShell(<VendorDetail />)} />
              <Route path="insurance-policies" element={inShell(<InsurancePolicies />)} />
              <Route path="insurance-policies/:policyId" element={inShell(<InsurancePolicyDetail />)} />
              <Route path="mortgages" element={inShell(<Mortgages />)} />
              <Route path="mortgages/payoff" element={inShell(<MortgagePayoff />)} />
              <Route path="financial-accounts" element={inShell(<FinancialAccounts />)} />
              <Route path="net-worth" element={inShell(<NetWorth />)} />
              <Route path="investments" element={inShell(<Investments />)} />
              <Route path="budget" element={inShell(<Budget />)} />
              <Route path="savings" element={inShell(<Savings />)} />
              <Route path="cash-flow" element={inShell(<CashFlow />)} />
              <Route path="personal-finances" element={inShell(<PersonalFinances />)} />
              <Route path="monthly-expenses" element={inShell(<MonthlyExpenses />)} />
              <Route path="plaid-oauth" element={inShell(<PlaidOAuthReturn />)} />
              <Route path="spending-categories" element={inShell(<SpendingCategories />)} />
              <Route path="utility-plans" element={inShell(<UtilityPlans />)} />
              <Route path="reply-templates" element={inShell(<ReplyTemplates />)} />
              <Route path="reconciliation" element={inShell(<Reconciliation />)} />
              <Route path="tax" element={inShell(<TaxReport />)} />
              <Route path="tax-documents" element={inShell(<TaxDocuments />)} />
              <Route path="tax-returns" element={inShell(<TaxReturns />)} />
              <Route path="tax-returns/:id" element={inShell(<TaxReturnDetail />)} />
              <Route path="analytics" element={inShell(<Analytics />)} />
              <Route path="payment-review" element={inShell(<AttributionReview />)} />
              <Route path="receipts" element={inShell(<PendingReceipts />)} />
              <Route path="tax-review" element={inShell(<TaxReview />)} />
              <Route path="integrations" element={inShell(<Integrations />)} />
              <Route path="security" element={inShell(<Security />)} />
              <Route
                path="members"
                element={
                  <RequireOrgRole roles={["owner", "admin"]}>
                    {inShell(<Members />)}
                  </RequireOrgRole>
                }
              />
              <Route path="forbidden" element={<Forbidden />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
            <Route
              path="/admin"
              element={
                <RequireAuth>
                  <RequireRole roles={["admin"]}>
                    <Suspense fallback={<AdminSkeleton />}>
                      <AdminLayout />
                    </Suspense>
                  </RequireRole>
                </RequireAuth>
              }
            >
              <Route index element={inShell(<Admin />)} />
              <Route path="system-health" element={inShell(<SystemHealth />)} />
              <Route path="costs" element={inShell(<CostMonitoring />)} />
              <Route path="user-activity" element={inShell(<UserActivity />)} />
              <Route path="demo" element={inShell(<Demo />)} />
            </Route>
          </ReportedRoutes>
        </BrowserRouter>
      </ErrorBoundary>
    </Provider>
  );
}
