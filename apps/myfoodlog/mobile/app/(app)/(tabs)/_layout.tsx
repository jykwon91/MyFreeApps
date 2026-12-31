import { useTabScreenOptions } from "@platform/mobile";
import { Tabs } from "expo-router";
import { TABS } from "../../../src/constants/tabs";
import { TEST_IDS } from "../../../src/constants/testIds";

/** Now, Places and More. Back from Places or More goes to Now, then out of the app. */
export default function TabsLayout() {
  const tabOptions = useTabScreenOptions();
  return (
    <Tabs backBehavior="initialRoute" screenOptions={tabOptions}>
      {TABS.map((tab) => (
        <Tabs.Screen key={tab.name} name={tab.name} options={{ title: tab.title, tabBarButtonTestID: TEST_IDS.tab(tab.name) }} />
      ))}
    </Tabs>
  );
}
