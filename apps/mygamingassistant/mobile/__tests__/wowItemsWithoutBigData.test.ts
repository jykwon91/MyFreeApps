/**
 * The Items list and the item page load with the item-icon map, the 1.3 MB item list and the food, recipe-source and rank-trainer
 * data kept out: each is read only by a screen that needs it, and Items doesn't. The item page's own imports (recipe sources and the
 * world map's trip code) are what could pull them in, so the route files and a page's data load here with all five throwing.
 */
import { loadItemIndex } from "@mygamingassistant/api-client/wow/lib/itemBrowser/loadItemIndex";
import { loadItemPage } from "@mygamingassistant/api-client/wow/lib/itemPages/itemPageLoader";
import { ITEM_PAGE_RESULT } from "@mygamingassistant/api-client/wow/types/itemPages/itemPageResultKind";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
for (const file of ["icons/wowIcons.json", "items/items.json", "food/foods.json", "food/classic/recipeSources.json", "worldMap/classic/classicRankTrainers.json"]) {
  jest.doMock(`@mygamingassistant/api-client/wow/data/${file}`, () => {
    throw new Error(`${file} was loaded`);
  });
}

describe("the item routes", () => {
  it.each(["../app/(app)/wow-forever/items/index", "../app/(app)/wow-forever/items/[id]", "../app/(app)/wow-forever/_layout"])("%s loads without them", (route) => {
    expect(jest.requireActual<{ default: unknown }>(route).default).toBeInstanceOf(Function);
  });

  it("load the list and an item page without them", async () => {
    await expect(loadItemIndex()).resolves.toMatchObject({ items: expect.any(Array) });
    await expect(loadItemPage(11815)).resolves.toMatchObject({ kind: ITEM_PAGE_RESULT.found });
    await expect(loadItemPage(14152)).resolves.toMatchObject({ kind: ITEM_PAGE_RESULT.found });
    await expect(loadItemPage(4817)).resolves.toMatchObject({ kind: ITEM_PAGE_RESULT.found });
  });
});
