import { SupportScreen } from "@platform/mobile";
import { Stack } from "expo-router";
import { API_BASE_URL } from "../../src/constants/api";
import { LEGAL_BACK_TITLE } from "../../src/constants/legal";

export default function SupportRoute() {
  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: "Support MyFreeApps", headerBackTitle: LEGAL_BACK_TITLE }} />
      <SupportScreen apiBaseUrl={API_BASE_URL} />
    </>
  );
}
