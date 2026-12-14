/** "Have it" ticks come from the character's worn gear and saved bags; the player's own tick stays possible. */
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import OwnedBagsNotice from "@/games/wow-forever/components/owned/OwnedBagsNotice";
import PreBisTick from "@/games/wow-forever/components/preBis/PreBisTick";
import RaidSupplyRow from "@/games/wow-forever/components/raidPrep/RaidSupplyRow";
import { store } from "@/lib/store";
import { buildOwnedItems } from "@mygamingassistant/api-client/wow/lib/owned/buildOwnedItems";
import { NO_OWNERSHIP } from "@mygamingassistant/api-client/wow/lib/owned/noOwnership";

// How to get it needs the whole recipe and source data; these tests are about the tick.
vi.mock("@/games/wow-forever/components/raidPrep/RaidSupplyHowTo", () => ({ default: () => null }));

const TWO_DAYS_AGO = Date.now() - 2 * 24 * 3_600_000;
const FRESH = Date.now() - 60_000;

function bagsAt(savedAt: number) {
  return { character: "Testy Tester", savedAt, items: { "13446": { bags: 3, bank: 2, mail: 0, auctions: 0, unbound: 5 } } };
}

const ROW = [13446, "essential", "emergency self-heal"] as const;
const ITEM = { name: "Major Healing Potion" } as never;
const CONTEXT = { recipes: new Map(), sources: {}, prices: null, player: {} } as never;

function renderSupply(have: typeof NO_OWNERSHIP, known: boolean, checked = false, onToggle = vi.fn()) {
  render(
    <Provider store={store}>
      <MemoryRouter>
        <RaidSupplyRow row={ROW as never} item={ITEM} checked={checked} onToggle={onToggle} have={have} known={known} context={CONTEXT} />
      </MemoryRouter>
    </Provider>,
  );
  return onToggle;
}

describe("a raid supply", () => {
  it("is ticked for you, and locked, when it is in the bags or bank", () => {
    renderSupply({ ...NO_OWNERSHIP, bags: 3, bank: 2 }, true);
    const box = screen.getByRole("checkbox", { name: "Packed Major Healing Potion" });
    expect(box).toBeChecked();
    expect(box).toBeDisabled();
    expect(screen.getByTestId("raid-prep-supply-held")).toHaveAttribute("data-source", "auto");
    expect(screen.getByTestId("raid-prep-supply-held")).toHaveTextContent("Packed automatically: 5 in your bags or bank");
  });

  it("is left to the player when none is carried, and says so", async () => {
    const onToggle = renderSupply(NO_OWNERSHIP, true);
    expect(screen.getByTestId("raid-prep-supply-held")).toHaveTextContent("None in your bags or bank");
    await userEvent.click(screen.getByRole("checkbox", { name: "Packed Major Healing Potion" }));
    expect(onToggle).toHaveBeenCalledOnce();
  });

  it("tells the player's own tick from an automatic one", () => {
    renderSupply(NO_OWNERSHIP, true, true);
    expect(screen.getByRole("checkbox", { name: "Packed Major Healing Potion" })).toBeChecked();
    expect(screen.getByText("Ticked by you.")).toBeInTheDocument();
  });

  it("shows no count and doesn't guess when no bags were added", () => {
    renderSupply(NO_OWNERSHIP, false);
    expect(screen.queryByTestId("raid-prep-supply-held")).not.toBeInTheDocument();
  });
});

describe("PreBisTick", () => {
  it.each([
    ["equipped", false, "Wearing it", true],
    ["carried", false, "In bags or bank", true],
    ["missing", false, "Don't have it", false],
    ["missing", true, "Have it (you ticked)", false],
    ["unknown", false, "Have it", false],
  ] as const)("%s, ticked by player %s → %s", (status, checked, text, locked) => {
    render(<PreBisTick label="Abyss Shard" checked={checked} status={status} onToggle={() => undefined} />);
    expect(screen.getByText(text)).toBeInTheDocument();
    const box = screen.getByRole("checkbox", { name: "I have Abyss Shard" });
    expect(box.hasAttribute("disabled")).toBe(locked);
    expect((box as HTMLInputElement).checked).toBe(locked || checked);
  });
});

describe("OwnedBagsNotice", () => {
  function renderNotice(owned: ReturnType<typeof buildOwnedItems>) {
    render(
      <MemoryRouter>
        <OwnedBagsNotice owned={owned} />
      </MemoryRouter>,
    );
  }

  it("asks for a character first, with a link", () => {
    renderNotice(buildOwnedItems({ character: null, sameClass: true, worn: [], bags: null }));
    expect(screen.getByRole("link", { name: "Find my character" })).toBeInTheDocument();
    expect(screen.queryByTestId("owned-bags-file")).not.toBeInTheDocument();
  });

  it("prompts to add the bags, with a file button, when none were added", () => {
    renderNotice(buildOwnedItems({ character: "Testy Tester", sameClass: true, worn: [], bags: null }));
    expect(screen.getByTestId("owned-notice")).toHaveTextContent("Add your bags and bank");
    expect(screen.getByTestId("owned-bags-file")).toBeInTheDocument();
  });

  it("says how old the bags are, and warns once they are old", () => {
    renderNotice(buildOwnedItems({ character: "Testy Tester", sameClass: true, worn: [], bags: bagsAt(TWO_DAYS_AGO) }));
    expect(screen.getByTestId("owned-notice")).toHaveTextContent("Bags and bank last read 2 days ago");
    expect(screen.getByTestId("owned-notice")).toHaveTextContent("Old:");
    expect(screen.getByText("Update from Syndicator.lua")).toBeInTheDocument();
  });

  it("doesn't warn about a fresh reading", () => {
    renderNotice(buildOwnedItems({ character: "Testy Tester", sameClass: true, worn: [], bags: bagsAt(FRESH) }));
    expect(screen.getByTestId("owned-notice")).not.toHaveTextContent("Old:");
  });

  it("is silent on a page for another class", () => {
    renderNotice(buildOwnedItems({ character: "Testy Tester", sameClass: false, worn: [], bags: null }));
    expect(screen.queryByTestId("owned-notice")).not.toBeInTheDocument();
  });
});
