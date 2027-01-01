import { PERSONAL_FINANCES_MESSAGES } from "@mybookkeeper/api-client/constants/personalFinancesMessages";
import { Stack } from "expo-router";
import PersonalFinancesScreen from "../../../src/features/personalFinances/PersonalFinancesScreen";

export default function PersonalFinancesRoute() {
  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: PERSONAL_FINANCES_MESSAGES.pageTitle, headerBackTitle: "More" }} />
      <PersonalFinancesScreen />
    </>
  );
}
