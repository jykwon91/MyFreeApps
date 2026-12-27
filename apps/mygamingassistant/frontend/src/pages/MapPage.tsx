/**
 * MapPage — CS2 lineup glance board.
 * Route: /:gameSlug/:mapSlug
 *
 * Second-monitor design: every lineup for the open map is a full-size tile,
 * all visible at once, grouped by target zone, vertical scroll. No click to
 * expand anything — the detail IS the default state.
 *
 * URL is the single source of truth for all filter state:
 *   ?side=side_a&util=smoke,molly&loadout=smoke,flash&round=1&compact=1
 *
 * Layout:
 *   ┌─────────────────────────────────────────────────────┐
 *   │ Slim sticky top bar (~40px)                         │
 *   │ ← Game · MapName | T/CT/Both | util chips | loadout │
 *   │                                    chips | ⚙        │
 *   ├──────────────┬──────────────────────────────────────┤
 *   │ Sidebar      │ Main scroll area                     │
 *   │ (~200px)     │                                      │
 *   │ Minimap +    │ ━━ A SITE (n) ━━                     │
 *   │ zone SVG     │ [tile] [tile]                        │
 *   │              │ ━━ B SITE (n) ━━                     │
 *   │              │ ...                                  │
 *   └──────────────┴──────────────────────────────────────┘
 *
 * Modes:
 *  - Glance board (default): full-size tiles, all lineups visible
 *  - Round mode (?round=1): only pinned lineups, no map, no chrome
 *  - Compact mode (?compact=1): borderless — app shell hides itself
 */
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, X } from "lucide-react";
import { isReadOnly } from "@/lib/readOnly";
import { useGetGamesQuery, useGetMapDetailQuery } from "@mygamingassistant/api-client/store/gamesApi";
import { useGetLineupsQuery, useGetZoneDensityQuery } from "@mygamingassistant/api-client/store/lineupsApi";
import { countUnplaceableLineups } from "@/components/lineup/MapLineupPins";
import KeyboardShortcutsHelp from "@/components/lineup/KeyboardShortcutsHelp";
import MapBoardBody from "@/components/lineup/MapBoardBody";
import LoadErrorRetry from "@/components/game/LoadErrorRetry";
import MapSpatialSidebar from "@/components/lineup/MapSpatialSidebar";
import MapPageTopBar from "@/components/map/MapPageTopBar";
import MapPageSkeleton from "@/components/map/MapPageSkeleton";
import DesignKnobsPanel from "@/components/lineup/DesignKnobsPanel";
import { useDesignKnobs } from "@/hooks/useDesignKnobs";
import { useMapBoardParams } from "@/hooks/useMapBoardParams";
import MinimapUploadDialog from "@/components/game/MinimapUploadDialog";
import RoundMode from "@/pages/RoundMode";
import StorageUnavailableBanner from "@/components/map/StorageUnavailableBanner";
import { usePins } from "@/hooks/usePins";
import { useLoadout, computeEffectiveUtilFilter, isLoadoutExcludingAll } from "@/hooks/useLoadout";
import { NO_LINEUPS } from "@/constants/noLineups";
import LoadoutNoneMatch from "@/components/lineup/LoadoutNoneMatch";
import { pinnedLineupsInOrder } from "@mygamingassistant/api-client/utils/pinnedLineupsInOrder";
import { useAgentFilter } from "@/hooks/useAgentFilter";
import { useMapKeyboardShortcuts } from "@/hooks/useMapKeyboardShortcuts";
import { useIsSuperuser } from "@/hooks/useIsSuperuser";
import { filterByZone, utilityOptions } from "@mygamingassistant/api-client/utils/lineupFilters";
import type { ZoneDensity } from "@mygamingassistant/api-client/types/game";

