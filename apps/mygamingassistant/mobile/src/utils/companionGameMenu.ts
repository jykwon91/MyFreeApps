import type { MoreMenuGroup, MoreMenuItem } from "@platform/mobile";
import type { CompanionGameEntry } from "@mygamingassistant/api-client/types/companionGameEntry";
import type { GameFeature } from "@mygamingassistant/api-client/types/gameFeature";
import { DESCRIBED_PAGES, OVERVIEW_LABEL } from "../constants/companionMenu";

function toItem(feature: GameFeature): MoreMenuItem {
  return {
    label: feature.title,
    webPath: feature.path,
    ...(DESCRIBED_PAGES.includes(feature.path) ? { description: feature.description } : {}),
  };
}

/** The website's menu for a companion game: its groups in order, Overview leading the group the game names. */
export function companionGameMenu(game: CompanionGameEntry, heading: string): MoreMenuGroup[] {
  return game.categories.map((category, index) => ({
    ...(index === 0 ? { heading } : {}),
    title: category.title,
    items: [
      ...(category.id === game.overviewCategory ? [{ label: OVERVIEW_LABEL, webPath: game.landingPath }] : []),
      ...game.features.filter((feature) => feature.category === category.id).map(toItem),
    ],
  }));
}
