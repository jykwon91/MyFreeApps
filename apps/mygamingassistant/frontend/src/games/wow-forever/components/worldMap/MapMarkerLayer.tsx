import { memo, type KeyboardEvent } from "react";
import clsx from "clsx";
import MapPinned from "@/games/wow-forever/components/worldMap/MapPinned";
import MapPointLabel from "@/games/wow-forever/components/worldMap/MapPointLabel";
import TripEndMarker from "@/games/wow-forever/components/worldMap/TripEndMarker";
import { SATELLITE_LINE_HALO, SATELLITE_MARKER_RIM } from "@mygamingassistant/api-client/wow/data/worldMap/mapStyle";
import type { MapView, WorldPoint } from "@mygamingassistant/api-client/wow/types/worldMap";
import { mapShows } from "@mygamingassistant/api-client/wow/worldMap/mapGeometry";
import { worldToArtPixel } from "@mygamingassistant/api-client/wow/worldMap/artPixel";
import type { ArtPixel } from "@mygamingassistant/api-client/wow/types/mapLayers/artPixel";
import { ROUTE_LAYER_COPY, ROUTE_STROKE } from "@mygamingassistant/api-client/wow/data/worldMap/routeLayer";
import { routeDrawing, scaledDashOf } from "@mygamingassistant/api-client/wow/worldMap/routeLayer";
import type { MapMarker, MapRoute } from "@mygamingassistant/api-client/wow/worldMap/mapLayers";
import { clusterLabel, clusterMarkers, type MarkerPx } from "@mygamingassistant/api-client/wow/worldMap/markerClusters";

interface MapMarkerLayerProps {
  map: MapView;
  player: WorldPoint | null;
  /** Result markers — drawn on zone and city maps only. */
  markers: readonly MapMarker[];
  selectedId: string | null;
  /** The trip: destination (B), and once directions are open the start (A) and the stops between. */
  route: MapRoute | null;
  onSelectMarker: (id: string) => void;
  /** A numbered marker standing for several that overlap at this zoom: show them apart. */
  onOpenCluster: (members: readonly MapMarker[]) => void;
  /** The map's zoom: markers, labels and lines are drawn this much smaller so they keep their size on screen. */
  scale?: number;
}

function pointList(points: readonly ArtPixel[]): string {
  return points.map((p) => `${p.px.toFixed(1)},${p.py.toFixed(1)}`).join(" ");
}

/**
 * Everything drawn over the map picture, bottom to top: the route (A ->
 * numbered stops -> B), the stops, the results, the chosen result (bigger,
 * pulsing, named), you, and the trip's A and B. Memoised: hovering the map
 * re-renders the canvas, not every marker.
 */
