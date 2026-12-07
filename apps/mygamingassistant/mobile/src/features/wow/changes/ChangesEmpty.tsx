import { CHANGE_CATEGORY_LABEL } from "@mygamingassistant/api-client/wow/data/changes/changeCategories";
import { CHANGES_COPY } from "@mygamingassistant/api-client/wow/data/changes/changesCopy";
import type { ChangeCategory } from "@mygamingassistant/api-client/wow/types/changes/changeCategory";
import type { ChangeFeedState } from "@mygamingassistant/api-client/wow/types/changes/changeFeedState";
import { LoadingButton, SectionError, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { CHANGE_MESSAGES } from "../../../constants/wowChanges";
import ChangesListSkeleton from "./ChangesListSkeleton";

interface ChangesEmptyProps {
  state: ChangeFeedState;
  category: ChangeCategory;
  /** What clearing would drop; null when no search or filter is on. */
  clearLabel: string | null;
  onClear: () => void;
}

/** What the list shows in place of rows: the loading outline, a retry in place, or "no changes match" with the button that clears what's set. */
export default function ChangesEmpty({ state, category, clearLabel, onClear }: ChangesEmptyProps) {
  const { colors, spacing, fontSize } = useTheme();
  if (state.status === "loading") return <ChangesListSkeleton />;
  if (state.status === "error") {
    return (
      <SectionError
        isRetrying={state.retrying}
        message={CHANGES_COPY.loadError(CHANGE_CATEGORY_LABEL[category])}
        onRetry={state.retry}
        retryLabel={CHANGE_MESSAGES.retry}
        retryingLabel={CHANGE_MESSAGES.retrying}
      />
    );
  }
  return (
    <View style={{ gap: spacing.sm, paddingVertical: spacing.lg }}>
      <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{CHANGES_COPY.empty}</Text>
      {clearLabel ? (
        <LoadingButton onPress={onClear} variant="secondary">
          {clearLabel}
        </LoadingButton>
      ) : null}
    </View>
  );
}
