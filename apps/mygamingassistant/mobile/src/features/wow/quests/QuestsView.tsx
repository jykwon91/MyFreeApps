import { QUESTS_STATUS } from "@mygamingassistant/api-client/wow/data/quests/questsConfig";
import { QUESTS_NOTE } from "@mygamingassistant/api-client/wow/data/quests/questsCopy";
import type { QuestFilter } from "@mygamingassistant/api-client/wow/types/quests/questFilter";
import type { QuestList } from "@mygamingassistant/api-client/wow/types/quests/questList";
import type { RetryableLoad } from "@mygamingassistant/api-client/wow/types/shared/retryableLoad";
import { SectionError, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { QUESTS_MESSAGES, questsNoteParagraphs, QUESTS_TEST_ID } from "../../../constants/wowQuests";
import AboutPageRow from "../shared/AboutPageRow";
import WowScreenScroll from "../shared/WowScreenScroll";
import QuestsList from "./QuestsList";
import QuestsSkeleton from "./QuestsSkeleton";

interface QuestsViewProps {
  state: RetryableLoad<QuestList>;
  filter: QuestFilter;
  onFilter: (patch: Partial<QuestFilter>) => void;
}

/** Loaded: the windowed list, which carries the About row itself. Until then an outline of the page, or a retry in place. */
export default function QuestsView({ state, filter, onFilter }: QuestsViewProps) {
  const { spacing } = useTheme();
  if (state.status === QUESTS_STATUS.ready) return <QuestsList data={state.data} filter={filter} onFilter={onFilter} />;
  return (
    <WowScreenScroll testID={QUESTS_TEST_ID}>
      <View style={{ gap: spacing.md }}>
        <AboutPageRow paragraphs={questsNoteParagraphs(null)} title={QUESTS_NOTE.summary} />
        {state.status === QUESTS_STATUS.error ? (
          <SectionError
            isRetrying={state.retrying}
            message={QUESTS_MESSAGES.loadError}
            onRetry={state.retry}
            retryLabel={QUESTS_MESSAGES.retry}
            retryingLabel={QUESTS_MESSAGES.retrying}
          />
        ) : (
          <QuestsSkeleton />
        )}
      </View>
    </WowScreenScroll>
  );
}
