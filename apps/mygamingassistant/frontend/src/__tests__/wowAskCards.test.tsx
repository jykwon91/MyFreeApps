import { describe, expect, it, vi, afterEach } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import AskErrorNotice from "@/games/wow-forever/components/ask/AskErrorNotice";
import DungeonCard from "@/games/wow-forever/components/ask/cards/DungeonCard";
import ItemsCard from "@/games/wow-forever/components/ask/cards/ItemsCard";
import NpcResultsCard from "@/games/wow-forever/components/ask/cards/NpcResultsCard";
import PlacesCard from "@/games/wow-forever/components/ask/cards/PlacesCard";
import { ASK_CARD } from "@mygamingassistant/api-client/wow/data/ask/askCardKinds";
import { ASK_FAILURE } from "@mygamingassistant/api-client/wow/data/ask/askFailureKinds";
import { ASK_TOOL } from "@mygamingassistant/api-client/wow/data/ask/askTools";
import { runAskTool } from "@mygamingassistant/api-client/wow/lib/ask/runAskTool";
import { decodeClientItems } from "@mygamingassistant/api-client/wow/lib/decodeClientItems";
import type { AskNpcCard } from "@mygamingassistant/api-client/wow/types/ask/askNpcCard";
import { FACTION } from "@mygamingassistant/api-client/wow/types/worldMap";
import { FIXTURE_FILE } from "./wowClientItemsFixture";
import { iconSources, itemIconFile } from "./wowIconFiles";
import { askToolData } from "./wowAskWorld";

async function desolaceCard(): Promise<AskNpcCard> {
  const out = await runAskTool(
    { type: "tool_use", id: "t", name: ASK_TOOL.searchNpcs, input: { query: "warlock trainer", from_zone: "Desolace" } },
    askToolData({ faction: "H" }),
  );
  if (out.card?.kind !== ASK_CARD.npcs) throw new Error("no card");
  return out.card;
}

async function ironforgeCard(): Promise<AskNpcCard> {
  const out = await runAskTool(
    { type: "tool_use", id: "t", name: ASK_TOOL.searchNpcs, input: { query: "warlock trainer", from_zone: "Ironforge" } },
    askToolData({ faction: FACTION.alliance }),
  );
  if (out.card?.kind !== ASK_CARD.npcs) throw new Error("no card");
  return out.card;
}

/** Rows the mini map shows: single pins plus every member of a "×N" pin. */
function pinnedRows(container: HTMLElement): number {
  const singles = container.querySelectorAll("[data-testid=ask-map-marker]").length;
  const grouped = [...container.querySelectorAll("[data-testid=ask-map-cluster]")].reduce(
    (sum, el) => sum + Number(el.textContent?.replace("×", "")),
    0,
  );
  return singles + grouped;
}

function inRouter(node: React.ReactNode) {
  return render(<MemoryRouter>{node}</MemoryRouter>);
}

afterEach(() => vi.useRealTimers());

