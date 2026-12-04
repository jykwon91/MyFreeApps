import { renderRouter } from "expo-router/testing-library";
import RootLayout from "../app/_layout";
import AppLayout, { unstable_settings as appSettings } from "../app/(app)/_layout";
import TabsLayout from "../app/(app)/(tabs)/_layout";
import Maps from "../app/(app)/[gameSlug]/index";
import MapDetail from "../app/(app)/[gameSlug]/[mapSlug]";
import LineupDetail from "../app/(app)/lineups/[id]";
import Games from "../app/(app)/(tabs)/index";
import More from "../app/(app)/(tabs)/more";
import Packages from "../app/(app)/(tabs)/packages";
import PackageDetail from "../app/(app)/packages/[id]";
import SupportRoute from "../app/(app)/support-myfreeapps";
import NotFoundRoute from "../app/+not-found";
import WowForeverLayout, { unstable_settings as wowSettings } from "../app/(app)/wow-forever/_layout";
import WowMenu from "../app/(app)/wow-forever/index";
import WowServerStatus from "../app/(app)/wow-forever/server-status";

/** The app's own layouts and screens, as expo-router would find them under app/. */
export const APP_ROUTES = {
  _layout: RootLayout,
  "+not-found": NotFoundRoute,
  "(app)/_layout": { default: AppLayout, unstable_settings: appSettings },
  "(app)/(tabs)/_layout": TabsLayout,
  "(app)/(tabs)/index": Games,
  "(app)/(tabs)/packages": Packages,
  "(app)/(tabs)/more": More,
  "(app)/[gameSlug]/index": Maps,
  "(app)/[gameSlug]/[mapSlug]": MapDetail,
  "(app)/lineups/[id]": LineupDetail,
  "(app)/packages/[id]": PackageDetail,
  "(app)/support-myfreeapps": SupportRoute,
  "(app)/wow-forever/_layout": { default: WowForeverLayout, unstable_settings: wowSettings },
  "(app)/wow-forever/index": WowMenu,
  "(app)/wow-forever/server-status": WowServerStatus,
};

export function renderApp(initialUrl = "/") {
  return renderRouter(APP_ROUTES, { initialUrl });
}
