import { renderRouter } from "expo-router/testing-library";
import RootLayout from "../app/_layout";
import AppLayout from "../app/(app)/_layout";
import AnalyzeRoute from "../app/(app)/analyze";
import TabsLayout from "../app/(app)/(tabs)/_layout";
import Applications from "../app/(app)/(tabs)/applications";
import Dashboard from "../app/(app)/(tabs)/index";
import More from "../app/(app)/(tabs)/more";
import Profile from "../app/(app)/(tabs)/profile";
import ApplicationRoute from "../app/(app)/applications/[id]";
import AddApplicationRoute from "../app/(app)/applications/new";
import CompanyRoute from "../app/(app)/companies/[id]";
import CompaniesRoute from "../app/(app)/companies/index";
import DeleteAccountRoute from "../app/(app)/delete-account";
import DiscoverRoute from "../app/(app)/discover";
import DiscoverPeopleRoute from "../app/(app)/discover-people/[companyId]";
import DocumentsRoute from "../app/(app)/documents";
import PeopleRoute from "../app/(app)/people";
import ResumeRoute from "../app/(app)/resume";
import SecurityRoute from "../app/(app)/security/index";
import SecurityTurnOnRoute from "../app/(app)/security/turn-on";
import SupportRoute from "../app/(app)/support-myfreeapps";
import NotFoundRoute from "../app/+not-found";
import SignInRoute from "../app/sign-in";
import ForgotPasswordRoute from "../app/forgot-password";

/** The app's own layouts and screens, as expo-router would find them under app/. */
export const APP_ROUTES = {
  _layout: RootLayout,
  "+not-found": NotFoundRoute,
  "sign-in": SignInRoute,
  "forgot-password": ForgotPasswordRoute,
  "(app)/_layout": AppLayout,
  "(app)/analyze": AnalyzeRoute,
  "(app)/applications/[id]": ApplicationRoute,
  "(app)/applications/new": AddApplicationRoute,
  "(app)/companies/[id]": CompanyRoute,
  "(app)/companies/index": CompaniesRoute,
  "(app)/delete-account": DeleteAccountRoute,
  "(app)/discover": DiscoverRoute,
  "(app)/discover-people/[companyId]": DiscoverPeopleRoute,
  "(app)/documents": DocumentsRoute,
  "(app)/people": PeopleRoute,
  "(app)/resume": ResumeRoute,
  "(app)/security/index": SecurityRoute,
  "(app)/security/turn-on": SecurityTurnOnRoute,
  "(app)/support-myfreeapps": SupportRoute,
  "(app)/(tabs)/_layout": TabsLayout,
  "(app)/(tabs)/index": Dashboard,
  "(app)/(tabs)/applications": Applications,
  "(app)/(tabs)/profile": Profile,
  "(app)/(tabs)/more": More,
};

export function renderApp(initialUrl = "/") {
  return renderRouter(APP_ROUTES, { initialUrl });
}
