import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, useSearchParams } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import LineupUpload from "../LineupUpload";

const GAMES = [
  { id: "g1", slug: "cs2", name: "CS2", side_a_label: "T", side_b_label: "CT" },
  { id: "g2", slug: "valorant", name: "Valorant", side_a_label: "Attack", side_b_label: "Defense" },
];
const MAPS_BY_SLUG: Record<string, { id: string; slug: string; name: string; minimap_url: null }[]> = {
  cs2: [
    { id: "m1", slug: "mirage", name: "Mirage", minimap_url: null },
    { id: "m2", slug: "dust2", name: "Dust 2", minimap_url: null },
  ],
  valorant: [{ id: "m3", slug: "bind", name: "Bind", minimap_url: null }],
};
const DETAIL_BY_MAP: Record<string, unknown> = {
  "cs2/mirage": {
    zones: [{ id: "z1", slug: "a-site", name: "A Site" }, { id: "z2", slug: "ct", name: "CT" }],
    utility_types: [{ id: "u1", slug: "smoke", name: "smoke" }],
  },
  "cs2/dust2": {
    zones: [{ id: "z3", slug: "long", name: "Long" }],
    utility_types: [{ id: "u1", slug: "smoke", name: "smoke" }],
  },
};
type QueryResult = { data: unknown; isFetching: boolean };

const m = vi.hoisted(() => ({
  games: undefined as unknown,
  mapsResult: null as null | ((slug: string) => QueryResult),
  detailResult: null as null | ((gameSlug: string, mapSlug: string) => QueryResult),
  createLineup: vi.fn(),
  getUploadUrl: vi.fn(),
  upload: vi.fn(),
  navigate: vi.fn(),
}));

vi.mock("@/lib/storage", () => ({ uploadFileToPresignedUrl: m.upload }));
vi.mock("react-router-dom", async (orig) => {
  const actual = await orig<typeof import("react-router-dom")>();
  return { ...actual, useNavigate: () => m.navigate };
});
vi.mock("@/hooks/useLineupGames", () => ({ useLineupGames: () => ({ data: m.games }) }));
vi.mock("@mygamingassistant/api-client/store/gamesApi", () => ({
  useGetMapsQuery: (slug: string, opts?: { skip?: boolean }) =>
    opts?.skip ? { data: undefined, isFetching: false } : m.mapsResult!(slug),
  useGetMapDetailQuery: (a: { gameSlug: string; mapSlug: string }, opts?: { skip?: boolean }) =>
    opts?.skip ? { data: undefined, isFetching: false } : m.detailResult!(a.gameSlug, a.mapSlug),
}));
vi.mock("@mygamingassistant/api-client/store/lineupsApi", () => ({
  useGetUploadUrlMutation: () => [m.getUploadUrl],
  useCreateLineupMutation: () => [m.createLineup, { isLoading: false }],
}));

const loaded = (data: unknown): QueryResult => ({ data, isFetching: false });

function renderPage(url = "/lineups/new") {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <LineupUpload />
    </MemoryRouter>,
  );
}

const game = () => screen.getByRole("combobox", { name: "Game" });
const map = () => screen.getByRole("combobox", { name: "Map" });
const target = () => screen.getByRole("combobox", { name: "Target zone (where it lands)" });
const stand = () => screen.getByRole("combobox", { name: "Stand zone (where you throw from)" });
const utility = () => screen.getByRole("combobox", { name: "Utility type" });
const pick = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } });

function submit() {
  fireEvent.submit(screen.getByRole("button", { name: /Save Lineup/ }).closest("form")!);
}

beforeEach(() => {
  vi.clearAllMocks();
  m.games = GAMES;
  m.mapsResult = (slug) => loaded(MAPS_BY_SLUG[slug]);
  m.detailResult = (g, mp) => loaded(DETAIL_BY_MAP[`${g}/${mp}`]);
  m.upload.mockResolvedValue(undefined);
  m.getUploadUrl.mockReturnValue({
    unwrap: () =>
      Promise.resolve({
        lineup_id: "l1",
        stand_upload_url: "https://put/stand",
        aim_upload_url: "https://put/aim",
        stand_object_key: "stand-key",
        aim_object_key: "aim-key",
      }),
  });
  m.createLineup.mockReturnValue({ unwrap: () => Promise.resolve({}) });
  let n = 0;
  URL.createObjectURL = vi.fn(() => `blob:p${n++}`);
  URL.revokeObjectURL = vi.fn();
});

