import { ADVISOR_PATH } from "@mygamingassistant/api-client/wow/data/advisor/advisorCopy";
import { DEFAULT_GEAR_SETTINGS, GEAR_SETTINGS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/gear/gearSettings";
import { PLAYER_OVERRIDES_STORAGE_KEY, PLAYER_SETTINGS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { writeStored } from "@mygamingassistant/api-client/wow/lib/platform/deviceStorage";
import { getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import { FACTION } from "@mygamingassistant/api-client/wow/types/worldMap";
import { serve } from "@platform/mobile/test-support/fakeServer";
import { testCharacter } from "./wowCharacterFixtures";
import { priceList } from "./wowPriceFixtures";

export const ADVISOR_PAGE = ADVISOR_PATH;
export const CHARACTER_ROUTE = "GET /wow/characters/test-character";
export const IN_PROGRESS_ROUTE = "GET /wow/characters/test-character/quests/in-progress";
export const COMPLETED_ROUTE = "GET /wow/characters/test-character/quests/completed";
const PRICES_ROUTE = "GET /wow/prices";
const REFRESH_ROUTE = "GET /wow/prices/refresh";
export const HIDDEN = { includeHiddenElements: true };

/** The selected character: "Test Character", a level 60 warlock (the made-up one the phone's other tests use). */
export function selectTestCharacter(): void {
  writeStored(GEAR_SETTINGS_STORAGE_KEY, { ...DEFAULT_GEAR_SETTINGS, classId: "warlock", specId: "demonology", faction: FACTION.alliance });
  writeStored(PLAYER_SETTINGS_STORAGE_KEY, { faction: FACTION.alliance, classId: "warlock", level: 60, characterSlug: "test-character", zoneId: null, position: null });
}

export function forgetSettings(): void {
  for (const key of [GEAR_SETTINGS_STORAGE_KEY, PLAYER_SETTINGS_STORAGE_KEY, PLAYER_OVERRIDES_STORAGE_KEY]) getWowPlatform().storage.remove(key);
}

/** Every request the Advisor makes for the test character, answered; `over` replaces one. */
export function serveAdvisor(over: Record<string, () => { status: number; data?: unknown }> = {}): void {
  serve({
    [CHARACTER_ROUTE]: () => ({ status: 200, data: testCharacter({ level: 60 }) }),
    [IN_PROGRESS_ROUTE]: () => ({ status: 200, data: { quests: [] } }),
    [COMPLETED_ROUTE]: () => ({ status: 200, data: { quest_ids: [] } }),
    [PRICES_ROUTE]: () => ({ status: 200, data: priceList([]) }),
    [REFRESH_ROUTE]: () => ({ status: 200, data: { source_updated_at: null, fetched_at: null, refresh_available_at: null, refresh_failed_at: null } }),
    ...over,
  });
}
