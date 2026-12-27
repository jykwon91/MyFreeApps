import { GUILD_SLUG } from "@mygamingassistant/api-client/wow/data/guild/guildConfig";
import { GUILD_BANNER_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildBannerConfig";
import { GUILD_REFRESH_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildRefreshConfig";
import { refreshCooldownCopy } from "@mygamingassistant/api-client/wow/data/refreshCooldownCopy";
import { PLAYER_OVERRIDES_STORAGE_KEY, PLAYER_SETTINGS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import type { GuildResponse } from "@mygamingassistant/api-client/wow/types/guild/guildResponse";
import { baseApi } from "@platform/core/store/baseApi";
import { serve } from "@platform/mobile/test-support/fakeServer";
import type { FakeRoute } from "@platform/mobile/test-support/types/FakeRoute";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { GUILD_TEST_IDS } from "../src/constants/wowGuild";
import { store } from "../src/lib/store";
import { renderApp } from "../test-support/renderApp";
import { testGuild } from "../test-support/wowGuildFixtures";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));

const PAGE = `/wow-forever/${GUILD_SLUG}`;
const ASK = `GET /wow/guilds/${GUILD_SLUG}`;
const START = `POST /wow/guilds/${GUILD_SLUG}/refresh`;
const STARTED = { status: 202, data: { status: "started", retry_after_seconds: 600 } };
const HIDDEN = { includeHiddenElements: true };
const pressRefresh = async () => fireEvent.press(await screen.findByRole("button", { name: GUILD_REFRESH_COPY.button }));

/** The guild as the server holds it: `change` runs when a refresh is started, so the next read shows what the refresh did. */
function serveGuild(first: GuildResponse, start: FakeRoute, change?: (current: GuildResponse) => GuildResponse) {
  let current = first;
  return serve({
    [ASK]: () => ({ status: 200, data: current }),
    [START]: (body, params) => {
      if (change) current = change(current);
      return start(body, params);
    },
  });
}

beforeEach(() => {
  for (const key of [PLAYER_SETTINGS_STORAGE_KEY, PLAYER_OVERRIDES_STORAGE_KEY]) getWowPlatform().storage.remove(key);
  store.dispatch(baseApi.util.resetApiState());
});

describe("Refresh now on the guild banner", () => {
  it("is shown with its explainer when the guild can be refreshed, and left out when it can't", async () => {
    serveGuild(testGuild({ can_refresh: true }), () => STARTED);
    await renderApp(PAGE);
    await screen.findByTestId(GUILD_TEST_IDS.banner);
    expect(screen.getByRole("button", { name: GUILD_REFRESH_COPY.button })).toBeTruthy();
    expect(screen.getByText(GUILD_BANNER_COPY.refreshExplainer)).toBeTruthy();
  });

  it("is left out, with no explainer, when the guild can't be refreshed", async () => {
    serveGuild(testGuild({ can_refresh: false }), () => STARTED);
    await renderApp(PAGE);
    await screen.findByTestId(GUILD_TEST_IDS.banner);
    expect(screen.queryByRole("button", { name: GUILD_REFRESH_COPY.button })).toBeNull();
    expect(screen.queryByText(GUILD_BANNER_COPY.refreshExplainer)).toBeNull();
  });

  it("starts the refresh, shows it running on the button, and says it worked once the roster is newer", async () => {
    let arrive: () => void = () => undefined;
    const guild = testGuild({ roster_updated_at: "2026-12-01T10:00:00Z" });
    const sent = serveGuild(
      guild,
      () => new Promise((resolve) => (arrive = () => resolve(STARTED))),
      (current) => ({ ...current, roster_updated_at: "2026-12-02T10:00:00Z" }),
    );
    await renderApp(PAGE);
    await pressRefresh();
    const running = await screen.findByRole("button", { name: GUILD_REFRESH_COPY.loading });
    expect(running).toBeDisabled();
    arrive();
    expect(await screen.findByRole("alert", { name: GUILD_REFRESH_COPY.success })).toBeTruthy();
    expect(sent.filter((request) => request.route === START)).toHaveLength(1);
  });

  it("says Blizzard didn't answer when the refresh ends in a failure", async () => {
    serveGuild(
      testGuild({ roster_updated_at: "2026-12-01T10:00:00Z" }),
      () => STARTED,
      (current) => ({ ...current, refresh_failed: true, refresh_failed_at: "2026-12-02T10:00:00Z" }),
    );
    await renderApp(PAGE);
    await pressRefresh();
    expect(await screen.findByRole("alert", { name: GUILD_REFRESH_COPY.failed })).toBeTruthy();
  });

  it("says too many refreshes when the server refuses the press, and offers it again", async () => {
    serveGuild(testGuild(), () => ({ status: 429, data: { detail: "slow down" } }));
    await renderApp(PAGE);
    await pressRefresh();
    expect(await screen.findByRole("alert", { name: GUILD_REFRESH_COPY.tooMany })).toBeTruthy();
    await waitFor(() => expect(screen.getByRole("button", { name: GUILD_REFRESH_COPY.button })).toBeEnabled());
  });

  it("says it couldn't start when the server fails", async () => {
    serveGuild(testGuild(), () => ({ status: 500, data: { detail: "no" } }));
    await renderApp(PAGE);
    await pressRefresh();
    expect(await screen.findByRole("alert", { name: GUILD_REFRESH_COPY.startFailed })).toBeTruthy();
  });

  it("waits out a cooldown the server reports, saying how long, and shows it on the button", async () => {
    serveGuild(testGuild(), () => ({ status: 200, data: { status: "cooldown", retry_after_seconds: 300 } }));
    await renderApp(PAGE);
    await pressRefresh();
    const note = refreshCooldownCopy(5);
    expect(await screen.findByRole("alert", { name: note })).toBeTruthy();
    expect(await screen.findByTestId(GUILD_TEST_IDS.refreshNote)).toHaveTextContent(note);
    expect(screen.getByRole("button", { name: GUILD_REFRESH_COPY.button })).toBeDisabled();
  });

  it("opens already cooling down when the guild says when it can be refreshed again", async () => {
    const soon = new Date(Date.now() + 5 * 60_000).toISOString();
    serveGuild(testGuild({ refresh_available_at: soon }), () => STARTED);
    await renderApp(PAGE);
    expect(await screen.findByText(/Refreshed recently — you can refresh again in \d minutes?\./)).toBeTruthy();
    expect(screen.getByRole("button", { name: GUILD_REFRESH_COPY.button })).toBeDisabled();
    expect(screen.queryByTestId(GUILD_TEST_IDS.refresh, HIDDEN)).toBeTruthy();
  });
});
