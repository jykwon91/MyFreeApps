/**
 * LineupPackages page — manage named bundles of lineups.
 * Route: /packages
 *
 * Features:
 *  - List packages filtered by game / map / side
 *  - Create package dialog: name + lineup selection (for current game/map/side)
 *  - Pin all button: calls pinAll endpoint, then iterates and pins each lineup
 *  - Edit (rename) inline within each row
 *  - Delete with confirmation
 */
import { useState } from "react";
import { Package, Plus } from "lucide-react";
import { useGetMapsQuery } from "@mygamingassistant/api-client/store/gamesApi";
import { useLineupGames } from "@/hooks/useLineupGames";
import { useGetLineupPackagesQuery } from "@mygamingassistant/api-client/store/lineupPackagesApi";
import { PACKAGE_BOTH_SIDES_LABEL } from "@mygamingassistant/api-client/constants/sideLabels";
import CreatePackageDialog from "@/components/game/CreatePackageDialog";
import PackageRow from "@/components/game/PackageRow";
import LoadErrorRetry from "@/components/game/LoadErrorRetry";
import { packagesLoadError } from "@/lib/packagesLoadError";
import { packageGame } from "@/lib/packageGame";
import { MAPS_LOADING_LABEL } from "@/constants/packagesLoadErrors";

export default function LineupPackages() {
  const [filterGameId, setFilterGameId] = useState<string>("");
  const [filterMapId, setFilterMapId] = useState<string>("");
  const [filterSide, setFilterSide] = useState<string>("");
  const [showCreateDialog, setShowCreateDialog] = useState(false);

  const {
    data: gamesData,
    isError: gamesError,
    isFetching: gamesFetching,
    refetch: refetchGames,
  } = useLineupGames();
  const games = gamesData ?? [];
  // currentData, so a game switch never offers the last game's maps.
  const {
    currentData: mapsData,
    isError: mapsError,
    isFetching: mapsFetching,
    refetch: refetchMaps,
  } = useGetMapsQuery(
    games.find((g) => g.id === filterGameId)?.slug ?? "",
    { skip: !filterGameId },
  );
  const maps = mapsData ?? [];
  const mapsFailed = mapsError && mapsData === undefined;

  // currentData, not data: data keeps the last filter's packages while another filter loads or fails.
  const {
    currentData: packagesData,
    isError: packagesError,
    isFetching: packagesFetching,
    refetch: refetchPackages,
  } = useGetLineupPackagesQuery({
    game_id: filterGameId || undefined,
    map_id: filterMapId || undefined,
    side: filterSide || undefined,
  });
  const packages = packagesData ?? [];

  // A failed refetch keeps the data it had, so only a request with nothing to show has failed.
  // While a retry runs the error clears, so the skeleton shows instead of the empty state.
  const gamesFailed = gamesError && gamesData === undefined;
  const pickedMapsFailed = Boolean(filterGameId) && mapsFailed;
  const packagesFailed = packagesError && packagesData === undefined;
  const loadError = packagesLoadError({ games: gamesFailed, maps: pickedMapsFailed, packages: packagesFailed });
  const showSkeleton = packagesData === undefined && packagesFetching;

  function retryLoad() {
    if (gamesFailed) refetchGames();
    if (pickedMapsFailed) refetchMaps();
    if (packagesFailed) refetchPackages();
  }

  const selectedGame = games.find((g) => g.id === filterGameId);
  const selectedMap = maps.find((m) => m.id === filterMapId);

  const sideOptions: Array<{ value: string; label: string }> = [
    { value: "", label: "Any side" },
    { value: "side_a", label: selectedGame?.side_a_label ?? "Side A" },
    { value: "side_b", label: selectedGame?.side_b_label ?? "Side B" },
    { value: "any", label: PACKAGE_BOTH_SIDES_LABEL },
  ];

  return (
    <div className="p-4 sm:p-8 space-y-6 max-w-3xl">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-semibold">Lineup Packages</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Named bundles of lineups — e.g. "Full B exec", "Pistol round CT".
            Use "Pin all" to queue a package for round mode.
          </p>
        </div>
        <button
          onClick={() => setShowCreateDialog(true)}
          disabled={!filterGameId || !filterMapId}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-primary text-primary-foreground text-sm font-medium disabled:opacity-50"
          title={!filterGameId || !filterMapId ? "Select a game and map first" : undefined}
        >
          <Plus className="w-4 h-4" />
          New package
        </button>
      </div>

      {/* Filters */}
      <section aria-label="Filters" className="flex flex-wrap gap-3">
        <div className="flex flex-col gap-1">
          <label htmlFor="filter-game" className="text-xs font-medium text-muted-foreground">
            Game
          </label>
          <select
            id="filter-game"
            value={filterGameId}
            onChange={(e) => {
              setFilterGameId(e.target.value);
              setFilterMapId("");
            }}
            className="h-9 rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="">All games</option>
            {games.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </div>

        {filterGameId && (
          <div className="flex flex-col gap-1">
            <label htmlFor="filter-map" className="text-xs font-medium text-muted-foreground">
              Map
            </label>
            <select
              id="filter-map"
              value={filterMapId}
              onChange={(e) => setFilterMapId(e.target.value)}
              disabled={mapsData === undefined}
              className="h-9 rounded-md border border-input bg-background px-3 text-sm disabled:opacity-50"
            >
              <option value="">{mapsData === undefined && !mapsFailed ? MAPS_LOADING_LABEL : "All maps"}</option>
              {maps.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {filterGameId && (
          <div className="flex flex-col gap-1">
            <label htmlFor="filter-side" className="text-xs font-medium text-muted-foreground">
              Side
            </label>
            <select
              id="filter-side"
              value={filterSide}
              onChange={(e) => setFilterSide(e.target.value)}
              className="h-9 rounded-md border border-input bg-background px-3 text-sm"
            >
              {sideOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        )}
      </section>

      {/* Package list */}
      <section aria-label="Packages">
        {showSkeleton && (
          <div className="space-y-3">
            {[1, 2].map((i) => (
              <div key={i} className="h-20 rounded-lg bg-muted animate-pulse" aria-hidden />
            ))}
          </div>
        )}

        {loadError && (
          <LoadErrorRetry
            message={loadError}
            onRetry={retryLoad}
            retrying={gamesFetching || mapsFetching || packagesFetching}
          />
        )}

        {packagesData?.length === 0 && !loadError && (
          <div className="text-center py-8 text-muted-foreground text-sm space-y-2">
            <Package className="w-8 h-8 mx-auto opacity-30" />
            <p>
              {filterGameId
                ? "No packages match the current filter."
                : "No packages yet. Select a game and map, then create your first package."}
            </p>
          </div>
        )}

        {packages.length > 0 && (
          <div className="space-y-3">
            {packages.map((pkg) => (
              <PackageRow
                key={pkg.id}
                pkg={pkg}
                game={packageGame(pkg.game_id, gamesData, gamesFailed)}
              />
            ))}
          </div>
        )}
      </section>

      {/* Create dialog */}
      {showCreateDialog && filterGameId && filterMapId && selectedGame && selectedMap && (
        <CreatePackageDialog
          gameId={filterGameId}
          mapId={filterMapId}
          gameSlug={selectedGame.slug}
          mapSlug={selectedMap.slug}
          side={filterSide || "any"}
          onClose={() => setShowCreateDialog(false)}
        />
      )}
    </div>
  );
}
