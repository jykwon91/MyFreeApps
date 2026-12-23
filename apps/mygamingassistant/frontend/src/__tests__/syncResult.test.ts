import { describe, expect, it } from "vitest";
import { syncOutcome } from "@/lib/syncResult";

describe("syncOutcome", () => {
  it("reports a clean sync as a success with its counts", () => {
    expect(syncOutcome({ video_count: 2, chapter_count: 5, error_count: 0 })).toEqual({
      ok: true,
      msg: "Sync complete — 2 videos, 5 lineups.",
    });
  });

  it("shows the recorded reason as an error when the sync failed", () => {
    const out = syncOutcome({
      error_count: 1,
      errors: ["reference_scope_error:map_hint: map_hint 'x' matches no map"],
    });
    expect(out.ok).toBe(false);
    expect(out.msg).toBe("Sync failed — reference_scope_error:map_hint: map_hint 'x' matches no map");
  });

  it("keeps the old success wording when chapter errors carry no reason", () => {
    expect(syncOutcome({ video_count: 1, chapter_count: 1, error_count: 2 }).msg).toBe(
      "Sync complete — 1 videos, 1 lineups, 2 errors.",
    );
  });
});
