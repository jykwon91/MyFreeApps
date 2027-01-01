/// <reference types="node" />
import path from "path";
import { listRouteFiles } from "@platform/mobile/test-support/listRouteFiles";
import { describeSingleCopyScreens } from "@platform/mobile/test-support/describeSingleCopyScreens";
import { SINGLE_COPY_SCREENS } from "../src/constants/singleCopyScreens";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);

describeSingleCopyScreens({
  screens: SINGLE_COPY_SCREENS,
  loadScreen: (name) => jest.requireActual(`../app/(app)/${name}`),
  distinctPair: ["/applications/a1", "/applications/a2"],
});

describe("the screens opened from a tap", () => {
  it("lists every screen above the tabs, so a double tap on any of them cannot stack two copies", () => {
    const aboveTabs = listRouteFiles(path.join(__dirname, "..", "app", "(app)"))
      .filter((route) => !route.startsWith("(tabs)/") && route !== "_layout")
      .map((route) => route.replace(/^\(app\)\//, ""));

    expect([...SINGLE_COPY_SCREENS].sort()).toEqual(aboveTabs.sort());
  });
});
