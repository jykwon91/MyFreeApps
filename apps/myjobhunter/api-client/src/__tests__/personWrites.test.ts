import { describe, expect, it } from "vitest";
import { clearPersonWrites, isLatestWrite, noteWrite, revertWrite, subscribeWrites } from "../utils/personWrites";

describe("personWrites", () => {
  it("counts a write as latest only until a newer one starts for the same person", () => {
    noteWrite("person-a", "first");
    expect(isLatestWrite("person-a", "first")).toBe(true);

    noteWrite("person-a", "second");
    expect(isLatestWrite("person-a", "first")).toBe(false);
    expect(isLatestWrite("person-a", "second")).toBe(true);
  });

  it("keeps each person's writes apart, and knows nothing about a person never written", () => {
    noteWrite("person-b", "only");
    noteWrite("person-c", "other");

    expect(isLatestWrite("person-b", "only")).toBe(true);
    expect(isLatestWrite("person-never", "only")).toBe(false);
  });

  it("tells a subscriber each time the latest write changes, until it stops listening", () => {
    const heard: number[] = [];
    const stop = subscribeWrites(() => heard.push(heard.length));

    noteWrite("person-d", "one");
    revertWrite("person-d", "one", "before");
    clearPersonWrites();
    stop();
    noteWrite("person-d", "two");

    expect(heard).toHaveLength(3);
  });

  it("gives a failed save's place back to the one before it, but not when something newer has started", () => {
    noteWrite("person-e", "change");
    noteWrite("person-e", "undo");
    revertWrite("person-e", "undo", "change");
    expect(isLatestWrite("person-e", "change")).toBe(true);

    noteWrite("person-e", "undo-again");
    noteWrite("person-e", "newer");
    revertWrite("person-e", "undo-again", "change");
    expect(isLatestWrite("person-e", "newer")).toBe(true);
    expect(isLatestWrite("person-e", "change")).toBe(false);
  });
});
