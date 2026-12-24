import { CHANGES_COPY } from "@mygamingassistant/api-client/wow/data/changes/changesCopy";
import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";
import { CLASSES_COPY } from "@mygamingassistant/api-client/wow/data/classes/classesCopy";
import { DOWNRANK_COPY } from "@mygamingassistant/api-client/wow/data/downrank/downrankCopy";
import { HUNTER_PETS_COPY } from "@mygamingassistant/api-client/wow/data/hunterPets/hunterPetsCopy";
import { ITEM_BROWSER_COPY } from "@mygamingassistant/api-client/wow/data/itemBrowser/itemBrowserCopy";
import { MACROS_COPY } from "@mygamingassistant/api-client/wow/data/macros/macrosCopy";
import { RACES_COPY } from "@mygamingassistant/api-client/wow/data/races/racesCopy";
import { SPELLBOOK_COPY } from "@mygamingassistant/api-client/wow/data/spellbook/spellbookCopy";
import { useStackScreenOptions } from "@platform/mobile";
import { Stack } from "expo-router";
import { Platform } from "react-native";
import { CHARACTER_HUB_ROUTE, CHARACTER_SHEET_ROUTE } from "../../../src/constants/wowCharacter";
import { SERVER_STATUS_MESSAGES } from "../../../src/constants/serverStatus";
import { ITEM_MESSAGES } from "../../../src/constants/wowItems";
import { ADVISOR_TITLE } from "../../../src/constants/wowAdvisor";
import { ASK_TITLE } from "../../../src/constants/wowAsk";
import { AUCTION_HOUSE_TITLE } from "../../../src/constants/wowAuctionHouse";
import { CRATES_TITLE } from "../../../src/constants/wowCrates";
import { BUILDS_TITLE } from "../../../src/constants/wowBuilds";
import { GEAR_TITLE } from "../../../src/constants/wowGear";
import { GUILD_ROUTE, GUILD_TITLE } from "../../../src/constants/wowGuild";
import { MAP_TITLE } from "../../../src/constants/wowMap";
import { PRE_BIS_TITLE } from "../../../src/constants/wowPreBis";
import { RAID_ENTRY_TITLE, RAID_TITLE } from "../../../src/constants/wowRaid";
import { RAID_PREP_TITLE } from "../../../src/constants/wowRaidPrep";
import { COMPARE_TITLE } from "../../../src/constants/wowCompare";
import { DROP_RECIPES_TITLE } from "../../../src/constants/wowDropRecipes";
import { DUNGEON_TITLE, DUNGEONS_TITLE } from "../../../src/constants/wowDungeons";
import { FOOD_DETAIL_TITLE, FOOD_TITLE } from "../../../src/constants/wowFood";
import { GOAL_PLANNER_TITLE } from "../../../src/constants/wowGoalPlanner";
import { GOLD_TITLE } from "../../../src/constants/wowGold";
import { LEGACY_TITLE } from "../../../src/constants/wowLegacy";
import { LIBRARY_TITLE } from "../../../src/constants/wowLibrary";
import { PROFESSIONS_TITLE } from "../../../src/constants/wowProfessions";
import { FARM_TITLE } from "../../../src/constants/wowFarm";
import { RECIPES_TITLE } from "../../../src/constants/wowRecipes";
import { QUEST_TITLE, QUESTS_TITLE } from "../../../src/constants/wowQuests";
import { RARES_TITLE } from "../../../src/constants/wowRares";
import { REPUTATION_TITLE } from "../../../src/constants/wowReputation";
import { SUGGEST_TITLE } from "../../../src/constants/wowSuggest";
import { TALENTS_TITLE } from "../../../src/constants/wowTalents";
import { VENDORS_TITLE } from "../../../src/constants/wowVendors";
import { TRAINERS_TITLE } from "../../../src/constants/wowTrainers";
import { WRITS_TITLE } from "../../../src/constants/wowWrits";
import { WOW_GAME_NAME, WOW_MENU_ROUTE } from "../../../src/constants/wowMenu";
import ParentBackButton from "../../../src/features/navigation/ParentBackButton";
import FollowSelectedCharacter from "../../../src/features/wow/character/FollowSelectedCharacter";
import SavedCharacterSheetKeeper from "../../../src/features/wow/character/SavedCharacterSheetKeeper";
import SavedCompletedQuestsKeeper from "../../../src/features/wow/dungeons/SavedCompletedQuestsKeeper";

// A cold deep link to a WoW page still has the menu underneath.
export const unstable_settings = { anchor: WOW_MENU_ROUTE };

