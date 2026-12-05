import type { WowClassId } from "@mygamingassistant/api-client/wow/data/classes";
import { SPELLBOOK_COPY } from "@mygamingassistant/api-client/wow/data/spellbook/spellbookCopy";
import { useSpellbookClass } from "@mygamingassistant/api-client/wow/hooks/useSpellbookClass";
import { useSpellbookFilters } from "@mygamingassistant/api-client/wow/hooks/useSpellbookFilters";
import { SectionError } from "@platform/mobile";
import { SPELLBOOK_MESSAGES, SPELLBOOK_TEST_IDS } from "../../../constants/wowSpellbook";
import { useLinkedQuery } from "../../../hooks/useLinkedQuery";
import WowScreenScroll from "../shared/WowScreenScroll";
import SpellbookSkeleton from "./SpellbookSkeleton";
import SpellbookView from "./SpellbookView";

/** One class's spells once they've loaded, with the filters from the address and the search words kept here. */
export default function ClassSpellbook({ classId }: { classId: WowClassId }) {
  const state = useSpellbookClass(classId);
  const { filters, update, reset } = useSpellbookFilters();
  // Typing stays out of the address; a link's search starts it off.
  const [query, setQuery] = useLinkedQuery(filters.query);
  return (
    <WowScreenScroll testID={SPELLBOOK_TEST_IDS.screen}>
      {state.status === "loading" ? <SpellbookSkeleton /> : null}
      {state.status === "error" ? (
        <SectionError
          isRetrying={state.retrying}
          message={SPELLBOOK_COPY.loadError}
          onRetry={state.retry}
          retryLabel={SPELLBOOK_MESSAGES.retry}
          retryingLabel={SPELLBOOK_MESSAGES.retrying}
        />
      ) : null}
      {state.status === "ready" ? (
        <SpellbookView
          data={state.data}
          filters={filters}
          onChange={update}
          onQueryChange={setQuery}
          onReset={() => {
            setQuery("");
            reset();
          }}
          query={query}
        />
      ) : null}
    </WowScreenScroll>
  );
}
