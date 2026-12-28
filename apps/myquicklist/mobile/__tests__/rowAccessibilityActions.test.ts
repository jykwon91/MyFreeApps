import { rowAccessibilityActions } from "../src/utils/rowAccessibilityActions";

const PLAIN = { isUnsaved: false, confirmLabel: null, canRetry: false, isChecklist: false, isConsume: false, isDone: false };

function labels(row: Parameters<typeof rowAccessibilityActions>[0]): (string | undefined)[] {
  return rowAccessibilityActions(row).map((action) => action.label);
}

describe("rowAccessibilityActions", () => {
  it("always offers Move and Delete on a saved note", () => {
    expect(labels(PLAIN)).toEqual(["Move", "Delete"]);
  });

  it("adds the guess, a retry, the done box and the tag where the row has them", () => {
    expect(labels({ ...PLAIN, confirmLabel: "Move to Groceries", canRetry: true, isChecklist: true, isDone: true })).toEqual([
      "Move",
      "Move to Groceries",
      "Try sorting again",
      "Mark not done",
      "Delete",
    ]);
    expect(labels({ ...PLAIN, isConsume: true })).toEqual(["Move", "Choose what this is", "Delete"]);
  });

  it("offers nothing on a note the server doesn't have yet", () => {
    expect(labels({ ...PLAIN, isUnsaved: true })).toEqual([]);
  });
});
