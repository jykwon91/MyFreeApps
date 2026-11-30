import { Stack } from "expo-router";
import { SPENDING_CATEGORY_MESSAGES } from "../../../src/constants/spendingCategories";
import SpendingCategoriesScreen from "../../../src/features/spendingCategories/SpendingCategoriesScreen";

export default function SpendingCategoriesRoute() {
  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: SPENDING_CATEGORY_MESSAGES.pageTitle, headerBackTitle: "More" }} />
      <SpendingCategoriesScreen />
    </>
  );
}
