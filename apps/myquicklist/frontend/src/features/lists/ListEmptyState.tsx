import { useNavigate } from "react-router-dom";
import { EmptyState } from "@platform/ui";
import { LISTS_COPY } from "@myquicklist/api-client/constants/copy";
import { LIST_EMPTY_KIND } from "@myquicklist/api-client/constants/listEmptyKind";
import type { ListEmptyKind } from "@myquicklist/api-client/types/quick-list/list-empty-kind";

interface ListEmptyStateProps {
  kind: ListEmptyKind;
  onShowDone: () => void;
}

/** What an empty tab says: Unsorted is all sorted, a ticked-off checklist is all done, any other list is waiting for notes. */
export default function ListEmptyState({ kind, onShowDone }: ListEmptyStateProps) {
  const navigate = useNavigate();
  if (kind === LIST_EMPTY_KIND.ALL_SORTED) {
    return <EmptyState heading={LISTS_COPY.allSortedHeading} body={LISTS_COPY.allSortedBody} />;
  }
  if (kind === LIST_EMPTY_KIND.ALL_DONE) {
    return (
      <EmptyState
        heading={LISTS_COPY.allDoneHeading}
        body={LISTS_COPY.allDoneBody}
        action={{ label: LISTS_COPY.showDone, onClick: onShowDone }}
      />
    );
  }
  return (
    <EmptyState
      heading={LISTS_COPY.emptyHeading}
      body={LISTS_COPY.emptyBody}
      action={{ label: LISTS_COPY.emptyAction, onClick: () => navigate("/") }}
    />
  );
}
