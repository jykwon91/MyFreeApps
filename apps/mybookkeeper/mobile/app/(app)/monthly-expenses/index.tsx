import { MONTHLY_EXPENSES_MESSAGES } from "@mybookkeeper/api-client/constants/monthlyExpensesMessages";
import { Stack } from "expo-router";
import MonthlyExpensesScreen from "../../../src/features/monthlyExpenses/MonthlyExpensesScreen";

export default function MonthlyExpensesRoute() {
  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: MONTHLY_EXPENSES_MESSAGES.pageTitle, headerBackTitle: "More" }} />
      <MonthlyExpensesScreen />
    </>
  );
}
