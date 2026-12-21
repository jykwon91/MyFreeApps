import { useCallback, useRef } from "react";
import FeatureRequestBoard from "@/games/wow-forever/components/featureRequests/FeatureRequestBoard";
import MyPendingIdeas from "@/games/wow-forever/components/featureRequests/MyPendingIdeas";
import SuggestionPanel from "@/games/wow-forever/components/featureRequests/SuggestionPanel";
import WowPageHeader from "@/games/wow-forever/components/shared/WowPageHeader";
import { SUGGEST_COPY } from "@mygamingassistant/api-client/wow/data/featureRequests/suggestCopy";
import { useSuggestPage } from "@mygamingassistant/api-client/wow/hooks/featureRequests/useSuggestPage";
import { useScrollToStory } from "@/games/wow-forever/hooks/featureRequests/useScrollToStory";

/**
 * /wow-forever/suggest — tell me what's missing. The form comes first; the public board below shows what
 * others asked for (and takes a "Me too"), so a player can see whether their idea is already there.
 */
export default function WowSuggestPage() {
  const { filters, updateFilters, board, myIdeas, submit, aboutYou, meToo, pinned, scrollTarget, highlightStory, clearFilters } =
    useSuggestPage();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  useScrollToStory(scrollTarget);

  const writeIdea = useCallback(() => {
    if (submit.view.view !== "compose") submit.startOver();
    // After a result the box remounts on the next render.
    window.requestAnimationFrame(() => textareaRef.current?.focus());
  }, [submit]);

  return (
    <div className="p-4 sm:p-8 space-y-6 max-w-3xl">
      <WowPageHeader
        title={SUGGEST_COPY.title}
        subtitle={SUGGEST_COPY.subtitle}
        backTo="/wow-forever"
        backLabel="Back to WoW Forever"
      />
      <SuggestionPanel submit={submit} aboutYou={aboutYou} textareaRef={textareaRef} onViewOnBoard={highlightStory} />
      <MyPendingIdeas ideas={myIdeas.pending} />
      <FeatureRequestBoard
        board={board}
        filters={filters}
        onFiltersChange={updateFilters}
        onClearFilters={clearFilters}
        meToo={meToo}
        mine={myIdeas.mine}
        pinned={pinned}
        onWriteIdea={writeIdea}
      />
    </div>
  );
}
