import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Sources from "../Sources";
import { syncSource } from "@/test/sourceSyncFixtures";
import type { Source } from "@/types/source";

const m = vi.hoisted(() => ({
  list: {} as { data?: Source[]; isLoading: boolean; isError: boolean; isFetching: boolean; refetch: () => void },
}));

vi.mock("@/store/sourcesApi", () => ({ useGetSourcesQuery: () => m.list }));
vi.mock("@/components/sources/AddSourceForm", () => ({ AddSourceForm: () => null }));
vi.mock("@/components/sources/SourceRow", () => ({
  SourceRow: ({ source }: { source: Source }) => <div data-testid="source-row">{source.id}</div>,
}));

describe("Sources", () => {
  beforeEach(() => {
    m.list = { data: undefined, isLoading: false, isError: false, isFetching: false, refetch: vi.fn() };
  });

  it("shows the error panel when the list never loaded", () => {
    m.list.isError = true;
    render(<Sources />);
    expect(screen.getByText("Failed to load sources.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(m.list.refetch).toHaveBeenCalledTimes(1);
  });

  it("keeps the rows when a refresh fails, with an inline Try again", () => {
    m.list.data = [syncSource()];
    m.list.isError = true;
    render(<Sources />);
    expect(screen.getAllByTestId("source-row")).toHaveLength(1);
    expect(screen.queryByText("Failed to load sources.")).toBeNull();
    expect(screen.getByTestId("sources-refresh-failed")).toHaveTextContent("Couldn't refresh the sources.");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(m.list.refetch).toHaveBeenCalledTimes(1);
  });

  it("spins Try again while the list is re-read", () => {
    m.list.data = [syncSource()];
    m.list.isError = true;
    m.list.isFetching = true;
    render(<Sources />);
    expect(screen.getByRole("button", { name: "Trying again…" })).toBeDisabled();
  });
});
