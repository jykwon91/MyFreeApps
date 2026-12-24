import { describe, expect, it } from "vitest";
import { draftCacheKey, draftKind, markDraftSeen, noteDraft, unseenDraftKind } from "../utils/personDrafts";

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

describe("unseenDraftKind", () => {
  it("offers an answer until a sheet has it", () => {
    noteDraft("p-4", "r-5", "follow_up");
    expect(unseenDraftKind("p-4", "r-5")).toBe("follow_up");

    markDraftSeen("p-4", "r-5");
    expect(unseenDraftKind("p-4", "r-5")).toBeNull();
    expect(draftKind("p-4", "r-5")).toBe("follow_up");
  });

  it("starts unseen again for a newer request, and ignores other requests and people", () => {
    noteDraft("p-5", "r-6", "connection_note");
    markDraftSeen("p-5", "r-6");
    noteDraft("p-5", "r-7", "connection_note");

    expect(unseenDraftKind("p-5", "r-7")).toBe("connection_note");
    markDraftSeen("p-5", "r-6");
    markDraftSeen("p-6", "r-7");
    expect(unseenDraftKind("p-5", "r-7")).toBe("connection_note");
    expect(unseenDraftKind("p-5", undefined)).toBeNull();
  });

  it("namespaces the cache key", () => {
    expect(draftCacheKey("p-1")).toBe("person-draft:p-1");
  });
});