export default function WowForeverLayout() {
  const stackOptions = useStackScreenOptions();
  return (
    <>
      {/* On every WoW page. */}
      <FollowSelectedCharacter />
      <SavedCharacterSheetKeeper />
      <SavedCompletedQuestsKeeper />
      <Stack screenOptions={stackOptions}>
        {/* iOS draws no back button on a nested stack's first screen; Android already does. */}
        <Stack.Screen
          name={WOW_MENU_ROUTE}
          options={{ title: WOW_GAME_NAME, headerLeft: Platform.OS === "ios" ? () => <ParentBackButton /> : undefined }}
        />
        <Stack.Screen name="raids/index" options={{ title: RAID_ENTRY_TITLE }} />
        <Stack.Screen name="raids/[webId]" options={{ title: RAID_TITLE }} />
        <Stack.Screen name="advisor" options={{ title: ADVISOR_TITLE }} />
        <Stack.Screen name="ask" options={{ title: ASK_TITLE }} />
        <Stack.Screen name="auction-house" options={{ title: AUCTION_HOUSE_TITLE }} />
        <Stack.Screen name="builds/index" options={{ title: BUILDS_TITLE }} />
        <Stack.Screen name="builds/[style]" options={{ title: BUILDS_TITLE }} />
        <Stack.Screen name="changes" options={{ title: CHANGES_COPY.title }} />
        <Stack.Screen name={CHARACTER_HUB_ROUTE} options={{ title: CHARACTER_COPY.title }} />
        <Stack.Screen name={CHARACTER_SHEET_ROUTE} options={{ title: CHARACTER_COPY.title }} />
        <Stack.Screen name="classes/index" options={{ title: CLASSES_COPY.title }} />
        <Stack.Screen name="classes/[class]" options={{ title: CLASSES_COPY.title }} />
        <Stack.Screen name="dungeons/index" options={{ title: DUNGEONS_TITLE }} />
        <Stack.Screen name="dungeons/[slug]" options={{ title: DUNGEON_TITLE }} />
        <Stack.Screen name="downrank" options={{ title: DOWNRANK_COPY.title }} />
        <Stack.Screen name="food/index" options={{ title: FOOD_TITLE }} />
        <Stack.Screen name="food/[foodId]" options={{ title: FOOD_DETAIL_TITLE }} />
        <Stack.Screen name="gear" options={{ title: GEAR_TITLE }} />
        <Stack.Screen name="gold" options={{ title: GOLD_TITLE }} />
        <Stack.Screen name={GUILD_ROUTE} options={{ title: GUILD_TITLE }} />
        <Stack.Screen name="map" options={{ title: MAP_TITLE }} />
        <Stack.Screen name="pre-bis" options={{ title: PRE_BIS_TITLE }} />
        <Stack.Screen name="goal-planner" options={{ title: GOAL_PLANNER_TITLE }} />
        <Stack.Screen name="raid-prep" options={{ title: RAID_PREP_TITLE }} />
        <Stack.Screen name="hunter-pets" options={{ title: HUNTER_PETS_COPY.title }} />
        <Stack.Screen name="items/index" options={{ title: ITEM_BROWSER_COPY.title }} />
        <Stack.Screen name="items/[id]" options={{ title: ITEM_MESSAGES.itemTitle }} />
        <Stack.Screen name="compare" options={{ title: COMPARE_TITLE }} />
        <Stack.Screen name="legacy" options={{ title: LEGACY_TITLE }} />
        <Stack.Screen name="macros" options={{ title: MACROS_COPY.title }} />
        <Stack.Screen name="races/index" options={{ title: RACES_COPY.title }} />
        <Stack.Screen name="races/[race]" options={{ title: RACES_COPY.title }} />
        <Stack.Screen name="server-status" options={{ title: SERVER_STATUS_MESSAGES.title }} />
        <Stack.Screen name="spellbook/index" options={{ title: SPELLBOOK_COPY.title }} />
        <Stack.Screen name="spellbook/[class]" options={{ title: SPELLBOOK_COPY.title }} />
        <Stack.Screen name="suggest" options={{ title: SUGGEST_TITLE }} />
        <Stack.Screen name="talents/index" options={{ title: TALENTS_TITLE }} />
        <Stack.Screen name="talents/[class]" options={{ title: TALENTS_TITLE }} />
        <Stack.Screen name="trainers/index" options={{ title: TRAINERS_TITLE }} />
        <Stack.Screen name="trainers/[subject]" options={{ title: TRAINERS_TITLE }} />
        <Stack.Screen name="crates" options={{ title: CRATES_TITLE }} />
        <Stack.Screen name="library" options={{ title: LIBRARY_TITLE }} />
        <Stack.Screen name="quests/index" options={{ title: QUESTS_TITLE }} />
        <Stack.Screen name="quests/[id]" options={{ title: QUEST_TITLE }} />
        <Stack.Screen name="professions" options={{ title: PROFESSIONS_TITLE }} />
        <Stack.Screen name="recipes/index" options={{ title: RECIPES_TITLE }} />
        <Stack.Screen name="recipes/farm" options={{ title: FARM_TITLE }} />
        <Stack.Screen name="rares" options={{ title: RARES_TITLE }} />
        <Stack.Screen name="recipe-drops" options={{ title: DROP_RECIPES_TITLE }} />
        <Stack.Screen name="reputation" options={{ title: REPUTATION_TITLE }} />
        <Stack.Screen name="vendors" options={{ title: VENDORS_TITLE }} />
        <Stack.Screen name="writs" options={{ title: WRITS_TITLE }} />
      </Stack>
    </>
  );
}
