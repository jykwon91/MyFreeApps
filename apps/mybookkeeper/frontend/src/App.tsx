import { lazy, Suspense } from "react";
import { BrowserRouter, Route, Navigate } from "react-router-dom";
import { Provider } from "react-redux";
import { store } from "@/shared/store";
import { StandaloneLayout, StepUpModal, Support, useIsAuthenticated } from "@platform/ui";
import Layout from "@/app/components/Layout";
import RouteLoadingFallback from "@/shared/components/RouteLoadingFallback";
import RequireRole from "@/shared/components/RequireRole";
import RequireOrg from "@/shared/components/RequireOrg";
import RequireOnboardingNeeded from "@/shared/components/RequireOnboardingNeeded";
import RequireOrgRole from "@/shared/components/RequireOrgRole";
import ErrorBoundary from "@/shared/components/ErrorBoundary";
import ReportedRoutes from "@/shared/components/ReportedRoutes";
import { Toaster } from "@platform/ui";
import Login from "@/app/pages/Login";
import Register from "@/app/pages/Register";
import ForgotPassword from "@/app/pages/ForgotPassword";
import ResetPassword from "@/app/pages/ResetPassword";
import InviteAccept from "@/app/pages/InviteAccept";
import VerifyEmail from "@/app/pages/VerifyEmail";
import Dashboard from "@/app/pages/Dashboard";
import Documents from "@/app/pages/Documents";
import Properties from "@/app/pages/Properties";
import Listings from "@/app/pages/Listings";
import ListingDetail from "@/app/pages/ListingDetail";
import WelcomeManuals from "@/app/pages/WelcomeManuals";
import WelcomeManualDetail from "@/app/pages/WelcomeManualDetail";
import Calendar from "@/app/pages/Calendar";
import Inquiries from "@/app/pages/Inquiries";
import InquiryDetail from "@/app/pages/InquiryDetail";
import Applicants from "@/app/pages/Applicants";
import ApplicantDetail from "@/app/pages/ApplicantDetail";
import Tenants from "@/app/pages/Tenants";
import SmsConsents from "@/app/pages/SmsConsents";
import Leases from "@/app/pages/Leases";
import LeaseDetail from "@/app/pages/LeaseDetail";
import LeaseNew from "@/app/pages/LeaseNew";
import LeaseTemplates from "@/app/pages/LeaseTemplates";
import LeaseTemplateDetail from "@/app/pages/LeaseTemplateDetail";
import Vendors from "@/app/pages/Vendors";
import VendorDetail from "@/app/pages/VendorDetail";
import ReplyTemplates from "@/app/pages/ReplyTemplates";
import InsurancePolicies from "@/app/pages/InsurancePolicies";
import InsurancePolicyDetail from "@/app/pages/InsurancePolicyDetail";
import Mortgages from "@/app/pages/Mortgages";
import FinancialAccounts from "@/app/pages/FinancialAccounts";
import NetWorth from "@/app/pages/NetWorth";
import Budget from "@/app/pages/Budget";
import CashFlow from "@/app/pages/CashFlow";
import PersonalFinances from "@/app/pages/PersonalFinances";
import MonthlyExpenses from "@/app/pages/MonthlyExpenses";
import Investments from "@/app/pages/Investments";
import PlaidOAuthReturn from "@/app/pages/PlaidOAuthReturn";
import SpendingCategories from "@/app/pages/SpendingCategories";
import UtilityPlans from "@/app/pages/UtilityPlans";
import TaxReport from "@/app/pages/TaxReport";
import Integrations from "@/app/pages/Integrations";
import Members from "@/app/pages/Members";
import Transactions from "@/app/pages/Transactions";
import Reconciliation from "@/app/pages/Reconciliation";
import Savings from "@/app/pages/Savings";
import TaxDocuments from "@/app/pages/TaxDocuments";
import TaxReturns from "@/app/pages/TaxReturns";
import TaxReturnDetail from "@/app/pages/TaxReturnDetail";
import Analytics from "@/app/pages/Analytics";
import AttributionReview from "@/app/pages/AttributionReview";
import PendingReceipts from "@/app/pages/PendingReceipts";
import Security from "@/app/pages/Security";
import Forbidden from "@/app/pages/Forbidden";
import OAuthCallback from "@/app/pages/OAuthCallback";
import PublicInquiryForm from "@/app/pages/PublicInquiryForm";
import PublicWelcomeManual from "@/app/pages/PublicWelcomeManual";

