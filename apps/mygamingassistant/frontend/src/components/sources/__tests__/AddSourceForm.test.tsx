import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AddSourceForm } from "../AddSourceForm";

const m = vi.hoisted(() => ({
  create: vi.fn(),
  isLoading: false,
  showError: vi.fn(),
  showSuccess: vi.fn(),
}));

vi.mock("@/store/sourcesApi", () => ({
  useCreateSourceMutation: () => [m.create, { isLoading: m.isLoading }],
}));
vi.mock("@/components/sources/MapScopePicker", () => ({
  MapScopePicker: ({ onChange }: { onChange: (v: { game_hint: string | null; map_hint: string | null }) => void }) => (
    <button type="button" onClick={() => onChange({ game_hint: "valorant", map_hint: "ascent" })}>
      Pick Ascent
    </button>
  ),
}));
vi.mock("@platform/ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@platform/ui")>()),
  showError: m.showError,
  showSuccess: m.showSuccess,
  extractErrorMessage: (e: unknown) => `extracted:${String(e)}`,
}));

const URL = "https://www.youtube.com/playlist?list=PL9";
const urlInput = () => screen.getByLabelText("URL") as HTMLInputElement;
const submit = () => screen.getByRole("button", { name: /Add source|Adding…/ });

describe("AddSourceForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    m.isLoading = false;
  });

  it("can't be sent without a URL", () => {
    render(<AddSourceForm onAdded={vi.fn()} />);
    expect(submit()).toBeDisabled();
  });

  it("adds the source with its scope, then resets the form", async () => {
    m.create.mockReturnValue({ unwrap: () => Promise.resolve({ id: "s9" }) });
    const onAdded = vi.fn();
    render(<AddSourceForm onAdded={onAdded} />);
    fireEvent.change(urlInput(), { target: { value: `  ${URL}  ` } });
    fireEvent.click(screen.getByRole("button", { name: "Pick Ascent" }));

    await act(async () => fireEvent.click(submit()));

    expect(m.create).toHaveBeenCalledWith({
      kind: "youtube_playlist",
      url: URL,
      game_hint: "valorant",
      map_hint: "ascent",
    });
    expect(m.showSuccess).toHaveBeenCalledWith("Source added — it will sync shortly.");
    expect(onAdded).toHaveBeenCalledTimes(1);
    expect(urlInput().value).toBe("");

    // The scope was reset too: the next add sends none.
    fireEvent.change(urlInput(), { target: { value: URL } });
    await act(async () => fireEvent.click(submit()));
    expect(m.create).toHaveBeenLastCalledWith({ kind: "youtube_playlist", url: URL, game_hint: null, map_hint: null });
  });

  it("shows the error and keeps what was typed", async () => {
    m.create.mockReturnValue({ unwrap: () => Promise.reject("bad url") });
    const onAdded = vi.fn();
    render(<AddSourceForm onAdded={onAdded} />);
    fireEvent.change(urlInput(), { target: { value: URL } });

    await act(async () => fireEvent.click(submit()));

    expect(m.showError).toHaveBeenCalledWith("extracted:bad url");
    expect(onAdded).not.toHaveBeenCalled();
    expect(urlInput().value).toBe(URL);
  });

  it("shows a spinner and stays disabled while adding", () => {
    m.isLoading = true;
    render(<AddSourceForm onAdded={vi.fn()} />);
    fireEvent.change(urlInput(), { target: { value: URL } });
    expect(submit()).toBeDisabled();
    expect(submit()).toHaveTextContent("Adding…");
  });
});
