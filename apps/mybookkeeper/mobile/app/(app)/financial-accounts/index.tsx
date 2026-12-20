import { Stack } from "expo-router";
import { FINANCIAL_ACCOUNT_MESSAGES } from "../../../src/constants/financialAccounts";
import FinancialAccountsScreen from "../../../src/features/financialAccounts/FinancialAccountsScreen";

export default function FinancialAccountsRoute() {
  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: FINANCIAL_ACCOUNT_MESSAGES.pageTitle, headerBackTitle: "More" }} />
      <FinancialAccountsScreen />
    </>
  );
}
