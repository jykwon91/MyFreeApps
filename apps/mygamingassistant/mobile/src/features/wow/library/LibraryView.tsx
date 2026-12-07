import { LIBRARY_NOTE } from "@mygamingassistant/api-client/wow/data/library/libraryCopy";
import { useWowIconFile } from "@mygamingassistant/api-client/wow/hooks/useWowIconFile";
import type { LibraryFilters } from "@mygamingassistant/api-client/wow/types/library/libraryFilters";
import type { LibraryState } from "@mygamingassistant/api-client/wow/types/library/libraryState";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import { SectionError, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { RETRY_MESSAGES } from "../../../constants/retry";
import { LIBRARY_MESSAGES, LIBRARY_TEST_ID } from "../../../constants/wowLibrary";
import AboutPageRow from "../shared/AboutPageRow";
import WowScreenScroll from "../shared/WowScreenScroll";
import LibraryBooks from "./LibraryBooks";
import LibraryCards from "./LibraryCards";
import LibraryRewards from "./LibraryRewards";
import LibrarySkeleton from "./LibrarySkeleton";

const NOTE_PARAGRAPHS = [
  [LIBRARY_NOTE.filesBefore, { provenance: PROVENANCE.client }, LIBRARY_NOTE.filesAfter],
  [LIBRARY_NOTE.seenBefore, { provenance: PROVENANCE.seen }, LIBRARY_NOTE.seenAfter],
  [LIBRARY_NOTE.unknown],
] as const;

interface LibraryViewProps {
  state: LibraryState;
  filters: LibraryFilters;
  onFilters: (patch: Partial<LibraryFilters>) => void;
  onResetFilters: () => void;
  text: string;
  onTextChange: (text: string) => void;
}

/** The About row (bundled words, so always in view), then the page's data: a loading outline, a retry in place, or the rewards, the cards and the books. */
export default function LibraryView({ state, filters, onFilters, onResetFilters, text, onTextChange }: LibraryViewProps) {
  const { spacing } = useTheme();
  const icons = useWowIconFile();
  const iconFile = icons.status === "ready" ? icons.data : null;
  return (
    <WowScreenScroll testID={LIBRARY_TEST_ID}>
      <View style={{ gap: spacing.md }}>
        <AboutPageRow paragraphs={NOTE_PARAGRAPHS} title={LIBRARY_NOTE.summary} />
        {state.status === "loading" ? <LibrarySkeleton /> : null}
        {state.status === "error" ? (
          <SectionError
            isRetrying={state.retrying}
            message={LIBRARY_MESSAGES.loadError}
            onRetry={state.retry}
            retryLabel={RETRY_MESSAGES.retry}
            retryingLabel={RETRY_MESSAGES.retrying}
          />
        ) : null}
        {state.status === "ready" ? (
          <>
            <LibraryRewards icons={iconFile} quests={state.data.quests} />
            <LibraryCards cards={state.data.cards} icons={iconFile} />
            <LibraryBooks
              books={state.data.books}
              filters={filters}
              icons={iconFile}
              onFilters={onFilters}
              onResetFilters={onResetFilters}
              onTextChange={onTextChange}
              text={text}
            />
          </>
        ) : null}
      </View>
    </WowScreenScroll>
  );
}
