import { SectionError, StaleDataBanner, useTheme } from "@platform/mobile";
import { LISTS_COPY } from "@myquicklist/api-client/constants/copy";
import type { QuickList } from "@myquicklist/api-client/types/quick-list/quick-list";
import { View } from "react-native";
import { OUTBOX_COPY } from "../../constants/outbox";
import { useOutbox } from "../outbox/useOutbox";
import ListsSkeleton from "./ListsSkeleton";

interface ListsStateProps {
  lists: readonly QuickList[] | undefined;
  isError: boolean;
  isRetrying: boolean;
  onRetry: () => void;
}

/**
 * How the lists themselves are: loading (a skeleton), unreachable (with Try again), or shown from before after a failed
 * refresh. Unreachable is a failed load, or the phone saying it's offline (a load there may only time out); it goes by
 * the failure too since a phone can say it's online with the server out of reach.
 */
export default function ListsState({ lists, isError, isRetrying, onRetry }: ListsStateProps) {
  const { spacing } = useTheme();
  const { isOnline } = useOutbox();
  if (lists !== undefined) return <StaleDataBanner isShown={isError} message={LISTS_COPY.staleLists} />;
  if (isOnline && !isError) return <ListsSkeleton />;
  return (
    <View style={{ paddingHorizontal: spacing.lg }}>
      <SectionError isRetrying={isRetrying} message={OUTBOX_COPY.listsUnreachable} onRetry={onRetry} retryLabel={LISTS_COPY.tryAgain} />
    </View>
  );
}
