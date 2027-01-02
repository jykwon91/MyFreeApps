import { VERSION_COPY } from "@myrecipes/api-client/constants/versions";
import { useGetDiffQuery } from "@myrecipes/api-client/store/recipesApi";
import { diffErrorMessage } from "@myrecipes/api-client/utils/diffErrorMessage";
import { EmptyState, Toast, useAnnouncement, useRefresh, useTheme } from "@platform/mobile";
import { Stack, useLocalSearchParams } from "expo-router";
import { ScrollView, View } from "react-native";
import { VERSION_DIFF_MESSAGES as MESSAGES } from "../../constants/versions";
import { useErrorSinceOpening } from "@myrecipes/api-client/hooks/useErrorSinceOpening";
import { isDiffRetryable } from "@myrecipes/api-client/utils/isDiffRetryable";
import { useOwnRecipeAccess } from "../../hooks/useOwnRecipeAccess";
import { RECIPE_NOT_FOUND_COPY } from "@myrecipes/api-client/constants/recipeNotFoundCopy";
import { diffBackTitle } from "../../utils/diffBackTitle";
import { goBackOrOpenRecipe } from "../../utils/goBackOrOpenRecipe";
import VersionDiffContent from "./VersionDiffContent";
import VersionDiffSkeleton from "./VersionDiffSkeleton";

/**
 * What changed between two versions: a version against its parent, or against `against` when two
 * were picked to compare. Public like the website's; the server works the diff out.
 */
export default function VersionDiffScreen() {
  const { colors, spacing } = useTheme();
  const params = useLocalSearchParams<{ id: string; vid: string; against?: string; from?: string }>();
  const { currentData: diff, error, isError, isFetching, refetch } = useGetDiffQuery(
    { recipeId: params.id, versionId: params.vid, against: params.against || undefined },
    { refetchOnMountOrArgChange: true },
  );
  // Nothing shows until the recipe has loaded and is the user's own. Usually cached from the recipe.
  const { access, retry: retryRecipe } = useOwnRecipeAccess(params.id);
  const { dismissError, isErrorDismissed, refreshControl } = useRefresh(refetch, error);

  const hasFailed = useErrorSinceOpening(error, isError);
  // The error stays through a retry, so the failure panel (and its busy button) holds until it settles.
  const hasLoadFailed = useErrorSinceOpening(error, error !== undefined);
  const isLoadFailed = hasLoadFailed && !diff;
  const isRecipeLoadFailed = access === "failed";
  useAnnouncement(isLoadFailed || isRecipeLoadFailed ? VERSION_COPY.loadFailedHeading : undefined);

  function renderBody() {
    if (access === "not_found") {
      return (
        <EmptyState
          action={{ label: MESSAGES.goBack, onPress: () => goBackOrOpenRecipe(params.id) }}
          body={RECIPE_NOT_FOUND_COPY.body}
          heading={RECIPE_NOT_FOUND_COPY.heading}
        />
      );
    }
    if (diff && access === "own") return <VersionDiffContent diff={diff} isOwner recipeId={params.id} />;
    if (isLoadFailed) {
      return (
        <EmptyState
          action={
            isDiffRetryable(error)
              ? { label: MESSAGES.tryAgain, onPress: () => refetch(), isLoading: isFetching }
              : { label: MESSAGES.goBack, onPress: () => goBackOrOpenRecipe(params.id) }
          }
          body={diffErrorMessage(error)}
          heading={VERSION_COPY.loadFailedHeading}
        />
      );
    }
    if (isRecipeLoadFailed) {
      return (
        <EmptyState
          action={{ label: MESSAGES.tryAgain, onPress: retryRecipe }}
          body={VERSION_COPY.loadFailedBody}
          heading={VERSION_COPY.loadFailedHeading}
        />
      );
    }
    return <VersionDiffSkeleton hasTweak />;
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Stack.Screen options={{ title: MESSAGES.screenTitle, headerBackTitle: diffBackTitle(params.from) }} />
      {hasFailed && diff && access === "own" && !isErrorDismissed ? (
        <Toast
          message={MESSAGES.updateFailed}
          onDismiss={dismissError}
          style={{ margin: spacing.lg, marginBottom: 0 }}
          variant="error"
        />
      ) : null}
      <ScrollView
        contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg }}
        refreshControl={refreshControl}
        testID="version-diff"
      >
        {renderBody()}
      </ScrollView>
    </View>
  );
}
