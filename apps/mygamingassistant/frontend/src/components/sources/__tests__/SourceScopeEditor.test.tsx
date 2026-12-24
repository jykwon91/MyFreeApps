import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SourceScopeEditor } from "../SourceScopeEditor";
import { syncSource } from "@/test/sourceSyncFixtures";

const m = vi.hoisted(() => ({
  update: vi.fn(),
  showError: vi.fn(),
  showSuccess: vi.fn(),
}));

vi.mock("@/store/sourcesApi", () => ({
  useUpdateSourceMutation: () => [m.update, { isLoading: false }],
}));
vi.mock("@/components/sources/MapScopePicker", () => ({
  MapScopePicker: ({ onChange }: { onChange: (v: { game_hint: string | null; map_hint: string | null }) => void }) => (
    <button type="button" onClick={() => onChange({ game_hint: "cs2", map_hint: "mirage" })}>
      Pick Mirage
    </button>
  ),
}));
vi.mock("@platform/ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@platform/ui")>()),
  showError: m.showError,
  showSuccess: m.showSuccess,
  extractErrorMessage: (e: unknown) => `extracted:${String(e)}`,
}));

const SOURCE = syncSource({ game_hint: "valorant", map_hint: "ascent" });

describe("SourceScopeEditor", () => {
  beforeEach(() => vi.clearAllMocks());

  it("saves the new scope and closes", async () => {
    m.update.mockReturnValue({ unwrap: () => Promise.resolve(SOURCE) });
    const onClose = vi.fn();
    render(<SourceScopeEditor source={SOURCE} onClose={onClose} />);
    fireEvent.click(screen.getByRole("button", { name: "Pick Mirage" }));

    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Save scope" })));

    expect(m.update).toHaveBeenCalledWith({ id: "s1", body: { game_hint: "cs2", map_hint: "mirage" } });
    expect(m.showSuccess).toHaveBeenCalledWith("Classification scope updated.");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("closes on cancel without saving", () => {
    const onClose = vi.fn();
    render(<SourceScopeEditor source={SOURCE} onClose={onClose} />);
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(m.update).not.toHaveBeenCalled();
  });

  it("shows the error and stays open when saving fails", async () => {
    m.update.mockReturnValue({ unwrap: () => Promise.reject("unknown map") });
    const onClose = vi.fn();
    render(<SourceScopeEditor source={SOURCE} onClose={onClose} />);

    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Save scope" })));

    expect(m.update).toHaveBeenCalledWith({ id: "s1", body: { game_hint: "valorant", map_hint: "ascent" } });
    expect(m.showError).toHaveBeenCalledWith("extracted:unknown map");
    expect(onClose).not.toHaveBeenCalled();
  });
});
