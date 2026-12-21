import { gearStatusMessage } from "@mygamingassistant/api-client/wow/lib/gear/gearStatusMessage";
import type { GearDataState } from "@mygamingassistant/api-client/wow/types/gearDataState";
import type { GearPageRanking } from "@mygamingassistant/api-client/wow/types/gearPageRanking";
import type { GearSettings } from "@mygamingassistant/api-client/wow/types/gearSettings";
import { useAnnouncement } from "@platform/mobile";
import { GEAR_ANNOUNCE_DELAY_MS } from "../constants/wowGear";
import { gearRankingKey } from "../utils/gearRankingKey";

/** Says what the Best gear tables show once the choices stop moving (the heading, or that the items couldn't load); nothing while they load. A changed list under an unchanged heading is read again. */
export function useGearAnnouncement(settings: GearSettings, state: GearDataState, page: GearPageRanking): void {
  const message = state.status === "loading" ? undefined : gearStatusMessage(settings, state, page);
  useAnnouncement(message, "polite", { onChangeOnly: true, delayMs: GEAR_ANNOUNCE_DELAY_MS, repeatKey: gearRankingKey(page.ranking) });
}