export default function MapPage() {
  const { gameSlug, mapSlug } = useParams<{ gameSlug: string; mapSlug: string }>();
  const navigate = useNavigate();

  // Every filter/mode on this board is URL-backed — see useMapBoardParams for
  // the per-param parsing rules.
  const {
    searchParams,
    updateParam,
    toggleParam,
    toggleUtil,
    side,
    util,
    isRoundMode,
    zoneFilter,
    viewMode,
    pinMode,
    editingLineupId,
  } = useMapBoardParams();

  const [showShortcutsHelp,   setShowShortcutsHelp]   = useState(false);
  const [storageUnavailableToast, setStorageUnavailableToast] = useState(false);
  const [showMinimapUpload,   setShowMinimapUpload]    = useState(false);
  // Lineup hovered in the list → highlight its pin(s) on the minimap.
  const [hoveredLineupId,     setHoveredLineupId]      = useState<string | null>(null);
  // Card cycling — used by round mode + keyboard shortcuts
  const [activeCardIndex,     setActiveCardIndex]      = useState(0);

  const { data: games } = useGetGamesQuery();
  const {
    data: mapDetail,
    isLoading: mapLoading,
    isError: mapError,
    isFetching: mapFetching,
    refetch: refetchMapDetail,
  } = useGetMapDetailQuery(
    { gameSlug: gameSlug ?? "", mapSlug: mapSlug ?? "" },
    { skip: !gameSlug || !mapSlug },
  );

  // Superuser write tools (zone / minimap / pin editing) call APIs that read-only
  // sessions (serve-only build, Discord Activity) don't mount: their routes redirect home.
  const { isSuperuser: operatorSignedIn } = useIsSuperuser();
  const readOnly = isReadOnly();
  const isSuperuser = operatorSignedIn && !readOnly;
  const game = games?.find((g) => g.slug === gameSlug);
  // Valorant gains an agent dimension above the utility chips; CS2 does not.
  const isValorant = game?.slug === "valorant";

  // Direct-manipulation knobs for the storyboard tile (URL-backed).
  const { knobs } = useDesignKnobs();

  // ---------------------------------------------------------------------------
  // Filter state derived from URL
  // ---------------------------------------------------------------------------
  const selectedUtils = util ? util.split(",").filter(Boolean) : [];

  // Loadout filter — persistent inline chips in the top bar.
  // Default loadout = empty = "no loadout filter applied" (show all).
  // State lives in useLoadout (localStorage-backed). Filter chips always
  // visible; compose with the utility chips.
  const { loadout, toggleLoadout, clearLoadout } = useLoadout(gameSlug ?? "", side);

  const effectiveUtils = computeEffectiveUtilFilter(loadout, selectedUtils);
  // The chips and the loadout share nothing: the board is empty, not unfiltered.
  const loadoutExcludesAll = isLoadoutExcludingAll(loadout, selectedUtils);

  // ---------------------------------------------------------------------------
  // Data fetching
  // ---------------------------------------------------------------------------
  const { data: density = {} as ZoneDensity } = useGetZoneDensityQuery(
    {
      game_slug: gameSlug ?? "",
      map_slug:  mapSlug  ?? "",
      side:      side !== "any" ? side : undefined,
      util:      effectiveUtils.length > 0 ? effectiveUtils.join(",") : undefined,
    },
    { skip: !gameSlug || !mapSlug || loadoutExcludesAll },
  );

  // Glance board always fetches all map lineups (no zone filter).
  const {
    data: allMapLineups = NO_LINEUPS,
    isFetching: allMapFetching,
  } = useGetLineupsQuery(
    {
      game_slug:            gameSlug ?? "",
      map_slug:             mapSlug  ?? "",
      side:                 side !== "any" ? side : undefined,
      utility_type_slugs:   effectiveUtils.length > 0 ? effectiveUtils.join(",") : undefined,
    },
    { skip: !gameSlug || !mapSlug || loadoutExcludesAll },
  );

  // ---------------------------------------------------------------------------
  // Agent dimension (Valorant only). The dropdown options + the filter derive
  // from the already-loaded lineups, so the agent filter is applied client-side
  // below (passing agent_slugs to the query would collapse the dropdown to the
  // selected agent). CS2 → every output is the inert "no agent layer".
  // ---------------------------------------------------------------------------
  const {
    selectedAgent,
    agentGroups,
    onAgentChange,
    filterByAgent,
  } = useAgentFilter({
    isValorant,
    agents:       mapDetail?.agents ?? [],
    lineups:      allMapLineups,
  });

  // Utility-chip options — see utilityOptions (Valorant agent-scoped chips /
  // CS2 present-utilities-only, both display-ordered).
  const utilOptions = useMemo(
    () => (mapDetail ? utilityOptions(mapDetail, isValorant, selectedAgent) : []),
    [mapDetail, isValorant, selectedAgent],
  );

  // ---------------------------------------------------------------------------
  // Pin system (used by round mode)
  // ---------------------------------------------------------------------------
  const pins          = usePins(gameSlug ?? "", mapSlug ?? "", side);
  const pinnedLineups = pinnedLineupsInOrder(allMapLineups, pins.pinnedIds);

  // Unplaceable count — for operator ⚙ menu notice
  const unplaceableCount =
    allMapLineups.length > 0
      ? countUnplaceableLineups(allMapLineups, pinMode ?? "both")
      : 0;

  // Reset active card index when round mode is entered or pin count changes.
  useEffect(() => {
    const channel = new MessageChannel();
    channel.port1.onmessage = () => setActiveCardIndex(0);
    channel.port2.postMessage(null);
    return () => channel.port1.close();
  }, [isRoundMode, pins.pinnedIds.length]);

  // Listen for storage-unavailable event from usePins
  useEffect(() => {
    function onStorageUnavailable() {
      setStorageUnavailableToast(true);
    }
    window.addEventListener("mga:storage-unavailable", onStorageUnavailable);
    return () => window.removeEventListener("mga:storage-unavailable", onStorageUnavailable);
  }, []);

  function handleSideChange(newSide: string) {
    updateParam("side", newSide === "any" ? null : newSide);
  }

  // Zone-filter toggle — clicking the active zone clears the filter so the
  // minimap polygon acts as a two-state toggle (apply / clear). Switching
  // to a different zone replaces the filter. Side / util / view filters are
  // preserved across zone changes.
  function handleZoneClick(slug: string) {
    toggleParam("zone", slug);
  }

  function handleViewToggle(next: "list" | "grid") {
    // Persist "grid" explicitly; "list" is the default so we strip the
    // param to keep URLs short.
    updateParam("view", next === "grid" ? "grid" : null);
  }

  // Pre-filter the fetched lineups by zone slug on the client. The /api
  // /lineups endpoint takes a target_zone_id, not a slug, so client-side
  // filtering is cheaper than another round-trip + a slug→ID resolver per
  // click. Lineups whose target_zone is null never match a zone filter.
  const visibleLineups = useMemo(() => {
    return filterByZone(filterByAgent(allMapLineups), zoneFilter || null);
  }, [allMapLineups, filterByAgent, zoneFilter]);

  const activeZone = zoneFilter
    ? mapDetail?.zones?.find((z) => z.slug === zoneFilter) ?? null
    : null;

  // ---------------------------------------------------------------------------
  // Keyboard shortcuts (kept for power users — ? for help)
  // ---------------------------------------------------------------------------
  const cardCount = isRoundMode ? pinnedLineups.length : allMapLineups.length;

  useMapKeyboardShortcuts({
    utilOptions,
    side,
    zone: "",
    cardCount,
    activeCardIndex,
    onSideChange:             handleSideChange,
    onUtilToggle:             toggleUtil,
    onCloseZonePanel:         () => {},
    onActiveCardIndexChange:  setActiveCardIndex,
    onToggleShortcutsHelp:    () => setShowShortcutsHelp((v) => !v),
  });

  // ---------------------------------------------------------------------------
  // Round mode exit href
  // ---------------------------------------------------------------------------
  const exitRoundHref = (() => {
    const p = new URLSearchParams(searchParams);
    p.delete("round");
    const qs = p.toString();
    return `/${gameSlug}/${mapSlug}${qs ? `?${qs}` : ""}`;
  })();

  const planModeHref = exitRoundHref;

  // Pins exist but the chips/loadout hide them all: say so instead of "No pins yet".
  const hiddenPins =
    pins.pinnedIds.length > 0 && (effectiveUtils.length > 0 || loadoutExcludesAll)
      ? {
          pinCount: pins.pinnedIds.length,
          loadout,
          onClearLoadout: () => clearLoadout(),
          onClearFilters: () => {
            updateParam("util", null);
            clearLoadout();
          },
        }
      : null;

  // ---------------------------------------------------------------------------
  // Loading / error states
  // ---------------------------------------------------------------------------
  if (mapLoading) {
    return <MapPageSkeleton />;
  }

  if (mapError || !mapDetail) {
    return (
      <div className="p-4 sm:p-8">
        <button
          type="button"
          onClick={() => navigate(`/${gameSlug}`)}
          className="p-2 rounded-md hover:bg-muted/40 transition-colors min-h-[44px]"
          aria-label="Back to maps"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="mt-4">
          <LoadErrorRetry message="Couldn't load this map." retrying={mapFetching} onRetry={refetchMapDetail} />
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // Round mode
  // ---------------------------------------------------------------------------
  if (isRoundMode) {
    return (
      <>
        {showShortcutsHelp && (
          <KeyboardShortcutsHelp onClose={() => setShowShortcutsHelp(false)} />
        )}
        <RoundMode
          game={game}
          mapDetail={mapDetail}
          side={side}
          pinnedLineups={pinnedLineups}
          isFetching={allMapFetching}
          activeCardIndex={activeCardIndex}
          exitHref={exitRoundHref}
          pins={pins}
          planModeHref={planModeHref}
          hiddenPins={hiddenPins}
        />
      </>
    );
  }

  // ---------------------------------------------------------------------------
  // Side chip helpers
  // ---------------------------------------------------------------------------
  const sideA  = game?.side_a_label ?? "T";
  const sideB  = game?.side_b_label ?? "CT";

  const sideChips = [
    { value: "side_a", label: sideA },
    { value: "side_b", label: sideB },
    { value: "any",    label: "Both" },
  ];

  // ---------------------------------------------------------------------------
  // Glance board
  // ---------------------------------------------------------------------------
  return (
    <>
      {showShortcutsHelp && (
        <KeyboardShortcutsHelp onClose={() => setShowShortcutsHelp(false)} />
      )}

      {storageUnavailableToast && (
        <StorageUnavailableBanner onClose={() => setStorageUnavailableToast(false)} />
      )}

      {showMinimapUpload && (
        <MinimapUploadDialog
          mapId={mapDetail.id}
          mapName={mapDetail.name}
          onClose={() => setShowMinimapUpload(false)}
          onUploaded={() => {
            refetchMapDetail();
          }}
        />
      )}

      {/* ── Board container — scrolls inside AppShell's <main>; NOT min-h-screen (no blank 100vh under short lists) and no nested scroller ── */}
      <div className="flex flex-col">

        <MapPageTopBar
          gameSlug={gameSlug!}
          mapSlug={mapSlug!}
          gameName={game?.name ?? gameSlug ?? ""}
          mapName={mapDetail.name}
          side={side}
          sideChips={sideChips}
          onSideChange={handleSideChange}
          agentGroups={agentGroups}
          selectedAgent={selectedAgent}
          onAgentChange={onAgentChange}
          utilOptions={utilOptions}
          selectedUtils={selectedUtils}
          onUtilChipToggle={toggleUtil}
          loadout={loadout}
          onLoadoutToggle={toggleLoadout}
          viewMode={viewMode}
          onViewToggle={handleViewToggle}
          isSuperuser={isSuperuser}
          unplaceableCount={unplaceableCount}
          onReplaceMinimapClick={() => setShowMinimapUpload(true)}
          onBackClick={() => navigate(`/${gameSlug}`)}
          onShortcutsClick={() => setShowShortcutsHelp(true)}
        />

        {/* ── Body: sidebar + main ─────────────────────────────────────── */}
        <div className="flex">

          {/* Minimap sidebar — polygon clicks now set the zone filter via
              handleZoneClick. The active zone (if any) is highlighted. */}
          <aside
            className="hidden lg:block w-[440px] shrink-0 p-3 border-r sticky top-10 self-start max-h-[calc(100vh-40px)] overflow-y-auto"
            aria-label="Map zone navigation"
          >
            <MapSpatialSidebar
              minimapUrl={mapDetail.minimap_url}
              zones={mapDetail.zones}
              density={density}
              onZoneClick={handleZoneClick}
              activeZoneSlug={zoneFilter}
              lineups={allMapLineups}
              pinMode={pinMode}
              onPinModeChange={(m) => updateParam("pins", m ?? "off")}
              isSuperuser={isSuperuser}
              highlightedLineupId={hoveredLineupId}
            />
          </aside>

          {/* Main board column — scrolls as part of AppShell's <main> */}
          <div className="flex-1 min-w-0 p-4 lg:p-6">

            {/* Active zone-filter chip — only when a zone is selected.
                Click the × to clear; clicking the active zone polygon on
                the minimap also clears (toggle behaviour). */}
            {activeZone && (
              <div className="mb-4 flex items-center gap-2">
                <span className="text-xs text-muted-foreground">Filtered to:</span>
                <button
                  type="button"
                  onClick={() => updateParam("zone", null)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-primary/10 text-primary hover:underline"
                  aria-label={`Clear zone filter (currently ${activeZone.name})`}
                >
                  <span>{activeZone.name}</span>
                  <X className="w-3 h-3" aria-hidden />
                </button>
                <span className="text-xs text-muted-foreground">
                  ({visibleLineups.length} lineup{visibleLineups.length !== 1 ? "s" : ""})
                </span>
              </div>
            )}

            {loadoutExcludesAll && <LoadoutNoneMatch onClearLoadout={() => clearLoadout()} />}
            {!loadoutExcludesAll && (
              <MapBoardBody
                lineups={visibleLineups}
                isFetching={allMapFetching}
                mapName={mapDetail.name}
                filteredUtils={effectiveUtils}
                side={side}
                sideA={sideA}
                sideB={sideB}
                activeZoneName={activeZone?.name ?? null}
                hasActiveFilter={
                  effectiveUtils.length > 0 || side !== "any" || !!zoneFilter || !!selectedAgent
                }
                viewMode={viewMode}
                game={game}
                knobs={knobs}
                showOperatorOverlays={isSuperuser}
                onLineupHover={setHoveredLineupId}
                editingLineupId={isSuperuser ? editingLineupId : null}
                onClearFilters={() => {
                  handleSideChange("any");
                  updateParam("util", null);
                  clearLoadout("any");
                  updateParam("zone", null);
                  onAgentChange("");
                }}
              />
            )}

            {/* Add lineup CTA at bottom if completely empty (no lineups AND
                no filters applied) — the truly-empty-map state. Not in the
                read-only sessions (serve-only build, Discord Activity), where /lineups/new bounces home. */}
            {!readOnly && allMapLineups.length === 0 && !allMapFetching && !loadoutExcludesAll && effectiveUtils.length === 0 && side === "any" && !zoneFilter && (
              <div className="mt-6 text-center">
                <Link
                  to={`/lineups/new?game=${gameSlug}&map=${mapSlug}`}
                  className="text-sm text-primary hover:underline"
                >
                  Add the first lineup for {mapDetail.name}
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Floating direct-manipulation knobs panel (collapsed by default). */}
      <DesignKnobsPanel />
    </>
  );
}
