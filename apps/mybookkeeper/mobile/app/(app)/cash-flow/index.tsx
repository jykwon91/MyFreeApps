import { CASH_FLOW_MESSAGES } from "@mybookkeeper/api-client/constants/cashFlowMessages";
import { Stack } from "expo-router";
import CashFlowScreen from "../../../src/features/cashFlow/CashFlowScreen";

export default function CashFlowRoute() {
  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: CASH_FLOW_MESSAGES.pageTitle, headerBackTitle: "More" }} />
      <CashFlowScreen />
    </>
  );
}
