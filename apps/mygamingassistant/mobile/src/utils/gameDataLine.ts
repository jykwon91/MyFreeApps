import { formatUtcDay } from "@mygamingassistant/api-client/wow/lib/formatUtcDay";
import { clientBuildLabel } from "@mygamingassistant/api-client/wow/lib/whatsNew/clientBuildLabel";
import type { DataRefresh } from "@mygamingassistant/api-client/wow/types/whatsNew/dataRefresh";
import { WOW_FOOTER_MESSAGES } from "../constants/wowFooter";

/** Which game data this build of the app carries: it only changes with a new build. */
export function gameDataLine({ clientBuild, refreshedOn }: DataRefresh): string {
  return WOW_FOOTER_MESSAGES.gameData(clientBuildLabel(clientBuild), formatUtcDay(refreshedOn, { month: "short", day: "numeric", year: "numeric" }, "en-US"));
}
