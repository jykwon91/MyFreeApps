import { SUPPORT_SCREEN_TITLE, SupportScreen } from "@platform/mobile";
import { Stack } from "expo-router";
import { API_BASE_URL } from "../../src/constants/api";
import { MORE_TAB } from "../../src/constants/tabs";

export default function SupportRoute() {
  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: SUPPORT_SCREEN_TITLE, headerBackTitle: MORE_TAB.title }} />
      <SupportScreen apiBaseUrl={API_BASE_URL} showTransparency={false} />
    </>
  );
}
