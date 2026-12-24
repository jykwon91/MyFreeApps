import { renderRouter } from "expo-router/testing-library";
import RootLayout from "../app/_layout";
import AppLayout, { unstable_settings as appSettings } from "../app/(app)/_layout";
import TabsLayout from "../app/(app)/(tabs)/_layout";
import Maps from "../app/(app)/[gameSlug]/index";
import MapDetail from "../app/(app)/[gameSlug]/[mapSlug]";
import LineupDetail from "../app/(app)/lineups/[id]";
import Games from "../app/(app)/(tabs)/index";
import More from "../app/(app)/(tabs)/more";
import Packages from "../app/(app)/(tabs)/packages";
import PackageDetail from "../app/(app)/packages/[id]";
import SupportRoute from "../app/(app)/support-myfreeapps";
import NotFoundRoute from "../app/+not-found";
import WowForeverLayout, { unstable_settings as wowSettings } from "../app/(app)/wow-forever/_layout";
import WowMenu from "../app/(app)/wow-forever/index";
import WowServerStatus from "../app/(app)/wow-forever/server-status";
import WowCharacters from "../app/(app)/wow-forever/character/index";
import WowCharacter from "../app/(app)/wow-forever/character/[slug]";
import WowClasses from "../app/(app)/wow-forever/classes/index";
import WowClass from "../app/(app)/wow-forever/classes/[class]";
import WowAsk from "../app/(app)/wow-forever/ask";
import WowAuctionHouse from "../app/(app)/wow-forever/auction-house";
import WowGear from "../app/(app)/wow-forever/gear";
import WowMap from "../app/(app)/wow-forever/map";
import WowAdvisor from "../app/(app)/wow-forever/advisor";
import WowPreBis from "../app/(app)/wow-forever/pre-bis";
import WowRaids from "../app/(app)/wow-forever/raids/index";
import WowRaid from "../app/(app)/wow-forever/raids/[webId]";
import WowGoalPlanner from "../app/(app)/wow-forever/goal-planner";
import WowRaidPrep from "../app/(app)/wow-forever/raid-prep";
import WowBuilds from "../app/(app)/wow-forever/builds/index";
import WowBuild from "../app/(app)/wow-forever/builds/[style]";
import WowChanges from "../app/(app)/wow-forever/changes";
import WowDownrank from "../app/(app)/wow-forever/downrank";
import WowDungeons from "../app/(app)/wow-forever/dungeons/index";
import WowDungeon from "../app/(app)/wow-forever/dungeons/[slug]";
import WowCompare from "../app/(app)/wow-forever/compare";
import WowFoods from "../app/(app)/wow-forever/food/index";
import WowFood from "../app/(app)/wow-forever/food/[foodId]";
import WowGold from "../app/(app)/wow-forever/gold";
import WowGuild from "../app/(app)/wow-forever/topdeadcenter";
import WowLegacy from "../app/(app)/wow-forever/legacy";
import WowHunterPets from "../app/(app)/wow-forever/hunter-pets";
import WowItems from "../app/(app)/wow-forever/items/index";
import WowItem from "../app/(app)/wow-forever/items/[id]";
import WowMacros from "../app/(app)/wow-forever/macros";
import WowRaces from "../app/(app)/wow-forever/races/index";
import WowRace from "../app/(app)/wow-forever/races/[race]";
import WowSpellbooks from "../app/(app)/wow-forever/spellbook/index";
import WowSpellbook from "../app/(app)/wow-forever/spellbook/[class]";
import WowCrates from "../app/(app)/wow-forever/crates";
import WowLibrary from "../app/(app)/wow-forever/library";
import WowProfessions from "../app/(app)/wow-forever/professions";
import WowQuests from "../app/(app)/wow-forever/quests/index";
import WowQuest from "../app/(app)/wow-forever/quests/[id]";
import WowRares from "../app/(app)/wow-forever/rares";
import WowRecipeDrops from "../app/(app)/wow-forever/recipe-drops";
import WowRecipes from "../app/(app)/wow-forever/recipes/index";
import WowRecipeFarm from "../app/(app)/wow-forever/recipes/farm";
import WowSuggest from "../app/(app)/wow-forever/suggest";
import WowTalents from "../app/(app)/wow-forever/talents/index";
import WowTalentClass from "../app/(app)/wow-forever/talents/[class]";
import WowReputation from "../app/(app)/wow-forever/reputation";
import WowVendors from "../app/(app)/wow-forever/vendors";
import WowTrainers from "../app/(app)/wow-forever/trainers/index";
import WowTrainer from "../app/(app)/wow-forever/trainers/[subject]";
import WowWrits from "../app/(app)/wow-forever/writs";

