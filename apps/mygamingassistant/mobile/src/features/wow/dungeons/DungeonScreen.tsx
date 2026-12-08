import { useBattleNetQuestsRefresh } from "@mygamingassistant/api-client/wow/hooks/useBattleNetQuests";
import { useDungeons } from "@mygamingassistant/api-client/wow/hooks/useDungeons";
import { findDungeon } from "@mygamingassistant/api-client/wow/lib/dungeons/decodeDungeons";
import { SectionError, useRefresh, useToast } from "@platform/mobile";
import { Stack, useLocalSearchParams } from "expo-router";
import { BEFORE_YOU_GO_MESSAGES, DUNGEON_TEST_ID, DUNGEON_TITLE, DUNGEONS_MESSAGES } from "../../../constants/wowDungeons";
import { WOW_MENU_ROUTE } from "../../../constants/wowMenu";
import { useStackAnchor } from "../../../hooks/useStackAnchor";
import WowScreenScroll from "../shared/WowScreenScroll";
import DungeonNotFound from "./DungeonNotFound";
import DungeonPage from "./DungeonPage";
import DungeonSkeleton from "./DungeonSkeleton";

/**
 * The website's /wow-forever/dungeons/:slug page: when you can go, where it is, what to pick up before you go (ticked on this phone and
 * from Battle.net), its quests, bosses and loot. Pulling down asks Battle.net again for the selected character's completed quests.
 */
export default function DungeonScreen() {
  useStackAnchor(WOW_MENU_ROUTE);
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const state = useDungeons();
  const { showToast } = useToast();
  const { canRefresh, refresh } = useBattleNetQuestsRefresh();
  const { refreshControl } = useRefresh(async () => {
    if (!(await refresh())) showToast(BEFORE_YOU_GO_MESSAGES.pullFailed, "error");
  }, undefined);
  const dungeon = state.status === "ready" ? findDungeon(state.data, slug) : null;

  function renderBody() {
    switch (state.status) {
      case "loading":
        return <DungeonSkeleton />;
      case "error":
        return (
          <SectionError
            isRetrying={state.retrying}
            message={DUNGEONS_MESSAGES.dungeonLoadError}
            onRetry={state.retry}
            retryLabel={DUNGEONS_MESSAGES.retry}
            retryingLabel={DUNGEONS_MESSAGES.retrying}
          />
        );
      case "ready":
        return dungeon ? <DungeonPage clientBuild={state.data.clientBuild} dungeon={dungeon} /> : <DungeonNotFound />;
    }
  }

  return (
    <>
      <Stack.Screen options={{ title: dungeon ? dungeon.name : DUNGEON_TITLE }} />
      <WowScreenScroll refreshControl={canRefresh ? refreshControl : undefined} testID={DUNGEON_TEST_ID}>
        {renderBody()}
      </WowScreenScroll>
    </>
  );
}
