import { useParams } from "react-router-dom";
import LoadErrorRetry from "@/components/game/LoadErrorRetry";
import DungeonBossNav from "@/games/wow-forever/components/dungeons/DungeonBossNav";
import DungeonBossSection from "@/games/wow-forever/components/dungeons/DungeonBossSection";
import DungeonLocation from "@/games/wow-forever/components/dungeons/DungeonLocation";
import DungeonFootnote from "@/games/wow-forever/components/dungeons/DungeonFootnote";
import DungeonWhen from "@/games/wow-forever/components/dungeons/DungeonWhen";
import DungeonNotFound from "@/games/wow-forever/components/dungeons/DungeonNotFound";
import DungeonPageSkeleton from "@/games/wow-forever/components/dungeons/DungeonPageSkeleton";
import ForeverDungeonBosses from "@/games/wow-forever/components/dungeons/ForeverDungeonBosses";
import ForeverDungeonQuests from "@/games/wow-forever/components/dungeons/foreverQuests/ForeverDungeonQuests";
import DungeonBeforeYouGo from "@/games/wow-forever/components/dungeons/beforeYouGo/DungeonBeforeYouGo";
import DungeonQuests from "@/games/wow-forever/components/dungeons/quests/DungeonQuests";
import EmptyStateNote from "@/games/wow-forever/components/shared/EmptyStateNote";
import WowPageHeader from "@/games/wow-forever/components/shared/WowPageHeader";
import { DUNGEON_LOOT_EMPTY, DUNGEONS_PAGE_PATH } from "@mygamingassistant/api-client/wow/data/dungeons/dungeonPageConfig";
import { useDocumentTitle } from "@/games/wow-forever/hooks/useDocumentTitle";
import { useDungeons } from "@mygamingassistant/api-client/wow/hooks/useDungeons";
import { useScrollToHash } from "@/games/wow-forever/hooks/useScrollToHash";
import { findDungeon } from "@mygamingassistant/api-client/wow/lib/dungeons/decodeDungeons";
import { bossesInRunOrder } from "@mygamingassistant/api-client/wow/lib/dungeons/dungeonSections";
import { LOAD_STATUS } from "@mygamingassistant/api-client/wow/data/loadStatus";

const BACK_LABEL = "Back to Dungeons";

/** /wow-forever/dungeons/:slug — one dungeon: when you can go, where it is, its quests, bosses in order (by part when it's split) and their loot. */
export default function WowDungeonPage() {
  const { slug } = useParams();
  const state = useDungeons();
  const dungeon = state.status === LOAD_STATUS.ready ? findDungeon(state.data, slug) : null;
  useDocumentTitle(dungeon ? `${dungeon.name} · WoW Forever` : "Dungeons · WoW Forever");
  useScrollToHash(dungeon !== null);

  return (
    <div className="p-4 sm:p-8 space-y-4 max-w-4xl">
      {state.status === LOAD_STATUS.loading ? <DungeonPageSkeleton /> : null}
      {state.status === LOAD_STATUS.error ? (
        <LoadErrorRetry message="Couldn't load this dungeon." onRetry={state.retry} retrying={state.retrying} />
      ) : null}
      {state.status === LOAD_STATUS.ready && !dungeon ? (
        <>
          <WowPageHeader title="Dungeon not found" subtitle="" backTo={DUNGEONS_PAGE_PATH} backLabel={BACK_LABEL} />
          <DungeonNotFound />
        </>
      ) : null}
      {state.status === LOAD_STATUS.ready && dungeon ? (
        <>
          <WowPageHeader
            title={dungeon.name}
            subtitle={dungeon.aliases.length > 0 ? `Also called ${dungeon.aliases.join(", ")}` : "Dungeon"}
            backTo={DUNGEONS_PAGE_PATH}
            backLabel={BACK_LABEL}
          />
          <DungeonWhen dungeon={dungeon} />
          <DungeonLocation dungeon={dungeon} />
          {dungeon.newInForever ? null : <DungeonBeforeYouGo dungeon={dungeon} zones={state.data.zones} />}
          {dungeon.newInForever ? <ForeverDungeonQuests dungeon={dungeon} /> : <DungeonQuests dungeon={dungeon} />}
          {dungeon.bosses.length === 0 ? <EmptyStateNote message={DUNGEON_LOOT_EMPTY.noBosses} /> : null}
          {dungeon.newInForever && dungeon.bosses.length > 0 ? <ForeverDungeonBosses bosses={dungeon.bosses} /> : null}
          {!dungeon.newInForever && dungeon.bosses.length > 0 ? (
            <>
              <DungeonBossNav dungeon={dungeon} />
              {bossesInRunOrder(dungeon).map(({ boss, section }, i) => (
                <DungeonBossSection key={boss.slug} boss={boss} order={i + 1} section={section} />
              ))}
            </>
          ) : null}
          <DungeonFootnote clientBuild={state.data.clientBuild} />
        </>
      ) : null}
    </div>
  );
}
