import { SUPPORT_SCREEN_TITLE, SupportScreen } from "@platform/mobile";
import { Stack } from "expo-router";
import { API_BASE_URL } from "../../src/constants/api";
import { LEGAL_BACK_TITLE_DEFAULT } from "../../src/constants/legal";

export default function SupportRoute() {
  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: SUPPORT_SCREEN_TITLE, headerBackTitle: LEGAL_BACK_TITLE_DEFAULT }} />
      <SupportScreen apiBaseUrl={API_BASE_URL} />
    </>
  );
}
