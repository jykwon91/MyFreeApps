import clsx from "clsx";
import { useCallback, useMemo, useState } from "react";
import { flushSync } from "react-dom";
import { AlertBox, useIsAuthenticated } from "@platform/ui";
import WowPageHeader from "@/games/wow-forever/components/shared/WowPageHeader";
import WaypointsAddonCard from "@/games/wow-forever/components/waypointsAddon/WaypointsAddonCard";
import AddonHelp from "@/games/wow-forever/components/worldMap/AddonHelp";
import CaptureImport from "@/games/wow-forever/components/worldMap/CaptureImport";
import FindServices from "@/games/wow-forever/components/worldMap/FindServices";
import ForeverNotes from "@/games/wow-forever/components/worldMap/ForeverNotes";
import InstanceList from "@/games/wow-forever/components/worldMap/InstanceList";
import MapSearchResults from "@/games/wow-forever/components/worldMap/MapSearchResults";
import QuestGivers from "@/games/wow-forever/components/worldMap/QuestGivers";
import NearestServices from "@/games/wow-forever/components/worldMap/NearestServices";
import PlayerStrip from "@/games/wow-forever/components/worldMap/PlayerStrip";
import RoutePlanner from "@/games/wow-forever/components/worldMap/RoutePlanner";
import WorldMapPanel from "@/games/wow-forever/components/worldMap/WorldMapPanel";
import WorldMapSkeleton from "@/games/wow-forever/components/worldMap/WorldMapSkeleton";
import { useCarriedMapView } from "@mygamingassistant/api-client/wow/hooks/useCarriedMapView";
import { useFactionOverride } from "@mygamingassistant/api-client/wow/hooks/useFactionOverride";
import { useMapTheaterMode } from "@/games/wow-forever/hooks/useMapTheaterMode";
import { useFindFilters } from "@mygamingassistant/api-client/wow/hooks/useFindFilters";
import { useMapLayers } from "@mygamingassistant/api-client/wow/hooks/useMapLayers";
import { useMapMarks } from "@mygamingassistant/api-client/wow/hooks/useMapMarks";
import { useMapSearch } from "@mygamingassistant/api-client/wow/hooks/useMapSearch";
import { useMapSelection } from "@/games/wow-forever/hooks/useMapSelection";
import { useMapView } from "@/games/wow-forever/hooks/useMapView";
import { useSharedMapView } from "@/games/wow-forever/hooks/useSharedMapView";
import { usePlayerSettings, type PlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { useTravelSettings } from "@mygamingassistant/api-client/wow/hooks/useTravelSettings";
import { useTripPlanner } from "@mygamingassistant/api-client/wow/hooks/useTripPlanner";
import { usePickEscape } from "@/games/wow-forever/hooks/usePickEscape";
import { webPlannerEffects } from "@/games/wow-forever/hooks/webPlannerEffects";
import { useWorldMap } from "@mygamingassistant/api-client/wow/hooks/useWorldMap";
import { THEATER_GRID_CLASSES } from "@mygamingassistant/api-client/wow/data/worldMap/mapTheaterLayout";
import { WORLD_MAP_COPY } from "@mygamingassistant/api-client/wow/data/worldMap/worldMapCopy";
import { LOAD_STATUS } from "@mygamingassistant/api-client/wow/data/loadStatus";
import { isReadOnly } from "@/lib/readOnly";
import type { MapFit } from "@mygamingassistant/api-client/wow/worldMap/mapLayers";
import { buildPlaces } from "@mygamingassistant/api-client/wow/worldMap/places";
import { nextWarlockTraining } from "@mygamingassistant/api-client/wow/worldMap/training";
import { buildWorldMapModel } from "@mygamingassistant/api-client/wow/worldMap/worldMapModel";

const MAP_PANEL_ID = "wm-map-panel";

/** /wow-forever/map — where is the nearest trainer / flight master / bank, and how do I get there. */
export default function WowWorldMapPage() {
  const { status, data, retry, capturesFailed } = useWorldMap();
  const canImport = useIsAuthenticated() && !isReadOnly();
  const [savedSettings, updateSettings] = usePlayerSettings();
  // A `?faction=` link (Ask's "Route there") plans as that faction without touching the saved one.
  const factionOverride = useFactionOverride();
  const overrideFaction = factionOverride.faction;
  const settings = useMemo(
    () => (overrideFaction ? { ...savedSettings, faction: overrideFaction } : savedSettings),
    [savedSettings, overrideFaction],
  );
  const find = useFindFilters();
  const mapLayers = useMapLayers();
  const { findFilterId, showAllClasses, includeOtherFaction } = find.filters;
  const view = useMapView(data, settings.zoneId);
  const selection = useMapSelection(data, view);
  // Entering / leaving theater resizes the map: its zoom + pan are re-applied, not reset to fit-to-zone.
  const carriedView = useCarriedMapView(view.mapId, selection.trackZoom);
  const marks = useMapMarks(view.mapId);
  // A "Share this view" link: its map, zoom and layers on screen, its marks shown read-only.
  const sharedView = useSharedMapView(data, mapLayers);
  const { restore: sharedRestore, clearRestore: clearSharedRestore } = sharedView;
  const { clearRestore: clearSelectionRestore } = selection;
  const { carried: carriedRestore, clear: clearCarried } = carriedView;
  // The shared view's zoom goes first, then the one carried across theater mode; once applied, only that one is cleared.
  const clearAppliedRestore = useCallback(() => {
    if (sharedRestore) clearSharedRestore();
    else if (carriedRestore) clearCarried();
    else clearSelectionRestore();
  }, [sharedRestore, clearSharedRestore, carriedRestore, clearCarried, clearSelectionRestore]);
  const { selectedPoiId } = selection;
  const places = useMemo(() => (data ? buildPlaces(data) : []), [data]);

  const model = useMemo(
    () =>
      data &&
      buildWorldMapModel(data, {
        faction: settings.faction,
        classId: settings.classId,
        zoneId: settings.zoneId,
        level: settings.level,
        position: settings.position,
        findFilterId,
        showAllClasses,
        includeOtherFaction,
        selectedPoiId,
      }),
    [data, settings, findFilterId, showAllClasses, includeOtherFaction, selectedPoiId],
  );

  // A `?npc=` / `?to=` link, a search pick or a row's Directions: the trip, drawn on the map.
  const travel = useTravelSettings();
  const planner = useTripPlanner({ data, places, faction: settings.faction, travel: travel.options, model, updateSettings, effects: webPlannerEffects });
  usePickEscape(planner.picking !== null, planner.cancelPick);

  const searchContext = useMemo(
    () => ({ faction: settings.faction, player: model?.player ?? null }),
    [settings.faction, model?.player],
  );
  // "warlock trainer" -> Show all on the map: every match, listed and marked at any zoom.
  const mapSearch = useMapSearch({ data, faction: settings.faction, player: searchContext.player, goTo: view.goTo });
  const { clearFit: clearSearchFit } = mapSearch;
  const { clearFit: clearTripFit } = planner;
  // A numbered marker clicked: the view zooms in on what it stood for.
  const [markerFit, setMarkerFit] = useState<MapFit | null>(null);
  const clearFits = useCallback(() => {
    setMarkerFit(null);
    clearSearchFit();
    clearTripFit();
  }, [clearSearchFit, clearTripFit]);
  function zoomTo(fit: MapFit) {
    view.goTo(fit.mapId);
    setMarkerFit(fit);
  }

  /** The strip changing your zone brings the map back to it; browsing the map never changes your zone. */
  function changeSettings(patch: Partial<PlayerSettings>) {
    updateSettings(patch);
    if (patch.faction !== undefined) factionOverride.clear();
    if (patch.zoneId !== undefined && patch.zoneId !== settings.zoneId) view.followPlayer();
  }

  /** Back to the default finding filters and map layers with nothing selected (and the view from before it); the You section is kept. */
  function resetFilters() {
    find.reset();
    mapLayers.reset();
    selection.clear();
  }

  // escapeTaken: MapCanvas is using Esc for its own chain — don't exit theater on that keypress.
  const theater = useMapTheaterMode(planner.picking !== null || !!selectedPoiId, carriedView.carry);

  const training = nextWarlockTraining(settings.classId, settings.level);
  const rowProps = {
    data,
    faction: settings.faction,
    selectedPoiId,
    onToggle: selection.toggle,
    onDirections: planner.directionsTo,
  };
  const showMap = () => document.getElementById(MAP_PANEL_ID)?.scrollIntoView({ block: "start" });
  /**
   * Into theater mode, the bigger map is brought into view; out of it, the page stays where it is.
   * The bigger layout is committed first (flushSync), so the scroll lands on it in the same task.
   */
  function toggleTheater() {
    const entering = !theater.active;
    flushSync(theater.toggle);
    if (entering) showMap();
  }

  /** All props for WorldMapPanel, excluding theater-mode control props. */
  const worldMapPanelProps = data && view.mapId !== null ? {
    data,
    model,
    faction: settings.faction,
    mapId: view.mapId,
    playerZoneId: settings.zoneId,
    selectedPoiId,
    focus: selection.focus,
    onFocusApplied: selection.clearFocus,
    route: planner.route,
    destinationZoneId: planner.to?.route.place.zoneId ?? null,
    fit: markerFit ?? mapSearch.fit ?? planner.fit,
    onZoomTo: zoomTo,
    onFitApplied: clearFits,
    picking: planner.picking,
    onPickPoint: planner.pickPoint,
    onCancelPick: planner.cancelPick,
    directionsOpen: planner.directionsOpen,
    restore: sharedView.restore ?? carriedView.carried ?? selection.restore,
    onRestoreApplied: clearAppliedRestore,
    onZoomChange: carriedView.track,
    onManualZoom: selection.takeControl,
    onOpen: view.goTo,
    onSetPosition: (zoneId: number, x: number, y: number) => updateSettings({ zoneId, position: { x, y } }),
    onSelectMarker: selection.selectMarker,
    onClearSelection: selection.clear,
    mapLayers,
    classId: settings.classId,
    level: settings.level,
    onLevelChange: (level: number | null) => updateSettings({ level }),
    searchMarkers: mapSearch.markers,
    marks,
    sharedView,
  } : null;

  const searchResultsNode = data && mapSearch.search && mapSearch.view ? (
    <MapSearchResults
      key={`${mapSearch.search.query}-${mapSearch.includeOtherFaction}`}
      data={data}
      faction={settings.faction}
      search={mapSearch.search}
      view={mapSearch.view}
      measured={model !== null}
      includeOtherFaction={mapSearch.includeOtherFaction}
      onIncludeOtherFactionChange={mapSearch.setIncludeOtherFaction}
      selectedPoiId={selectedPoiId}
      onToggle={selection.toggle}
      onDirections={planner.directionsTo}
      onShowAll={mapSearch.fitAll}
      onClear={mapSearch.clear}
    />
  ) : null;

  return (
    <div className={clsx("p-4 sm:p-8 space-y-6", !theater.active && "max-w-7xl")}>
      <WowPageHeader
        title={WORLD_MAP_COPY.title}
        subtitle="Find the nearest trainer, flight master, inn, bank, quest or dungeon — and how to get there."
        backTo="/wow-forever"
        backLabel="Back to WoW Forever"
      />
      {status === LOAD_STATUS.loading && <WorldMapSkeleton />}
      {status === LOAD_STATUS.error && (
        <AlertBox variant="error">
          {WORLD_MAP_COPY.loadError}{" "}
          <button type="button" onClick={retry} className="underline min-h-[44px]">
            {WORLD_MAP_COPY.retry}
          </button>
        </AlertBox>
      )}
      {data && (
        <>
          <RoutePlanner
            planner={planner}
            data={data}
            places={places}
            context={searchContext}
            faction={settings.faction}
            travel={travel}
            currentZoneId={settings.zoneId}
            onShowMap={showMap}
            onShowAll={mapSearch.show}
          />
          {planner.linkMissing && (
            <AlertBox variant="info">{WORLD_MAP_COPY.linkMissing}</AlertBox>
          )}
          <PlayerStrip data={data} settings={settings} places={places} onChange={changeSettings} />
          {capturesFailed && (
            <p className="text-sm text-muted-foreground">
              {WORLD_MAP_COPY.capturesFailed}
            </p>
          )}
          {model?.zone.foreverOnly && (
            <AlertBox variant="warning">
              {WORLD_MAP_COPY.foreverOnly(model.zone.name)}
            </AlertBox>
          )}
          {model?.usingZoneCentre && (
            <p className="text-sm text-muted-foreground">
              Measuring from the middle of {model.zone.name}. Click the map or enter your coordinates for better results.
            </p>
          )}
          {model && training && <p className="text-sm">{training}</p>}
          <div className={clsx("grid grid-cols-1 gap-6 items-start", theater.active ? THEATER_GRID_CLASSES : "lg:grid-cols-2")}>
            <div className="space-y-8">
              {searchResultsNode}
              {!model && (
                <AlertBox variant="info">
                  Say where you are above — a town like "Goldshire" or your coordinates — or open your zone on the map and click where you are, to see what's nearest to you.
                </AlertBox>
              )}
              {model && (
                <>
                  <NearestServices {...rowProps} data={data} rows={model.hero} />
                  <FindServices
                    {...rowProps}
                    data={data}
                    classId={settings.classId}
                    filter={model.findFilter}
                    onFilterChange={(id) => find.update({ findFilterId: id })}
                    showAllClasses={showAllClasses}
                    onShowAllClassesChange={(value) => find.update({ showAllClasses: value })}
                    includeOtherFaction={includeOtherFaction}
                    onIncludeOtherFactionChange={(value) => find.update({ includeOtherFaction: value })}
                    canReset={!find.atDefaults || !mapLayers.atDefaults || selectedPoiId !== null}
                    onReset={resetFilters}
                    results={model.findResults}
                  />
                  <QuestGivers {...rowProps} data={data} level={settings.level} givers={model.questGivers} />
                  <InstanceList {...rowProps} data={data} level={settings.level} instances={model.instances} />
                </>
              )}
            </div>
            {worldMapPanelProps && (
              <div id={MAP_PANEL_ID} className="lg:sticky lg:top-4 scroll-mt-4">
                <WorldMapPanel
                  {...worldMapPanelProps}
                  theaterMode={theater.active}
                  onTheaterToggle={toggleTheater}
                  onExitTheater={theater.exit}
                />
              </div>
            )}
          </div>
          <ForeverNotes />
          <WaypointsAddonCard />
          <AddonHelp />
          {canImport && <CaptureImport data={data} />}
        </>
      )}
    </div>
  );
}