function MapMarkerLayer({ map, player, markers, selectedId, route, onSelectMarker, onOpenCluster, scale = 1 }: MapMarkerLayerProps) {
  const shown = (p: WorldPoint | null | undefined): p is WorldPoint => !!p && mapShows(map, p);
  const you = shown(player) ? worldToArtPixel(map, player) : null;
  const { legs, stops, a, b, highlight } = routeDrawing(map, route);
  const placed = markers.flatMap((m): MarkerPx[] => {
    const at = shown(m.world) ? worldToArtPixel(map, m.world) : null;
    return at ? [{ marker: m, ...at }] : [];
  });
  // Markers on top of each other at this zoom are one numbered marker; the chosen one always stands alone.
  const groups = clusterMarkers(placed, scale, selectedId);
  const clusters = groups.filter((g) => g.members.length > 1);
  const singles = groups.filter((g) => g.members.length === 1).map((g) => g.members[0]);
  const selectedMarker = singles.find((m) => m.id === selectedId);
  // The chosen result is drawn last so nothing covers it.
  const ordered = [...singles.filter((m) => m !== selectedMarker), ...(selectedMarker ? [selectedMarker] : [])];

  function activateKey(e: KeyboardEvent, activate: () => void) {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      activate();
    }
  }

  return (
    <>
      {legs.length > 0 && (
        <g className="pointer-events-none" aria-hidden>
          {legs.map((leg) => (
            <polyline
              key={`halo-${leg.number}`}
              points={pointList(leg.points)}
              fill="none"
              strokeWidth={(leg.number === highlight ? ROUTE_STROKE.highlightHalo : ROUTE_STROKE.halo) / scale}
              strokeLinecap="round"
              strokeLinejoin="round"
              className={`stroke-black/60 ${SATELLITE_LINE_HALO}`}
            />
          ))}
          {legs.map((leg) => (
            <polyline
              key={`leg-${leg.number}`}
              data-testid={`route-leg-${leg.number}`}
              points={pointList(leg.points)}
              fill="none"
              strokeWidth={(leg.number === highlight ? ROUTE_STROKE.highlightLeg : ROUTE_STROKE.leg) / scale}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={scaledDashOf(leg.kind, scale)?.join(" ")}
              className={leg.number === highlight ? "stroke-amber-300" : "stroke-white"}
            />
          ))}
        </g>
      )}
      {stops.map(({ stop: s, at }) => (
        <g key={`stop-${s.number}`} className={SATELLITE_MARKER_RIM} aria-label={ROUTE_LAYER_COPY.stop(s.number, s.label)}>
          <MapPinned at={at} scale={scale}>
            <circle cx={at.px} cy={at.py} r={14} strokeWidth={3} className="fill-amber-400 stroke-black/70" />
            <text x={at.px} y={at.py + 6} textAnchor="middle" className="fill-black text-[18px] font-bold">
              {s.number}
            </text>
          </MapPinned>
        </g>
      ))}
      {clusters.map((c) => {
        const at = { px: c.px, py: c.py };
        const label = clusterLabel(c.members);
        return (
          <g
            key={`cluster-${c.id}`}
            role="button"
            tabIndex={0}
            aria-label={label}
            data-testid="marker-cluster"
            className={`cursor-pointer focus:outline-none ${SATELLITE_MARKER_RIM}`}
            onPointerDown={(e) => e.stopPropagation()}
            onPointerUp={(e) => e.stopPropagation()}
            onClick={() => onOpenCluster(c.members)}
            onKeyDown={(e) => activateKey(e, () => onOpenCluster(c.members))}
          >
            <title>{label}</title>
            <MapPinned at={at} scale={scale}>
              <circle cx={at.px} cy={at.py} r={14} strokeWidth={3} className={clsx(c.members[0].className, "stroke-white")} />
              <text x={at.px} y={at.py + 6} textAnchor="middle" className="pointer-events-none fill-white text-[17px] font-bold [paint-order:stroke] stroke-black/70 [stroke-width:3px]">
                {c.members.length}
              </text>
            </MapPinned>
          </g>
        );
      })}
      {ordered.map((m) => {
        const at = worldToArtPixel(map, m.world);
        if (!at) return null;
        const selected = m === selectedMarker;
        return (
          <g
            key={m.id}
            role="button"
            tabIndex={0}
            aria-label={m.label}
            aria-pressed={selected}
            className={`cursor-pointer focus:outline-none ${SATELLITE_MARKER_RIM}`}
            onPointerDown={(e) => e.stopPropagation()}
            onPointerUp={(e) => e.stopPropagation()}
            onClick={() => onSelectMarker(m.id)}
            onKeyDown={(e) => activateKey(e, () => onSelectMarker(m.id))}
          >
            <title>{m.label}</title>
            <MapPinned at={at} scale={scale}>
            {selected && (
              <circle
                cx={at.px}
                cy={at.py}
                r={22}
                strokeWidth={4}
                className="fill-none stroke-white motion-safe:animate-ping [transform-box:fill-box] [transform-origin:center]"
              />
            )}
            {selected && <circle cx={at.px} cy={at.py} r={21} strokeWidth={5} className="fill-black/25 stroke-white" />}
            <circle cx={at.px} cy={at.py} r={selected ? 14 : 9} strokeWidth={3} className={clsx(m.className, "stroke-white")} />
              {selected && !b && <MapPointLabel x={at.px} y={at.py} text={m.label} />}
            </MapPinned>
          </g>
        );
      })}
      {you && (
        <g aria-label="You" className="pointer-events-none">
          <MapPinned at={you} scale={scale}>
            <circle cx={you.px} cy={you.py} r={16} className="fill-blue-500/30" />
            <circle cx={you.px} cy={you.py} r={8} strokeWidth={3} className="fill-blue-600 stroke-white" />
          </MapPinned>
        </g>
      )}
      {a && (
        <MapPinned at={a.at} scale={scale}>
          <TripEndMarker at={a.at} letter="A" label={ROUTE_LAYER_COPY.start(a.end.label)} name={a.end.label} start />
        </MapPinned>
      )}
      {b && (
        <MapPinned at={b.at} scale={scale}>
          <TripEndMarker at={b.at} letter="B" label={ROUTE_LAYER_COPY.destination(b.end.label)} name={b.end.label} />
        </MapPinned>
      )}
    </>
  );
}

export default memo(MapMarkerLayer);
