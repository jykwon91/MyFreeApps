import { SupportScreen } from "@platform/mobile";
import { Stack } from "expo-router";
import { API_BASE_URL } from "../../src/constants/api";
import { SUPPORT_BACK_TITLE, SUPPORT_SCREEN_TITLE } from "../../src/constants/support";

export default function SupportRoute() {
  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: SUPPORT_SCREEN_TITLE, headerBackTitle: SUPPORT_BACK_TITLE }} />
      <SupportScreen apiBaseUrl={API_BASE_URL} showTransparency={false} />
    </>
  );
}
