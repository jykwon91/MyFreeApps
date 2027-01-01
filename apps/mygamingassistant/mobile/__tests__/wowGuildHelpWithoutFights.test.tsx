/**
 * The Help tab's Upgrades view never reads the resistance fights file: the file is in the bundle, but only the Resistance fights view
 * (a hook's `import()`) evaluates it. Here the file throws if anything loads it, and the tab still opens.
 */
import { GUILD_SLUG } from "@mygamingassistant/api-client/wow/data/guild/guildConfig";
import { configureWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import { serve } from "@platform/mobile/test-support/fakeServer";
import { screen } from "@testing-library/react-native";
import { GUILD_TEST_IDS } from "../src/constants/wowGuild";
import { phoneWowPlatform } from "../src/lib/wowPlatform/phoneWowPlatform";
import { renderApp } from "../test-support/renderApp";
import { testGuild } from "../test-support/wowGuildFixtures";
import { testHelpResponse, testResistSimResponse } from "../test-support/wowGuildHelpFixtures";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
jest.mock("@mygamingassistant/api-client/wow/data/guild/resistFights.json", () => {
  throw new Error("resistFights.json was loaded");
});

it("opens the Upgrades view with cards and never loads the fights file", async () => {
  configureWowPlatform(phoneWowPlatform);
  const ok = (data: unknown) => () => ({ status: 200, data });
  serve({ [`GET /wow/guilds/${GUILD_SLUG}`]: ok(testGuild()), [`GET /wow/guilds/${GUILD_SLUG}/help`]: ok(testHelpResponse()), [`GET /wow/guilds/${GUILD_SLUG}/sim`]: ok(testResistSimResponse()) });
  await renderApp(`/wow-forever/${GUILD_SLUG}?tab=help`);
  expect((await screen.findAllByTestId(GUILD_TEST_IDS.helpCard)).length).toBeGreaterThan(0);
});
