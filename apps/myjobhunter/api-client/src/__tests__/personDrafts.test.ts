import { describe, expect, it } from "vitest";
import { clearPersonRegistries } from "../utils/clearPersonRegistries";
import { draftCacheKey, draftKind, isFailureUnshown, markFailureShown, noteDraft } from "../utils/personDrafts";
import { isLatestWrite, noteWrite } from "../utils/personWrites";

describe("draftKind", () => {
  it("names the message of a person's latest draft request", () => {
    noteDraft("p-1", "r-1", "connection_note");
    expect(draftKind("p-1", "r-1")).toBe("connection_note");

    noteDraft("p-1", "r-2", "follow_up");
    expect(draftKind("p-1", "r-2")).toBe("follow_up");
  });

  it("knows nothing of an older request, another person's, or none", () => {
    noteDraft("p-2", "r-3", "connection_note");
    noteDraft("p-2", "r-4", "follow_up");

    expect(draftKind("p-2", "r-3")).toBeNull();
    expect(draftKind("p-3", "r-4")).toBeNull();
    expect(draftKind("p-2", undefined)).toBeNull();
  });
});

describe("failure shown once", () => {
  it("offers a latest request's failure until a sheet has shown it", () => {
    noteDraft("p-4", "r-5", "follow_up");
    expect(isFailureUnshown("p-4", "r-5")).toBe(true);

    markFailureShown("p-4", "r-5");
    expect(isFailureUnshown("p-4", "r-5")).toBe(false);
    expect(draftKind("p-4", "r-5")).toBe("follow_up");
  });

  it("starts unshown again for a newer request, and ignores other requests and people", () => {
    noteDraft("p-5", "r-6", "connection_note");
    markFailureShown("p-5", "r-6");
    noteDraft("p-5", "r-7", "connection_note");

    expect(isFailureUnshown("p-5", "r-7")).toBe(true);
    markFailureShown("p-5", "r-6");
    markFailureShown("p-6", "r-7");
    expect(isFailureUnshown("p-5", "r-7")).toBe(true);
    expect(isFailureUnshown("p-5", undefined)).toBe(false);
  });

  it("namespaces the cache key", () => {
    expect(draftCacheKey("p-1")).toBe("person-draft:p-1");
  });
});

describe("clearing", () => {
  it("forgets every request and save", () => {
    noteDraft("p-7", "r-8", "follow_up");
    noteWrite("p-7", "w-1");

    clearPersonRegistries();

    expect(draftKind("p-7", "r-8")).toBeNull();
    expect(isLatestWrite("p-7", "w-1")).toBe(false);
  });
});
