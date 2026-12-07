import { describe, expect, it } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import ItemNameLink from "@/games/wow-forever/components/itemPages/ItemNameLink";
import { reagentsText, recipeRequiresText, recipeUseText } from "@mygamingassistant/api-client/wow/lib/itemPages/recipeItemText";
import { CRAFTING_PROFESSION } from "@mygamingassistant/api-client/wow/types/crafting";
import type { RecipeItem } from "@mygamingassistant/api-client/wow/types/itemPages/recipeItem";

describe("recipe item text", () => {
  const pattern: RecipeItem = {
    itemId: 14488,
    name: "Pattern: Runecloth Boots",
    profession: CRAFTING_PROFESSION.tailoring,
    skill: 235,
    estimated: false,
    bop: true,
    recipeName: "Runecloth Boots",
    creates: { id: 13864, name: "Runecloth Boots" },
    reagents: [
      { id: 14048, name: "Bolt of Runecloth", count: 4 },
      { id: 14341, name: "Rune Thread", count: 1 },
    ],
  };
  const formula: RecipeItem = { ...pattern, itemId: 555, profession: CRAFTING_PROFESSION.enchanting, skill: 10, estimated: true, recipeName: "Enchant Bracer", creates: null, reagents: [] };

  it("words the teach lines like the game; an estimated skill says 'about'; an enchant names its recipe", () => {
    expect(recipeRequiresText(pattern)).toBe("Requires Tailoring (235)");
    expect(recipeUseText(pattern)).toBe("Use: Teaches you how to make Runecloth Boots");
    expect(reagentsText(pattern.reagents)).toBe("Reagents: Bolt of Runecloth (4), Rune Thread");
    expect(recipeRequiresText(formula)).toBe("Requires Enchanting (about 10)");
    expect(recipeUseText(formula)).toBe("Use: Teaches you how to make Enchant Bracer");
  });
});

function hoverLink(itemId: number, name: string): HTMLElement {
  render(
    <MemoryRouter>
      <ItemNameLink itemId={itemId} name={name} />
    </MemoryRouter>,
  );
  fireEvent.pointerEnter(screen.getByRole("link", { name }), { pointerType: "mouse" });
  return screen.getByRole("link", { name });
}

describe("recipe item tooltip (real profession data)", () => {
  it("Pattern: Runecloth Boots (not in the Forever item files) shows what it teaches and the boots' stats", async () => {
    hoverLink(14488, "Pattern: Runecloth Boots");
    const tooltip = await screen.findByTestId("recipe-item-tooltip", {}, { timeout: 5000 });
    expect(within(tooltip).getByText("Pattern: Runecloth Boots")).toBeInTheDocument();
    expect(within(tooltip).getByText("Binds when picked up")).toBeInTheDocument();
    expect(within(tooltip).getByText("Requires Tailoring (235)")).toBeInTheDocument();
    expect(within(tooltip).getByText("Use: Teaches you how to make Runecloth Boots")).toBeInTheDocument();
    const stats = within(tooltip).getByTestId("item-stats");
    expect(stats).toHaveTextContent("Runecloth Boots");
    expect(stats).toHaveTextContent("50 Armor");
    expect(tooltip).toHaveTextContent("Reagents: Bolt of Runecloth (4), Ironweb Spider Silk (2), Rugged Leather (4), Rune Thread");
    expect(screen.queryByText(/No stats for this item/)).not.toBeInTheDocument();
  });

  it("an item that teaches nothing keeps the plain note", async () => {
    hoverLink(999_999_9, "Nothing");
    expect(await screen.findByText(/No stats for this item/, {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.queryByTestId("recipe-item-tooltip")).not.toBeInTheDocument();
  });
});
