/**
 * Packages "Pin all", end to end: with no game or map filter picked ("All games"), pinning a
 * package must put its lineups where that map's round mode reads them. Pins used to go under the
 * page's empty filter slugs, so round mode never saw them.
 * Pins live in localStorage; the packages, maps and map board APIs are mocked, every other call answers 404.
 *
 * Run: npx playwright test --config=playwright.layout.config.ts packages-pin-all
 */
import { test, expect } from "@platform/ui/test-support/crashGuard";
import { stubUnmatchedApi } from "@platform/ui/test-support/mockSession";
import { apiPath } from "@platform/ui/test-support/apiPath";
import { json } from "@platform/ui/test-support/mockResponse";
import type { GameMap, LineupPackage, PinAllResponse } from "@mygamingassistant/api-client/types/game";
import { GAME_SLUG, MAP_PATH, MIRAGE, MIRAGE_LINEUPS, stubMapBoard } from "./fixtures/mapBoard";

const PINNED = MIRAGE_LINEUPS.slice(0, 3);
const MIRAGE_MAP: GameMap = { id: MIRAGE.id, slug: MIRAGE.slug, name: MIRAGE.name, minimap_url: MIRAGE.minimap_url };
const PACKAGE: LineupPackage = {
  id: "p-mirage",
  name: "Mirage A execute",
  game_id: "g-cs2",
  map_id: MIRAGE.id,
  side: "any",
  created_at: "2026-12-01T00:00:00Z",
  lineup_ids: PINNED.map((l) => l.id),
};

test.beforeEach(async ({ page }) => {
  await stubUnmatchedApi(page);
  await stubMapBoard(page);
  await page.route(apiPath(new RegExp(`^/games/${GAME_SLUG}/maps$`)), (route) => route.fulfill(json([MIRAGE_MAP])));
  await page.route(apiPath(/^\/lineup-packages$/), (route) => route.fulfill(json([PACKAGE])));
  await page.route(apiPath(new RegExp(`^/lineup-packages/${PACKAGE.id}/pin$`)), (route) =>
    route.fulfill(
      json({ package_id: PACKAGE.id, lineup_ids: PACKAGE.lineup_ids, message: "Pinned" } satisfies PinAllResponse),
    ),
  );
});

test("Pin all under All games shows the package's lineups in that map's round mode", async ({ page }) => {
  await page.goto("/packages");
  const pinAll = page.getByRole("button", { name: "Pin all" });
  await expect(pinAll).toBeEnabled();
  await pinAll.click();
  await expect(page.getByText(`Pinned ${PINNED.length} lineups.`, { exact: true })).toBeVisible();

  await page.goto(`${MAP_PATH}?round=1`);
  for (const lineup of PINNED) {
    await expect(page.getByRole("heading", { level: 3, name: lineup.title })).toBeVisible();
  }
});
