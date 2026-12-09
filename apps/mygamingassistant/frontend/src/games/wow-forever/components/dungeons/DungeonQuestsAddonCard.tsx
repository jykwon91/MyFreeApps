import { useState } from "react";
import { Download } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { LoadingButton } from "@platform/ui";
import {
  DUNGEON_QUESTS_ADDON_OPEN_PARAM,
  DUNGEON_QUESTS_ADDON_OPEN_VALUE,
} from "@mygamingassistant/api-client/wow/data/dungeonQuestsAddon/dungeonQuestsAddonLink";
import { useBisLists } from "@mygamingassistant/api-client/wow/hooks/useBisLists";
import { defaultBisAddonSelection, hasBisItems } from "@mygamingassistant/api-client/wow/lib/dungeonQuestsAddon/defaultBisAddonSelection";
import { packedListsChanged } from "@mygamingassistant/api-client/wow/lib/dungeonQuestsAddon/packedListsChanged";
import DungeonQuestsBisPicker from "@/games/wow-forever/components/dungeons/DungeonQuestsBisPicker";
import { useDownloadDungeonQuestsAddon } from "@/games/wow-forever/hooks/useDownloadDungeonQuestsAddon";

/** "See your dungeon quests in game": the MGA Dungeon Quests addon download, which BiS lists it packs, and how to install it. Folded until opened (or linked with `?addon=open`). */
export default function DungeonQuestsAddonCard() {
  const [params] = useSearchParams();
  const open = params.get(DUNGEON_QUESTS_ADDON_OPEN_PARAM) === DUNGEON_QUESTS_ADDON_OPEN_VALUE;
  const [{ lists }] = useBisLists();
  const { download, downloading, packed } = useDownloadDungeonQuestsAddon();
  const [ticked, setTicked] = useState<ReadonlySet<string>>(() => new Set(defaultBisAddonSelection(lists, packed)));

  function toggle(id: string) {
    setTicked((before) => {
      const next = new Set(before);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  const changedSince = packed && packedListsChanged(lists, packed) ? packed.packedAt : null;
  return (
    <details
      id="dungeon-quests-addon"
      className="rounded-md border border-border bg-card p-3 text-sm"
      data-testid="dungeon-quests-addon"
      open={open}
    >
      <summary className="min-h-[44px] flex items-center cursor-pointer font-medium">See your dungeon quests in game</summary>
      <div className="space-y-3 pt-2">
        <p>
          Type <code>/mgadq</code> to open a dungeon journal in game: every dungeon, with how many of its quests you still need
          to pick up.
        </p>
        <DungeonQuestsBisPicker lists={lists} ticked={ticked} onToggle={toggle} changedSince={changedSince} />
        <LoadingButton
          onClick={() => download(lists.filter((l) => ticked.has(l.id) && hasBisItems(l)))}
          isLoading={downloading}
          loadingText="Packing your lists..."
          data-testid="dungeon-quests-addon-download"
        >
          <span className="flex items-center gap-2">
            <Download size={16} aria-hidden />
            Download the addon
          </span>
        </LoadingButton>
        <p className="font-medium">Then:</p>
        <ol className="list-decimal space-y-1 pl-5">
          <li>
            Unzip it into <code className="break-all">World of Warcraft\_forever_\Interface\AddOns</code>, so you have{" "}
            <code>AddOns\MGADungeonQuests</code> and <code>AddOns\MGAHub</code> folders (MGA Hub is the minimap button and settings every MGA addon shares).
          </li>
          <li>Restart the game (a new addon folder needs it; <code>/reload</code> is not enough).</li>
          <li>
            Click the MGA minimap button to open it. The MGA settings turn the chat reminder, the map pins and the dungeon tracker off.
          </li>
        </ol>
        <p className="font-medium">What&apos;s in it</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            Open one for its bosses and what they drop, with Tier 0 set pieces (<code>/mgadq t0</code> lists yours: where each
            one drops and which you still need) and the items on your own BiS lists marked.
          </li>
          <li>
            Each quest line in order, ticked from the quests the game says you&apos;ve done, with what to do next: who to get it
            from and where, what to kill or collect, or who to turn it in to. Route shows the quickest way there from where you
            stand, by foot, flight path, boat or zeppelin, and moves the map pin along as you go.
          </li>
          <li>
            Any quest you&apos;ve finished, dungeon or not, gets a pin on your World Map at whoever takes it back, and{" "}
            <code>/mgadq turnin</code> (or the map&apos;s Route turn-ins button) takes you to them all in the quickest order.
          </li>
          <li>
            Inside a dungeon, a tracker shows only that dungeon&apos;s quests: each objective as you finish it, what&apos;s done,
            and what you never picked up. Your quest tracker shows just those quests until you leave, and after a boss dies (or
            if you walk out) it says what&apos;s still left, so you don&apos;t have to run it again.
          </li>
          <li>
            It reminds you in chat when you enter a dungeon with quests you haven&apos;t picked up, and notes where each
            Craftsman&apos;s Writ you pick up is delivered, for the Crafting writs page.
          </li>
        </ul>
      </div>
    </details>
  );
}
