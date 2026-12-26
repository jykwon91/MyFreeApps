import { BUDGET_MESSAGES } from "@mybookkeeper/api-client/constants/budgetMessages";
import { Stack } from "expo-router";
import BudgetScreen from "../../../src/features/budget/BudgetScreen";

export default function BudgetRoute() {
  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: BUDGET_MESSAGES.pageTitle, headerBackTitle: "More" }} />
      <BudgetScreen />
    </>
  );
}
