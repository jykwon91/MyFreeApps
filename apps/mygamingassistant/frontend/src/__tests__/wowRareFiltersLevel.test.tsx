/** "Your level" on the rares filters takes only levels the saved player settings can hold. */
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import RareFiltersBar from "@/games/wow-forever/components/rares/RareFiltersBar";
import { levelCap } from "@mygamingassistant/api-client/wow/data/levelCap";
import { DEFAULT_RARE_FILTERS } from "@mygamingassistant/api-client/wow/lib/rares/rareFilterParams";

function typeLevel(text: string): ReturnType<typeof vi.fn> {
  const onLevelChange = vi.fn();
  render(<RareFiltersBar zones={[]} filters={DEFAULT_RARE_FILTERS} onChange={vi.fn()} onReset={vi.fn()} level={null} onLevelChange={onLevelChange} />);
  fireEvent.change(screen.getByLabelText("Your level"), { target: { value: text } });
  return onLevelChange;
}

describe("RareFiltersBar's Your level", () => {
  it.each([
    ["61", levelCap()],
    ["64", levelCap()],
    ["0", null],
    ["25", 25],
  ])("turns %s into %s", (text, expected) => {
    expect(typeLevel(text)).toHaveBeenCalledWith(expected);
  });

  it("limits the field to the level cap", () => {
    typeLevel("1");
    expect(screen.getByLabelText("Your level").getAttribute("max")).toBe(String(levelCap()));
  });
});
