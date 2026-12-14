/** The pre-raid page doesn't send the player after a pick that scores no better than what's worn. */
import { render, screen } from "@testing-library/react";
import { Provider } from "react-redux";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import PreBisPlanView from "@/games/wow-forever/components/preBis/PreBisPlanView";
import { store } from "@/lib/store";

const item = { id: 20534, name: "Abyss Shard", quality: "rare", slot: "trinket", stats: {}, classes: null, randomSuffix: false, itemType: null };
const NOBODY = { state: "no-character", character: null, bagsSavedAt: null, items: new Map() } as const;
const plan = {
  slots: [{ label: "Trinkets 1", pick: { ranked: { item, score: 5 }, ways: [] }, fallback: null, skipped: [] }],
  enchants: [],
  oils: [],
  chains: new Map(),
  patterns: new Map(),
  clashes: new Map(),
  instances: new Map(),
  world: { zoneById: new Map() },
};

function renderPlan(covered: ReadonlyMap<number, string>) {
  render(
    <Provider store={store}>
      <MemoryRouter>
        <PreBisPlanView plan={plan as never} faction="A" warlock items={NOBODY} covered={covered} />
      </MemoryRouter>
    </Provider>,
  );
}

describe("a pre-raid pick the worn gear covers", () => {
  it("counts as done and says why", () => {
    renderPlan(new Map([[20534, "Weakness Analyzer"]]));
    expect(screen.getByTestId("pre-bis-covered")).toHaveTextContent("No need to get this: your Weakness Analyzer scores as high or higher on stats.");
    expect(screen.getByTestId("pre-bis-summary")).toHaveTextContent("1 / 1 slots done");
  });

  it("stays on the list when nothing covers it", () => {
    renderPlan(new Map());
    expect(screen.queryByTestId("pre-bis-covered")).not.toBeInTheDocument();
    expect(screen.getByTestId("pre-bis-summary")).toHaveTextContent("0 / 1 slots done");
  });
});
