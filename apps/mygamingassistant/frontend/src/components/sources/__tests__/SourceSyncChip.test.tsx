import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SourceSyncChip } from "../SourceSyncChip";
import { syncJob } from "@/test/sourceSyncFixtures";
import type { SourceSyncJob } from "@/types/sourceSyncJob";

const NOW = new Date("2026-12-24T12:00:00Z");

function job(overrides: Partial<SourceSyncJob>): SourceSyncJob {
  return syncJob({ created_at: "2026-12-24T11:58:00Z", last_activity_at: "2026-12-24T11:59:30Z", ...overrides });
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
      job({ status: "failed", error_code: "stale", error: "x", finished_at: "2026-12-24T11:59:30Z" }),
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
    render(<SourceSyncChip job={job({ status: "failed", error_code: "stale", error: "x", finished_at: null })} />);
    expect(screen.getByTestId("source-sync-chip")).toHaveTextContent("2 minutes ago");
  });

  it("says how long an active job has gone quiet, past 2 minutes", () => {
    render(<SourceSyncChip job={job({ status: "running", started_at: "2026-12-24T11:50:00Z", last_activity_at: "2026-12-24T11:55:00Z" })} />);
    expect(screen.getByTestId("source-sync-idle")).toHaveTextContent("no activity for 5 min");
  });

  it("says nothing about activity for a recent heartbeat or a finished job", () => {
    const { rerender } = render(<SourceSyncChip job={job({ status: "running", started_at: "2026-12-24T11:50:00Z" })} />);
    expect(screen.queryByTestId("source-sync-idle")).toBeNull();
    rerender(
      <SourceSyncChip
        job={job({ status: "succeeded", started_at: "2026-12-24T10:00:00Z", finished_at: "2026-12-24T10:05:00Z", last_activity_at: "2026-12-24T10:05:00Z" })}
      />,
    );
    expect(screen.queryByTestId("source-sync-idle")).toBeNull();
  });
});
