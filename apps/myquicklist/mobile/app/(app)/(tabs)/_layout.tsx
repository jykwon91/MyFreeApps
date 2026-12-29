import { useTabScreenOptions } from "@platform/mobile";
import { Tabs } from "expo-router";
import { useMemo } from "react";
import { Platform } from "react-native";
import { TEST_IDS } from "../../../src/constants/testIds";
import { TABS } from "../../../src/constants/tabs";

/**
 * Capture, Lists and More. Back from Lists or More goes to Capture, then out
 * of the app. On Android the tab bar hides while the keyboard is up, so the
 * note box sits right on it.
 */
export default function TabsLayout() {
  const tabOptions = useTabScreenOptions();
  const screenOptions = useMemo(() => ({ ...tabOptions, tabBarHideOnKeyboard: Platform.OS === "android" }), [tabOptions]);
  return (
    <Tabs backBehavior="initialRoute" screenOptions={screenOptions}>
      {TABS.map((tab) => (
        <Tabs.Screen key={tab.name} name={tab.name} options={{ title: tab.title, tabBarButtonTestID: TEST_IDS.tab(tab.name) }} />
      ))}
    </Tabs>
  );
}
