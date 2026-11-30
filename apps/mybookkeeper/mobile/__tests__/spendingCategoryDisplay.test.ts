import { canArchive, renamedTo, splitCategories } from "../src/features/spendingCategories/spendingCategoryDisplay";
import { aCategory } from "../test-support/spendingCategoriesServer";

describe("splitCategories", () => {
  it("puts live categories first and archived ones after, keeping the server's order within each", () => {
    const items = [
      aCategory({ id: "a", archived_at: "2026-02-01T00:00:00Z" }),
      aCategory({ id: "b" }),
      aCategory({ id: "c", archived_at: "2026-02-02T00:00:00Z" }),
      aCategory({ id: "d" }),
    ];
    const { live, archived } = splitCategories(items);
    expect(live.map((category) => category.id)).toEqual(["b", "d"]);
    expect(archived.map((category) => category.id)).toEqual(["a", "c"]);
  });

  it("returns two empty lists for no categories", () => {
    expect(splitCategories([])).toEqual({ live: [], archived: [] });
  });
});

describe("canArchive", () => {
  it("allows archiving a category the person made, never a built-in one", () => {
    expect(canArchive(aCategory({ is_default: false }))).toBe(true);
    expect(canArchive(aCategory({ is_default: true }))).toBe(false);
  });
});

describe("renamedTo", () => {
  const category = aCategory({ name: "Groceries" });

  it("returns the trimmed new name", () => {
    expect(renamedTo(category, "  Food  ")).toBe("Food");
  });

  it("returns null for a blank name or one that hasn't changed", () => {
    expect(renamedTo(category, "   ")).toBeNull();
    expect(renamedTo(category, " Groceries ")).toBeNull();
  });
});
