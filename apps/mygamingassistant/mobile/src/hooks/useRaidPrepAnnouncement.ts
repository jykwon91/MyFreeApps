import type { RaidPrepStage } from "@mygamingassistant/api-client/wow/types/raidPrep/raidPrepStage";
import { nextStage } from "@mygamingassistant/api-client/wow/lib/raidPrep/raidPrepProgress";
import { useEffect, useRef } from "react";
import { RAID_PREP_ANNOUNCE_DELAY_MS, RAID_PREP_MESSAGES } from "../constants/wowRaidPrep";
import { useSettledAnnouncement } from "../features/wow/shared/useSettledAnnouncement";

const isFinished = (stage: RaidPrepStage): boolean => stage.total > 0 && stage.done === stage.total;

/**
 * Says which stage a tick finished, and what is next, once the taps stop. Nothing when the screen opens, and nothing for a count that only
 * moves (the tick says its own state). `interactions` counts the player's ticks: a stage that finishes because something loaded late is not announced.
 */
export function useRaidPrepAnnouncement(stages: readonly RaidPrepStage[], interactions: number): void {
  const announce = useSettledAnnouncement(RAID_PREP_ANNOUNCE_DELAY_MS);
  const before = useRef<ReadonlySet<string> | null>(null);
  const seenInteractions = useRef(0);
  useEffect(() => {
    const now = new Set(stages.filter(isFinished).map((stage) => stage.id));
    const added = before.current ? stages.filter((stage) => now.has(stage.id) && !before.current?.has(stage.id)) : [];
    before.current = now;
    const isTick = interactions > seenInteractions.current;
    seenInteractions.current = interactions;
    if (!isTick || added.length === 0) return;
    announce(RAID_PREP_MESSAGES.stageDone(added.map((stage) => stage.title).join(", "), nextStage(stages)?.title ?? null));
  }, [stages, interactions, announce]);
}
