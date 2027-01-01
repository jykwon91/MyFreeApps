import { EmptyState } from "@platform/mobile";
import { LISTS_COPY } from "@myquicklist/api-client/constants/copy";
import { LIST_EMPTY_KIND } from "@myquicklist/api-client/constants/listEmptyKind";
import type { ListEmptyKind } from "@myquicklist/api-client/types/quick-list/list-empty-kind";
import { router } from "expo-router";
import { CAPTURE_PATH } from "../../constants/tabs";

interface ListEmptyStateProps {
  kind: ListEmptyKind;
  onShowDone: () => void;
}

/** What an empty list says: Unsorted is all sorted, a ticked-off checklist is all done, any other list is waiting for notes. */
export default function ListEmptyState({ kind, onShowDone }: ListEmptyStateProps) {
  if (kind === LIST_EMPTY_KIND.ALL_SORTED) return <EmptyState body={LISTS_COPY.allSortedBody} heading={LISTS_COPY.allSortedHeading} />;
  if (kind === LIST_EMPTY_KIND.ALL_DONE) {
    return <EmptyState action={{ label: LISTS_COPY.showDone, onPress: onShowDone }} body={LISTS_COPY.allDoneBody} heading={LISTS_COPY.allDoneHeading} />;
  }
  return (
    <EmptyState
      action={{ label: LISTS_COPY.emptyAction, onPress: () => router.navigate(CAPTURE_PATH) }}
      body={LISTS_COPY.emptyBody}
      heading={LISTS_COPY.emptyHeading}
    />
  );
}
