import { useListSpendingCategoriesQuery } from "@mybookkeeper/api-client/store/spendingCategoriesApi";
import { EmptyState, KeyboardAwareScroll, StaleDataBanner, useRefresh, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { SPENDING_CATEGORY_MESSAGES as MESSAGES } from "../../constants/spendingCategories";
import { useCanWrite } from "../workspace/useCanWrite";
import AddSpendingCategoryForm from "./AddSpendingCategoryForm";
import SpendingCategoriesList from "./SpendingCategoriesList";
import SpendingCategoriesSkeleton from "./SpendingCategoriesSkeleton";

export default function SpendingCategoriesScreen() {
  const { colors, spacing, fontSize } = useTheme();
  const canWrite = useCanWrite();
  const { currentData, error, isFetching, refetch } = useListSpendingCategoriesQuery({ include_archived: true });
  const { refresh, refreshControl } = useRefresh(async () => {
    await refetch();
  }, error);

  const isLoading = !currentData && (isFetching || !error);
  const hasFailed = Boolean(error) && !currentData;

  return (
    <KeyboardAwareScroll
      contentContainerStyle={{ gap: spacing.md }}
      contentInsetAdjustmentBehavior="automatic"
      refreshControl={refreshControl}
      testID="spending-categories-screen"
    >
      <StaleDataBanner isShown={Boolean(error && currentData)} />
      <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm, paddingHorizontal: spacing.lg, paddingTop: spacing.lg }}>{MESSAGES.intro}</Text>
      {canWrite && currentData ? (
        <View style={{ paddingHorizontal: spacing.lg }}>
          <AddSpendingCategoryForm />
        </View>
      ) : null}
      {isLoading ? <SpendingCategoriesSkeleton canWrite={canWrite} /> : null}
      {hasFailed ? (
        <EmptyState action={{ label: MESSAGES.tryAgain, onPress: refresh }} body={MESSAGES.tryAgainOffer} heading={MESSAGES.couldntLoadList} />
      ) : null}
      {currentData ? <SpendingCategoriesList canWrite={canWrite} items={currentData.items} /> : null}
    </KeyboardAwareScroll>
  );
}
