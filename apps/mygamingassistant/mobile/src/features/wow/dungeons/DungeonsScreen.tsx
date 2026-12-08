import { DUNGEON_FOOTNOTE } from "@mygamingassistant/api-client/wow/data/dungeons/dungeonFootnoteCopy";
import { useDungeons } from "@mygamingassistant/api-client/wow/hooks/useDungeons";
import { SectionError, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { DUNGEONS_MESSAGES, DUNGEONS_TEST_ID } from "../../../constants/wowDungeons";
import { WOW_MENU_ROUTE } from "../../../constants/wowMenu";
import { useStackAnchor } from "../../../hooks/useStackAnchor";
import AboutPageRow from "../shared/AboutPageRow";
import WowScreenScroll from "../shared/WowScreenScroll";
import DungeonRow from "./DungeonRow";
import DungeonsSkeleton from "./DungeonsSkeleton";

/**
 * The website's /wow-forever/dungeons page: every dungeon, lowest level first. The About row (bundled words, so always in view) says where
 * each fact comes from, with the client build the data is read from once it has loaded.
 */
export default function DungeonsScreen() {
  useStackAnchor(WOW_MENU_ROUTE);
  const { spacing } = useTheme();
  const state = useDungeons();
  return (
    <WowScreenScroll testID={DUNGEONS_TEST_ID}>
      <View style={{ gap: spacing.md }}>
        {state.status === "loading" ? <DungeonsSkeleton /> : null}
        {state.status === "error" ? (
          <SectionError
            isRetrying={state.retrying}
            message={DUNGEONS_MESSAGES.loadError}
            onRetry={state.retry}
            retryLabel={DUNGEONS_MESSAGES.retry}
            retryingLabel={DUNGEONS_MESSAGES.retrying}
          />
        ) : null}
        {state.status === "ready" ? (
          <>
            <View>
              {state.data.dungeons.map((dungeon) => (
                <DungeonRow dungeon={dungeon} key={dungeon.instanceId} />
              ))}
            </View>
            <AboutPageRow paragraphs={DUNGEON_FOOTNOTE.paragraphs(state.data.clientBuild).map((paragraph) => [paragraph])} title={DUNGEON_FOOTNOTE.summary} />
          </>
        ) : null}
      </View>
    </WowScreenScroll>
  );
}