/** The app's own layouts and screens, as expo-router would find them under app/. */
export const APP_ROUTES = {
  _layout: RootLayout,
  "+not-found": NotFoundRoute,
  "(app)/_layout": { default: AppLayout, unstable_settings: appSettings },
  "(app)/(tabs)/_layout": TabsLayout,
  "(app)/(tabs)/index": Games,
  "(app)/(tabs)/packages": Packages,
  "(app)/(tabs)/more": More,
  "(app)/[gameSlug]/index": Maps,
  "(app)/[gameSlug]/[mapSlug]": MapDetail,
  "(app)/lineups/[id]": LineupDetail,
  "(app)/packages/[id]": PackageDetail,
  "(app)/support-myfreeapps": SupportRoute,
  "(app)/wow-forever/_layout": { default: WowForeverLayout, unstable_settings: wowSettings },
  "(app)/wow-forever/index": WowMenu,
  "(app)/wow-forever/server-status": WowServerStatus,
  "(app)/wow-forever/ask": WowAsk,
  "(app)/wow-forever/auction-house": WowAuctionHouse,
  "(app)/wow-forever/changes": WowChanges,
  "(app)/wow-forever/gear": WowGear,
  "(app)/wow-forever/map": WowMap,
  "(app)/wow-forever/advisor": WowAdvisor,
  "(app)/wow-forever/pre-bis": WowPreBis,
  "(app)/wow-forever/raids/index": WowRaids,
  "(app)/wow-forever/raids/[webId]": WowRaid,
  "(app)/wow-forever/goal-planner": WowGoalPlanner,
  "(app)/wow-forever/raid-prep": WowRaidPrep,
  "(app)/wow-forever/builds/index": WowBuilds,
  "(app)/wow-forever/builds/[style]": WowBuild,
  "(app)/wow-forever/downrank": WowDownrank,
  "(app)/wow-forever/dungeons/index": WowDungeons,
  "(app)/wow-forever/dungeons/[slug]": WowDungeon,
  "(app)/wow-forever/compare": WowCompare,
  "(app)/wow-forever/food/index": WowFoods,
  "(app)/wow-forever/food/[foodId]": WowFood,
  "(app)/wow-forever/gold": WowGold,
  "(app)/wow-forever/topdeadcenter": WowGuild,
  "(app)/wow-forever/legacy": WowLegacy,
  "(app)/wow-forever/hunter-pets": WowHunterPets,
  "(app)/wow-forever/items/index": WowItems,
  "(app)/wow-forever/items/[id]": WowItem,
  "(app)/wow-forever/macros": WowMacros,
  "(app)/wow-forever/character/index": WowCharacters,
  "(app)/wow-forever/character/[slug]": WowCharacter,
  "(app)/wow-forever/classes/index": WowClasses,
  "(app)/wow-forever/classes/[class]": WowClass,
  "(app)/wow-forever/races/index": WowRaces,
  "(app)/wow-forever/races/[race]": WowRace,
  "(app)/wow-forever/spellbook/index": WowSpellbooks,
  "(app)/wow-forever/spellbook/[class]": WowSpellbook,
  "(app)/wow-forever/suggest": WowSuggest,
  "(app)/wow-forever/talents/index": WowTalents,
  "(app)/wow-forever/talents/[class]": WowTalentClass,
  "(app)/wow-forever/trainers/index": WowTrainers,
  "(app)/wow-forever/trainers/[subject]": WowTrainer,
  "(app)/wow-forever/writs": WowWrits,
  "(app)/wow-forever/crates": WowCrates,
  "(app)/wow-forever/library": WowLibrary,
  "(app)/wow-forever/professions": WowProfessions,
  "(app)/wow-forever/quests/index": WowQuests,
  "(app)/wow-forever/quests/[id]": WowQuest,
  "(app)/wow-forever/rares": WowRares,
  "(app)/wow-forever/recipe-drops": WowRecipeDrops,
  "(app)/wow-forever/recipes/index": WowRecipes,
  "(app)/wow-forever/recipes/farm": WowRecipeFarm,
  "(app)/wow-forever/reputation": WowReputation,
  "(app)/wow-forever/vendors": WowVendors,
};

export function renderApp(initialUrl = "/") {
  return renderRouter(APP_ROUTES, { initialUrl });
}
