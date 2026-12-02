import type { Lineup } from "@mygamingassistant/api-client/types/game";
import { LINEUP_DETAIL_MESSAGES } from "../constants/lineupDetail";
import type { LineupPaneNote, LineupPaneSpec } from "../types/LineupPaneSpec";

function throwNote(lineup: Lineup): LineupPaneNote {
  // A placed utility (a trapwire, a turret) is mounted where the player stands, so there is no throw to film: its lineup is complete without one.
  if (lineup.utility_type?.placement === "placed") {
    return { title: LINEUP_DETAIL_MESSAGES.placedTitle, caption: LINEUP_DETAIL_MESSAGES.placedCaption };
  }
  return { title: LINEUP_DETAIL_MESSAGES.noClip, caption: null };
}

/**
 * The four beats of a lineup, in the order the website tells them: stand, aim, throw, landing.
 * Each prefers its looping clip over its still and falls back as the website does; `note` is what it says when it has neither.
 */
export function lineupPanes(lineup: Lineup): LineupPaneSpec[] {
  const noScreenshot: LineupPaneNote = { title: LINEUP_DETAIL_MESSAGES.noScreenshot, caption: null };
  const landingNote: LineupPaneNote = { title: LINEUP_DETAIL_MESSAGES.landsIn, caption: lineup.target_zone?.name ?? LINEUP_DETAIL_MESSAGES.unknownZone };
  const landingImage = lineup.landing_clip_url ? lineup.aim_screenshot_url : lineup.landing_screenshot_url;
  return [
    {
      key: "stand",
      label: LINEUP_DETAIL_MESSAGES.standLabel,
      imageUrl: lineup.stand_screenshot_url,
      clipUrl: lineup.stand_clip_url,
      isZoomed: false,
      note: noScreenshot,
    },
    {
      key: "aim",
      label: LINEUP_DETAIL_MESSAGES.aimLabel,
      imageUrl: lineup.aim_screenshot_url,
      clipUrl: lineup.aim_clip_url,
      isZoomed: true,
      note: noScreenshot,
    },
    {
      key: "throw",
      label: LINEUP_DETAIL_MESSAGES.throwLabel,
      imageUrl: lineup.clip_url ? lineup.stand_screenshot_url : null,
      clipUrl: lineup.clip_url,
      isZoomed: false,
      note: throwNote(lineup),
    },
    {
      key: "landing",
      label: LINEUP_DETAIL_MESSAGES.landingLabel,
      imageUrl: landingImage,
      clipUrl: lineup.landing_clip_url,
      isZoomed: false,
      note: landingNote,
    },
  ];
}
