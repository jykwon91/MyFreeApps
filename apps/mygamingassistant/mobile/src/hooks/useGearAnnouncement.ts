import { gearStatusMessage } from "@mygamingassistant/api-client/wow/lib/gear/gearStatusMessage";
import type { GearDataState } from "@mygamingassistant/api-client/wow/types/gearDataState";
import type { GearPageRanking } from "@mygamingassistant/api-client/wow/types/gearPageRanking";
import type { GearSettings } from "@mygamingassistant/api-client/wow/types/gearSettings";
import { useAnnouncement } from "@platform/mobile";
import { GEAR_ANNOUNCE_DELAY_MS } from "../constants/wowGear";
import { gearRankingKey } from "../utils/gearRankingKey";

/** Says the heading of the Best gear table once the choices stop moving; nothing while the items load or when they couldn't (the retry panel says so itself). A changed list under an unchanged heading is read again. */
export function useGearAnnouncement(settings: GearSettings, state: GearDataState, page: GearPageRanking): void {
  const message = state.status === "ready" ? gearStatusMessage(settings, state, page) : undefined;
  useAnnouncement(message, "polite", { delayMs: GEAR_ANNOUNCE_DELAY_MS, repeatKey: gearRankingKey(page.ranking) });
}