describe("LineupUpload — URL defaults", () => {
  it("starts empty with dependents disabled", () => {
    renderPage();
    expect(game()).toHaveDisplayValue("Select game…");
    expect(map()).toBeDisabled();
    expect(utility()).toBeDisabled();
  });

  it("preselects game and map from the ?game= and ?map= slugs", () => {
    renderPage("/lineups/new?game=cs2&map=mirage");
    expect(game()).toHaveDisplayValue("CS2");
    expect(map()).toHaveDisplayValue("Mirage");
    expect(utility()).toBeEnabled();
  });

  it("leaves everything empty for an unknown slug", () => {
    renderPage("/lineups/new?game=nope&map=nada");
    expect(game()).toHaveDisplayValue("Select game…");
    expect(map()).toBeDisabled();
  });

  it("resolves the defaults once the lists load after mount", () => {
    m.games = undefined;
    m.mapsResult = () => ({ data: undefined, isFetching: true });
    const { rerender } = renderPage("/lineups/new?game=cs2&map=mirage");
    expect(game()).toBeDisabled();
    expect(game()).toHaveDisplayValue("Select game…");

    m.games = GAMES;
    m.mapsResult = (slug) => loaded(MAPS_BY_SLUG[slug]);
    rerender(
      <MemoryRouter initialEntries={["/lineups/new?game=cs2&map=mirage"]}>
        <LineupUpload />
      </MemoryRouter>,
    );
    expect(game()).toHaveDisplayValue("CS2");
    expect(map()).toHaveDisplayValue("Mirage");
  });

  it("ignores a ?game= change after mount", () => {
    function Harness() {
      const [, setSearchParams] = useSearchParams();
      return (
        <>
          <button type="button" onClick={() => setSearchParams({ game: "valorant" })}>
            change url
          </button>
          <LineupUpload />
        </>
      );
    }
    render(
      <MemoryRouter initialEntries={["/lineups/new?game=cs2"]}>
        <Harness />
      </MemoryRouter>,
    );
    expect(game()).toHaveDisplayValue("CS2");
    fireEvent.click(screen.getByRole("button", { name: "change url" }));
    expect(game()).toHaveDisplayValue("CS2");
  });
});

describe("LineupUpload — cascade", () => {
  it("clears map, zones and utility (and their hidden form values) when the game changes", async () => {
    renderPage("/lineups/new?game=cs2&map=mirage");
    pick(utility(), "u1");
    pick(target(), "z1");
    pick(stand(), "z2");
    expect(utility()).toHaveDisplayValue("smoke");
    expect(target()).toHaveDisplayValue("A Site");

    pick(game(), "g2");
    expect(map()).toHaveDisplayValue("Select map…");
    expect(utility()).toHaveDisplayValue("Select utility…");
    expect(target()).toHaveDisplayValue("Select zone…");

    submit();
    for (const msg of [
      "Map is required",
      "Target zone is required",
      "Stand zone is required",
      "Utility type is required",
    ]) {
      expect(await screen.findByText(msg)).toBeInTheDocument();
    }
    expect(screen.queryByText("Game is required")).toBeNull();
  });

  it("keeps the utility but clears both zones when the map changes", async () => {
    renderPage("/lineups/new?game=cs2&map=mirage");
    pick(utility(), "u1");
    pick(target(), "z1");
    pick(stand(), "z2");

    pick(map(), "m2");
    expect(map()).toHaveDisplayValue("Dust 2");
    expect(utility()).toHaveDisplayValue("smoke");
    expect(target()).toHaveDisplayValue("Select zone…");
    expect(stand()).toHaveDisplayValue("Select zone…");

    submit();
    expect(await screen.findByText("Target zone is required")).toBeInTheDocument();
    expect(screen.getByText("Stand zone is required")).toBeInTheDocument();
    expect(screen.queryByText("Utility type is required")).toBeNull();
  });

  it("blocks the old game's maps while the new game's maps load", () => {
    renderPage("/lineups/new?game=cs2&map=mirage");
    // RTK keeps the previous arg's data while refetching.
    m.mapsResult = () => ({ data: MAPS_BY_SLUG.cs2, isFetching: true });
    pick(game(), "g2");
    expect(map()).toBeDisabled();
  });

  it("blocks the old map's zones while the new map's detail loads", () => {
    renderPage("/lineups/new?game=cs2&map=mirage");
    m.detailResult = () => ({ data: DETAIL_BY_MAP["cs2/mirage"], isFetching: true });
    pick(map(), "m2");
    expect(target()).toBeDisabled();
    expect(stand()).toBeDisabled();
    expect(utility()).toBeDisabled();
  });

  it("clears a required-field message once the user fixes it", async () => {
    renderPage();
    submit();
    expect(await screen.findByText("Game is required")).toBeInTheDocument();
    pick(game(), "g1");
    await waitFor(() => expect(screen.queryByText("Game is required")).toBeNull());
  });
});

describe("LineupUpload — submit", () => {
  it("sends ids to createLineup and navigates to the map with the target zone slug", async () => {
    renderPage("/lineups/new?game=cs2&map=mirage");
    pick(utility(), "u1");
    pick(target(), "z1");
    pick(stand(), "z2");
    fireEvent.change(screen.getByLabelText(/^Title/), { target: { value: "My smoke" } });

    const inputs = document.querySelectorAll<HTMLInputElement>('input[type="file"]');
    for (const [i, name] of [[0, "stand"], [inputs.length - 1, "aim"]] as const) {
      await act(async () => {
        fireEvent.change(inputs[i], {
          target: { files: [new File(["x"], `${name}.png`, { type: "image/png" })] },
        });
      });
    }
    await waitFor(() => expect(screen.getAllByText("Uploaded")).toHaveLength(2));

    submit();
    await waitFor(() => expect(m.createLineup).toHaveBeenCalledTimes(1));
    expect(m.createLineup.mock.calls[0][0]).toEqual({
      payload: expect.objectContaining({
        game_id: "g1",
        map_id: "m1",
        target_zone_id: "z1",
        stand_zone_id: "z2",
        utility_type_id: "u1",
        side: "side_a",
        title: "My smoke",
        stand_screenshot_key: "stand-key",
        aim_screenshot_key: "aim-key",
      }),
      lineup_id: "l1",
    });
    await waitFor(() => expect(m.navigate).toHaveBeenCalledWith("/cs2/mirage?zone=a-site"));
  });
});
