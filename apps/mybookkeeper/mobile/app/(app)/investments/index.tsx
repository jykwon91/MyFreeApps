import { HOLDINGS_MESSAGES } from "@mybookkeeper/api-client/constants/holdingsMessages";
import { Stack } from "expo-router";
import InvestmentsScreen from "../../../src/features/investments/InvestmentsScreen";

export default function InvestmentsRoute() {
  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: HOLDINGS_MESSAGES.pageTitle, headerBackTitle: "More" }} />
      <InvestmentsScreen />
    </>
  );
}
