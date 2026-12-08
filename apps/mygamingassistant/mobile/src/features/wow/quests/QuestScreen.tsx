import { useQuestDetail } from "@mygamingassistant/api-client/wow/hooks/useQuestDetail";
import { parseQuestId } from "@mygamingassistant/api-client/wow/lib/quests/parseQuestId";
import { SectionError } from "@platform/mobile";
import { questPageHref } from "@mygamingassistant/api-client/wow/lib/quests/questPageHref";
import { Redirect, Stack, useLocalSearchParams } from "expo-router";
import { QUEST_TEST_ID, QUEST_TITLE, QUESTS_MESSAGES } from "../../../constants/wowQuests";
import { WOW_MENU_ROUTE } from "../../../constants/wowMenu";
import { useStackAnchor } from "../../../hooks/useStackAnchor";
import WowScreenScroll from "../shared/WowScreenScroll";
import QuestDetail from "./QuestDetail";
import QuestNotFound from "./QuestNotFound";
import QuestSkeleton from "./QuestSkeleton";

/** The website's /wow-forever/quests/:id page: who gives a quest, its line, what to do and what you get. */
export default function QuestScreen() {
  useStackAnchor(WOW_MENU_ROUTE);
  const { id } = useLocalSearchParams<{ id: string }>();
  const questId = parseQuestId(id);
  const state = useQuestDetail(questId);

  // "0192" is quest 192 at its own address, so a link to it from a page above goes back instead of piling up a copy.
  if (questId !== null && String(questId) !== id) return <Redirect href={questPageHref(questId)} />;

  function renderBody() {
    switch (state.status) {
      case "loading":
        return <QuestSkeleton />;
      case "error":
        return (
          <SectionError
            isRetrying={state.retrying}
            message={QUESTS_MESSAGES.questLoadError}
            onRetry={state.retry}
            retryLabel={QUESTS_MESSAGES.retry}
            retryingLabel={QUESTS_MESSAGES.retrying}
          />
        );
      case "not-found":
        return <QuestNotFound />;
      case "ready":
        return <QuestDetail dungeonSlug={state.dungeonSlug} quest={state.quest} />;
    }
  }

  return (
    <>
      <Stack.Screen options={{ title: state.status === "ready" ? state.quest.title : QUEST_TITLE }} />
      <WowScreenScroll testID={QUEST_TEST_ID}>{renderBody()}</WowScreenScroll>
    </>
  );
}
