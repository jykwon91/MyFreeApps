import { SAVINGS_MESSAGES } from "@mybookkeeper/api-client/constants/savingsMessages";
import { Stack } from "expo-router";
import SavingsScreen from "../../../src/features/savings/SavingsScreen";

export default function SavingsRoute() {
  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: SAVINGS_MESSAGES.pageTitle, headerBackTitle: "More" }} />
      <SavingsScreen />
    </>
  );
}
