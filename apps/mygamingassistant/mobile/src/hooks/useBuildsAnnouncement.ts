import type { BuildTalentsState } from "@mygamingassistant/api-client/wow/types/builds/buildTalentsState";
import type { Playstyle } from "@mygamingassistant/api-client/wow/types/builds/playstyle";
import type { GearDataState } from "@mygamingassistant/api-client/wow/types/gearDataState";
import { useDebouncedValue } from "@platform/core/hooks/useDebouncedValue";
import { useAnnouncement } from "@platform/mobile";
import { BUILDS_ANNOUNCE_DELAY_MS, BUILDS_MESSAGES } from "../constants/wowBuilds";

/** What the screen says once the choices stop moving and its results are in: the playstyle, the talent build and the gear. Nothing while either still loads. */
export function useBuildsAnnouncement(playstyle: Playstyle, talents: BuildTalentsState, gear: GearDataState, level: number | null): void {
  let talentsSaid: string | null = null;
  if (talents.status === "ready") talentsSaid = BUILDS_MESSAGES.talentsAnnounced(talents.preset.title);
  else if (talents.status === "none") talentsSaid = BUILDS_MESSAGES.noTalentsAnnounced;
  let gearSaid: string | null = null;
  if (gear.status === "error") gearSaid = BUILDS_MESSAGES.gearErrorAnnounced;
  else if (gear.status === "ready" && level !== null) gearSaid = BUILDS_MESSAGES.gearAnnounced(level);
  const message = talentsSaid && gearSaid ? BUILDS_MESSAGES.buildAnnounced(playstyle.label, talentsSaid, gearSaid) : undefined;
  useAnnouncement(useDebouncedValue(message, BUILDS_ANNOUNCE_DELAY_MS), "polite", { onChangeOnly: true });
}
