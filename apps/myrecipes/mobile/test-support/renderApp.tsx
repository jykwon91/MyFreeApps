import { renderRouter } from "expo-router/testing-library";
import RootLayout from "../app/_layout";
import TabsLayout from "../app/(tabs)/_layout";
import Discover from "../app/(tabs)/discover";
import Recipes from "../app/(tabs)/index";
import Settings from "../app/(tabs)/settings";
import DeleteAccountRoute from "../app/delete-account";
import SecurityRoute from "../app/security/index";
import SecurityTurnOnRoute from "../app/security/turn-on";
import SupportRoute from "../app/support-myfreeapps";
import NotFoundRoute from "../app/+not-found";
import SignInRoute from "../app/sign-in";
import RegisterRoute from "../app/register";
import ForgotPasswordRoute from "../app/forgot-password";

/** The app's layouts and its account screens, as expo-router would find them under app/. The recipe and cook screens have tests of their own. */
export const APP_ROUTES = {
  _layout: RootLayout,
  "+not-found": NotFoundRoute,
  "sign-in": SignInRoute,
  register: RegisterRoute,
  "forgot-password": ForgotPasswordRoute,
  "delete-account": DeleteAccountRoute,
  "security/index": SecurityRoute,
  "security/turn-on": SecurityTurnOnRoute,
  "support-myfreeapps": SupportRoute,
  "(tabs)/_layout": TabsLayout,
  "(tabs)/index": Recipes,
  "(tabs)/discover": Discover,
  "(tabs)/settings": Settings,
};

export function renderApp(initialUrl = "/") {
  return renderRouter(APP_ROUTES, { initialUrl });
}