import PrivacyPolicy from "@/app/pages/PrivacyPolicy";
import About from "@/app/pages/About";
import SmsSignup from "@/app/pages/SmsSignup";
import SmsSignupLink from "@/app/pages/SmsSignupLink";
import TermsOfService from "@/app/pages/TermsOfService";
import AdminSkeleton from "@/admin/components/AdminSkeleton";
const AdminLayout = lazy(() => import("@/admin/components/AdminLayout"));
const Admin = lazy(() => import("@/admin/pages/Admin"));
const SystemHealth = lazy(() => import("@/admin/pages/SystemHealth"));
const CostMonitoring = lazy(() => import("@/admin/pages/CostMonitoring"));
const Demo = lazy(() => import("@/admin/pages/Demo"));
const UserActivity = lazy(() => import("@/admin/pages/UserActivity"));
const Onboarding = lazy(() => import("@/app/pages/Onboarding"));
const TaxReview = lazy(() => import("@/app/pages/TaxReview"));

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
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
              <Route path="/privacy" element={<PrivacyPolicy />} />
              <Route path="/terms" element={<TermsOfService />} />
              <Route path="/about" element={<About />} />
              <Route path="/sms-signup" element={<SmsSignup />} />
              <Route path="/sms-signup/:token" element={<SmsSignupLink />} />
              <Route path="/support-myfreeapps" element={<Support appName="MyBookkeeper" />} />
              <Route path="/forgot-password" element={<ForgotPassword />} />
              <Route path="/reset-password" element={<ResetPassword />} />
              <Route path="/invite/:token" element={<InviteAccept />} />
              <Route path="/oauth-callback" element={<OAuthCallback />} />
              <Route path="/verify-email" element={<VerifyEmail />} />
              {/* Public inquiry form (T0) — unauthenticated, no Layout. */}
              <Route path="/apply/:slug" element={<PublicInquiryForm />} />
              {/* Public PIN-protected welcome manual guide — unauthenticated, no Layout. */}
              <Route path="/guide/:token" element={<PublicWelcomeManual />} />
              <Route
                path="/onboarding"
                element={
                  <RequireAuth>
                    <RequireOnboardingNeeded>
                      <Suspense fallback={<RouteLoadingFallback />}>
                        <Onboarding />
                      </Suspense>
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
              <Route index element={<Dashboard />} />
              <Route path="transactions" element={<Transactions />} />
              <Route path="documents" element={<Documents />} />
              <Route path="properties" element={<Properties />} />
              <Route path="listings" element={<Listings />} />
              <Route path="listings/:listingId" element={<ListingDetail />} />
              <Route path="welcome-manuals" element={<WelcomeManuals />} />
              <Route path="welcome-manuals/:manualId" element={<WelcomeManualDetail />} />
              <Route path="calendar" element={<Calendar />} />
              <Route path="inquiries" element={<Inquiries />} />
              <Route path="inquiries/:inquiryId" element={<InquiryDetail />} />
              <Route path="applicants" element={<Applicants />} />
              <Route path="applicants/:applicantId" element={<ApplicantDetail />} />
              <Route path="tenants" element={<Tenants />} />
              <Route path="tenants/:applicantId" element={<ApplicantDetail />} />
              <Route path="sms-consents" element={<SmsConsents />} />
              <Route path="leases" element={<Leases />} />
              <Route path="leases/new" element={<LeaseNew />} />
              <Route path="leases/:leaseId" element={<LeaseDetail />} />
              <Route path="lease-templates" element={<LeaseTemplates />} />
              <Route path="lease-templates/:templateId" element={<LeaseTemplateDetail />} />
              <Route path="vendors" element={<Vendors />} />
              <Route path="vendors/:vendorId" element={<VendorDetail />} />
              <Route path="insurance-policies" element={<InsurancePolicies />} />
              <Route path="insurance-policies/:policyId" element={<InsurancePolicyDetail />} />
              <Route path="mortgages" element={<Mortgages />} />
              <Route path="financial-accounts" element={<FinancialAccounts />} />
              <Route path="net-worth" element={<NetWorth />} />
              <Route path="investments" element={<Investments />} />
              <Route path="budget" element={<Budget />} />
              <Route path="savings" element={<Savings />} />
              <Route path="cash-flow" element={<CashFlow />} />
              <Route path="personal-finances" element={<PersonalFinances />} />
              <Route path="monthly-expenses" element={<MonthlyExpenses />} />
              <Route path="plaid-oauth" element={<PlaidOAuthReturn />} />
              <Route path="spending-categories" element={<SpendingCategories />} />
              <Route path="utility-plans" element={<UtilityPlans />} />
              <Route path="reply-templates" element={<ReplyTemplates />} />
              <Route path="reconciliation" element={<Reconciliation />} />
              <Route path="tax" element={<TaxReport />} />
              <Route path="tax-documents" element={<TaxDocuments />} />
              <Route path="tax-returns" element={<TaxReturns />} />
              <Route path="tax-returns/:id" element={<TaxReturnDetail />} />
              <Route path="analytics" element={<Analytics />} />
              <Route path="payment-review" element={<AttributionReview />} />
              <Route path="receipts" element={<PendingReceipts />} />
              <Route
                path="tax-review"
                element={
                  <Suspense fallback={<RouteLoadingFallback />}>
                    <TaxReview />
                  </Suspense>
                }
              />
              <Route path="integrations" element={<Integrations />} />
              <Route path="security" element={<Security />} />
              <Route
                path="members"
                element={
                  <RequireOrgRole roles={["owner", "admin"]}>
                    <Members />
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
              <Route index element={<Admin />} />
              <Route path="system-health" element={<SystemHealth />} />
              <Route path="costs" element={<CostMonitoring />} />
              <Route path="user-activity" element={<UserActivity />} />
              <Route path="demo" element={<Demo />} />
            </Route>
          </ReportedRoutes>
        </BrowserRouter>
      </ErrorBoundary>
    </Provider>
  );
}
