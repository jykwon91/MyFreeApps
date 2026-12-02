import { SUPPORT_SCREEN_TITLE, SupportScreen } from "@platform/mobile";
import { Stack } from "expo-router";
import { API_BASE_URL } from "../../src/constants/api";

export default function SupportRoute() {
  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: SUPPORT_SCREEN_TITLE, headerBackTitle: "More" }} />
      <SupportScreen apiBaseUrl={API_BASE_URL} showTransparency={false} />
    </>
  );
}