describe("NpcResultsCard", () => {
  it("numbers the results on the map, and Route there appears once a row is picked", async () => {
    const card = await desolaceCard();
    inRouter(<NpcResultsCard card={card} />);
    expect(screen.getByText(/Nearest to Desolace/)).toBeTruthy();
    expect(screen.getByRole("img", { name: `Map of ${card.rows[0].zoneName} with the results marked` })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Route there" })).toBeNull();

    const second = card.rows[1];
    fireEvent.click(screen.getByRole("button", { name: new RegExp(second.name) }));
    expect(screen.getByRole("button", { name: new RegExp(second.name) }).getAttribute("aria-pressed")).toBe("true");
    const href = screen.getByRole("link", { name: "Route there" }).getAttribute("href");
    expect(href).toBe(`/wow-forever/map?faction=H&to=npc%3A${second.poiId}&from=pt%3A1443%2C50.0%2C50.0&dir=1`);

    fireEvent.click(screen.getByRole("button", { name: new RegExp(second.name) }));
    expect(screen.queryByRole("link", { name: "Route there" })).toBeNull();
  });

  it("marks only the rows on the shown zone, plus You when the start is on it", async () => {
    const card = await desolaceCard();
    const shownZone = card.rows[0].zoneId;
    const { container } = inRouter(<NpcResultsCard card={{ ...card, origin: { ...card.origin!, zoneId: shownZone } }} />);
    const onZone = card.rows.filter((r) => r.zoneId === shownZone).length;
    expect(pinnedRows(container)).toBe(onZone);
    expect(container.querySelector("[data-testid=ask-map-you]")).not.toBeNull();
  });

  it("every result is on the map: crowded trainers are one pin with a count, never hidden", async () => {
    const card = await ironforgeCard();
    const { container } = inRouter(<NpcResultsCard card={card} />);
    const onZone = card.rows.filter((r) => r.zoneId === card.rows[0].zoneId).length;
    expect(onZone).toBeGreaterThan(1);
    expect(pinnedRows(container)).toBe(onZone);
    const cluster = container.querySelector("[data-testid=ask-map-cluster]");
    expect(cluster?.textContent).toMatch(/^×\d+$/);
  });

  it("picking a row in a crowd pulls its own highlighted pin out", async () => {
    const card = await ironforgeCard();
    const { container } = inRouter(<NpcResultsCard card={card} />);
    const before = pinnedRows(container);
    fireEvent.click(screen.getByRole("button", { name: new RegExp(card.rows[1].name) }));
    const selected = container.querySelector("[data-testid=ask-map-marker].bg-red-600");
    expect(selected?.textContent).toBe(String(card.rows[1].n));
    expect(pinnedRows(container)).toBe(before);
  });
});

describe("AskMiniMap crowd", () => {
  it("keeps the count beside the picked pin when they share a spot", async () => {
    const card = await ironforgeCard();
    const { container } = inRouter(<NpcResultsCard card={card} />);
    expect(container.querySelector("[data-testid=ask-map-cluster]")?.className).not.toMatch(/translate-x-2/);
    fireEvent.click(screen.getByRole("button", { name: new RegExp(card.rows[0].name) }));
    const cluster = container.querySelector("[data-testid=ask-map-cluster]");
    expect(cluster?.textContent).toMatch(/^×\d+$/);
    expect(cluster?.className).toMatch(/translate-x-2/);
  });
});

describe("other cards", () => {
  it("places: a town routes there, a zone opens its map", () => {
    inRouter(
      <PlacesCard
        card={{
          kind: ASK_CARD.places,
          query: "booty",
          rows: [
            { placeId: "town-1434-booty bay", name: "Booty Bay", kind: "town", label: "Booty Bay, Stranglethorn Vale", zoneId: 1434, levels: "30–50" },
            { placeId: "zone-1434", name: "Stranglethorn Vale", kind: "zone", label: "Stranglethorn Vale", zoneId: 1434, levels: null },
          ],
        }}
      />,
    );
    const links = screen.getAllByRole("link");
    expect(links[0].getAttribute("href")).toBe("/wow-forever/map?to=place%3Atown-1434-booty+bay&dir=1");
    expect(links[1].textContent).toBe("Show on the World Map");
    expect(links[1].getAttribute("href")).toBe("/wow-forever/map?m=1434");
  });

  it("dungeon: levels, bosses and its page", () => {
    inRouter(
      <DungeonCard
        card={{ kind: ASK_CARD.dungeon, slug: "deadmines", name: "Deadmines", levelMin: 16, levelMax: 16, requiredLevel: 10, zones: ["Westfall"], bosses: ["Sneed", "Edwin VanCleef"], matchedBoss: null }}
      />,
    );
    expect(screen.getByText(/Level 16 · Can enter from level 10 · Westfall/)).toBeTruthy();
    expect(screen.getAllByRole("listitem").map((li) => li.textContent)).toEqual(["Sneed", "Edwin VanCleef"]);
    expect(screen.getByRole("link", { name: "Open the dungeon page" }).getAttribute("href")).toBe("/wow-forever/dungeons/deadmines");
  });

  it("dungeon with an unknown entry level says nothing about entering", () => {
    inRouter(
      <DungeonCard
        card={{ kind: ASK_CARD.dungeon, slug: "the-drowned-city", name: "The Drowned City", levelMin: 35, levelMax: 35, requiredLevel: null, zones: [], bosses: ["A"], matchedBoss: null }}
      />,
    );
    expect(screen.getByText(/Level 35/)).toBeTruthy();
    expect(screen.queryByText(/Can enter/)).toBeNull();
  });

  it("items link to their item pages", () => {
    const list = decodeClientItems(FIXTURE_FILE, []);
    const items = list.items.slice(0, 2);
    inRouter(<ItemsCard card={{ kind: ASK_CARD.items, query: "x", items, total: 5 }} />);
    expect(screen.getByRole("link", { name: items[0].name }).getAttribute("href")).toContain(String(items[0].id));
    expect(screen.getByText("3 more match — ask with a fuller name.")).toBeTruthy();
    expect(screen.getAllByTestId("game-icon")).toHaveLength(items.length);
    expect(iconSources()[0]).toContain(`/${itemIconFile(items[0].id)}.webp`);
  });
});

describe("AskErrorNotice", () => {
  it("holds Try again back while Retry-After counts down", () => {
    vi.useFakeTimers();
    const onRetry = vi.fn();
    render(
      <AskErrorNotice failure={{ kind: ASK_FAILURE.rateLimited, retryAfterSeconds: 2, at: 0 }} onRetry={onRetry} onNewChat={vi.fn()} />,
    );
    const button = screen.getByRole("button", { name: "Try again in 2 s" }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    act(() => vi.advanceTimersByTime(2100));
    const ready = screen.getByRole("button", { name: "Try again" });
    fireEvent.click(ready);
    expect(onRetry).toHaveBeenCalled();
  });

  it("the daily cap has nothing to press; an expired chat offers New chat", () => {
    const { rerender } = render(
      <AskErrorNotice failure={{ kind: ASK_FAILURE.dailyLimit, retryAfterSeconds: 3600, at: 0 }} onRetry={vi.fn()} onNewChat={vi.fn()} />,
    );
    expect(screen.getByText(/answered all it can for today/)).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
    const onNewChat = vi.fn();
    rerender(<AskErrorNotice failure={{ kind: ASK_FAILURE.chatOver, retryAfterSeconds: null, at: 1 }} onRetry={vi.fn()} onNewChat={onNewChat} />);
    fireEvent.click(screen.getByRole("button", { name: "New chat" }));
    expect(onNewChat).toHaveBeenCalled();
  });
});
