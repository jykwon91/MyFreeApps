import { SectionError, StaleDataBanner, useTheme } from "@platform/mobile";
import { LISTS_COPY } from "@myquicklist/api-client/constants/copy";
import type { QuickList } from "@myquicklist/api-client/types/quick-list/quick-list";
import { View } from "react-native";
import { listsLoadFailedMessage } from "../../utils/listsLoadFailedMessage";
import { useOutbox } from "../outbox/useOutbox";
import ListsSkeleton from "./ListsSkeleton";

interface ListsStateProps {
  lists: readonly QuickList[] | undefined;
  isLoading: boolean;
  isError: boolean;
  isRetrying: boolean;
  onRetry: () => void;
}

/** How the lists themselves are: loading (a skeleton), failed (with Try again), or shown from before after a failed refresh. */
export default function ListsState({ lists, isLoading, isError, isRetrying, onRetry }: ListsStateProps) {
  const { spacing } = useTheme();
  const { isOnline } = useOutbox();
  if (lists !== undefined) return <StaleDataBanner isShown={isError} message={LISTS_COPY.staleLists} />;
  if (isLoading || !isError) return <ListsSkeleton />;
  return (
    <View style={{ paddingHorizontal: spacing.lg }}>
      <SectionError isRetrying={isRetrying} message={listsLoadFailedMessage(isOnline)} onRetry={onRetry} retryLabel={LISTS_COPY.tryAgain} />
    </View>
  );
}
