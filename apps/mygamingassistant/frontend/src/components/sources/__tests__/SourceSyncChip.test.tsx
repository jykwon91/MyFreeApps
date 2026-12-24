import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SourceSyncChip } from "../SourceSyncChip";
import type { SourceSyncJob } from "@/types/sourceSyncJob";

const NOW = new Date("2026-12-24T12:00:00Z");

function job(overrides: Partial<SourceSyncJob>): SourceSyncJob {
  return {
    id: "j1",
    source_id: "s1",
    status: "queued",
    stats: { video_count: 0, chapter_count: 0, error_count: 0 },
    error: null,
    created_at: "2026-12-24T11:58:00Z",
    started_at: null,
    finished_at: null,
    ...overrides,
  };
}

describe("SourceSyncChip", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });
  afterEach(() => vi.useRealTimers());

  it.each([
    [job({ status: "queued" }), "Queued", "2 minutes ago"],
    [job({ status: "running", started_at: "2026-12-24T11:55:00Z" }), "Syncing", "5 minutes ago"],
    [
      job({ status: "succeeded", started_at: "2026-12-24T11:00:00Z", finished_at: "2026-12-24T11:00:00Z" }),
      "Succeeded",
      "1 hour ago",
    ],
    [
      job({ status: "failed", error: "x", finished_at: "2026-12-24T11:59:30Z" }),
      "Failed",
      "just now",
    ],
  ])("shows %#: the status label and how long ago", (j, label, ago) => {
    render(<SourceSyncChip job={j} />);
    const chip = screen.getByTestId("source-sync-chip");
    expect(chip).toHaveAttribute("data-status", j.status);
    expect(chip).toHaveTextContent(label);
    expect(chip).toHaveTextContent(ago);
  });

  it("falls back to when the job was queued if it never started", () => {
    render(<SourceSyncChip job={job({ status: "failed", error: "x", finished_at: null })} />);
    expect(screen.getByTestId("source-sync-chip")).toHaveTextContent("2 minutes ago");
  });
});
