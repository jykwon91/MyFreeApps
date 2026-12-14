/** "Have it" ticks come from the character's worn gear and saved bags; the player's own tick stays possible. */
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import OwnedBagsNotice from "@/games/wow-forever/components/owned/OwnedBagsNotice";
import PreBisTick from "@/games/wow-forever/components/preBis/PreBisTick";
import RaidSupplyRow from "@/games/wow-forever/components/raidPrep/RaidSupplyRow";
import { store } from "@/lib/store";
import { buildOwnedItems } from "@mygamingassistant/api-client/wow/lib/owned/buildOwnedItems";
import type { SupplyTickState } from "@mygamingassistant/api-client/wow/types/raidPrep/supplyTickState";

// How to get it needs the whole recipe and source data; these tests are about the tick.
vi.mock("@/games/wow-forever/components/raidPrep/RaidSupplyHowTo", () => ({ default: () => null }));

const NOW = Date.now();
const TWO_DAYS_AGO = NOW - 2 * 24 * 3_600_000;
const FRESH = NOW - 60_000;

function bagsAt(savedAt: number) {
  return { character: "Testy Tester", savedAt, items: { "13446": { bags: 3, bank: 2, mail: 0, auctions: 0, unbound: 5 } } };
}

const ROW = [13446, "essential", "emergency self-heal"] as const;
const ITEM = { name: "Major Healing Potion" } as never;
const CONTEXT = { recipes: new Map(), sources: {}, prices: null, player: {} } as never;

function renderSupply(state: SupplyTickState, heldText: string | null) {
  const onToggle = vi.fn();
  render(
    <Provider store={store}>
      <MemoryRouter>
        <RaidSupplyRow row={ROW as never} item={ITEM} state={state} heldText={heldText} onToggle={onToggle} context={CONTEXT} />
      </MemoryRouter>
    </Provider>,
  );
  return onToggle;
}

describe("a raid supply", () => {
  it("is ticked for you when it's in the bags, can be unticked, and says it's the bags' tick", async () => {
    const onToggle = renderSupply({ checked: true, manual: false, auto: true }, "You have 3 in your bags");
    const box = screen.getByRole("checkbox", { name: "I have Major Healing Potion" });
    expect(box).toBeChecked();
    expect(box).not.toHaveAttribute("aria-disabled");
    expect(screen.getByTestId("raid-prep-supply-held")).toHaveAttribute("data-source", "auto");
    expect(screen.getByTestId("raid-prep-supply-held")).toHaveTextContent("You have 3 in your bags");
    await userEvent.click(box);
    expect(onToggle).toHaveBeenCalledOnce();
    expect(screen.queryByText("Ticked by you.")).not.toBeInTheDocument();
  });

  it("is left to the player when none is in the bags, and says so", async () => {
    const onToggle = renderSupply({ checked: false, manual: false, auto: false }, "None in your bags · 2 in the bank, not packed");
    expect(screen.getByTestId("raid-prep-supply-held")).toHaveTextContent("2 in the bank, not packed");
    await userEvent.click(screen.getByRole("checkbox", { name: "I have Major Healing Potion" }));
    expect(onToggle).toHaveBeenCalledOnce();
  });

  it("tells the player's own tick from an automatic one", () => {
    renderSupply({ checked: true, manual: true, auto: false }, null);
    expect(screen.getByText("Ticked by you.")).toBeInTheDocument();
  });

  it("shows no count when the bags aren't known", () => {
    renderSupply({ checked: false, manual: false, auto: false }, null);
    expect(screen.queryByTestId("raid-prep-supply-held")).not.toBeInTheDocument();
  });
});

describe("PreBisTick", () => {
  it.each([
    ["equipped", false, "Wearing it", true],
    ["carried", false, "In bags or bank", true],
    ["mail", false, "In the mail", false],
    ["missing", false, "Don't have it", false],
    ["missing", true, "Have it (you ticked)", false],
    ["unknown", false, "I have it", false],
  ] as const)("%s, ticked by player %s → %s", (status, checked, text, locked) => {
    render(<PreBisTick label="Abyss Shard" checked={checked} status={status} onToggle={() => undefined} />);
    const box = screen.getByRole("checkbox", { name: "I have Abyss Shard" }) as HTMLInputElement;
    expect(box).toHaveAccessibleDescription(text);
    expect(box.hasAttribute("aria-disabled")).toBe(locked);
    expect(box.checked).toBe(locked || checked);
  });

  it("a locked tick doesn't toggle when pressed", async () => {
    const onToggle = vi.fn();
    render(<PreBisTick label="Abyss Shard" checked={false} status="equipped" onToggle={onToggle} />);
    await userEvent.click(screen.getByRole("checkbox"));
    expect(onToggle).not.toHaveBeenCalled();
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
  const base = { sameClass: true, worn: [], now: NOW };

  afterEach(() => vi.useRealTimers());

  it("keeps counting: a reading just under a day old turns Old while the page stays open", () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    const justUnder = NOW - 24 * 3_600_000 + 30_000;
    renderNotice(buildOwnedItems({ ...base, character: "Testy Tester", bags: bagsAt(justUnder) }));
    expect(screen.getByTestId("owned-notice")).not.toHaveTextContent("Old:");
    act(() => vi.advanceTimersByTime(120_000));
    expect(screen.getByTestId("owned-notice")).toHaveTextContent("Old:");
  });

  it("asks for a character first, with a link", () => {
    renderNotice(buildOwnedItems({ ...base, character: null, bags: null }));
    expect(screen.getByRole("link", { name: "Find my character" })).toBeInTheDocument();
    expect(screen.queryByTestId("owned-bags-file")).not.toBeInTheDocument();
  });

  it("prompts to add the bags, with a file button, when none were added", () => {
    renderNotice(buildOwnedItems({ ...base, character: "Testy Tester", bags: null }));
    expect(screen.getByTestId("owned-notice")).toHaveTextContent("Add your bags and bank");
    expect(screen.getByTestId("owned-bags-file")).toBeInTheDocument();
  });

  it("says how old the bags are, and warns once they are old", () => {
    renderNotice(buildOwnedItems({ ...base, character: "Testy Tester", bags: bagsAt(TWO_DAYS_AGO) }));
    expect(screen.getByTestId("owned-notice")).toHaveTextContent("Bags and bank last read 2 days ago");
    expect(screen.getByTestId("owned-notice")).toHaveTextContent("Old:");
    expect(screen.getByText("Update from Syndicator.lua")).toBeInTheDocument();
  });

  it("doesn't warn about a fresh reading", () => {
    renderNotice(buildOwnedItems({ ...base, character: "Testy Tester", bags: bagsAt(FRESH) }));
    expect(screen.getByTestId("owned-notice")).not.toHaveTextContent("Old:");
  });

  it("says nothing is ticked on a page for another class", () => {
    renderNotice(buildOwnedItems({ ...base, character: "Testy Tester", sameClass: false, bags: null }));
    expect(screen.getByTestId("owned-notice")).toHaveTextContent("Nothing is ticked for you on this page");
  });

  it("has no unreadable time to show for a corrupt reading, and still offers the file", () => {
    renderNotice(buildOwnedItems({ ...base, character: "Testy Tester", bags: bagsAt(1e20) }));
    expect(screen.getByTestId("owned-notice")).toHaveTextContent("Add your bags and bank");
  });
});
