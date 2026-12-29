import { rowAccessibilityActions } from "../src/utils/rowAccessibilityActions";

const PLAIN = { isUnsaved: false, isQueued: false, confirmLabel: null, canRetry: false, isChecklist: false, isConsume: false, isDone: false };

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

  it("offers nothing on a note on its way to the server", () => {
    expect(labels({ ...PLAIN, isUnsaved: true })).toEqual([]);
  });

  it("offers only Delete on a note still on the phone: it can't be moved or tagged until it syncs", () => {
    expect(labels({ ...PLAIN, isUnsaved: true, isQueued: true, isChecklist: true, isConsume: true })).toEqual(["Delete"]);
  });
});
