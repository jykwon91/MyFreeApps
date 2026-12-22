import type { KeyboardEvent, MouseEvent, ReactNode } from "react";
import clsx from "clsx";
import { Badge } from "@platform/ui";
import { ChevronDown, MapPin, Route, X } from "lucide-react";
import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import { poiProvenance } from "@mygamingassistant/api-client/wow/lib/provenance/poiProvenance";
import WaypointButtons from "@/games/wow-forever/components/worldMap/WaypointButtons";
import { WORLD_MAP_COPY } from "@mygamingassistant/api-client/wow/data/worldMap/worldMapCopy";
import { FACTION, POI_KIND, type PlayerFaction, type WorldMapData } from "@mygamingassistant/api-client/wow/types/worldMap";
import { areaLabel, distanceLabel, poiWaypoint } from "@mygamingassistant/api-client/wow/worldMap/describeRank";
import { formatCoord } from "@mygamingassistant/api-client/wow/worldMap/geometry";
import type { RankedPoi } from "@mygamingassistant/api-client/wow/worldMap/nearest";

interface PoiRowProps {
  ranked: RankedPoi;
  data: WorldMapData;
  faction: PlayerFaction;
  /** Shown above the name in the hero list ("Warlock trainer"). */
  heading?: string;
  selected: boolean;
  /** Show this result on the map (click or Enter on the row), or clear it when it's the selected one. */
  onToggle: (poiId: string) => void;
  /** Open the route planner with this result as the destination. */
  onDirections: (poiId: string) => void;
  /** Layer-specific detail under the location line (quests offered, dungeon level). */
  children?: ReactNode;
  /** A section of its own under the buttons (a dungeon's "Inside"). */
  footer?: ReactNode;
}

/** Controls inside the row keep their own clicks (map toggle, directions, copy buttons). */
const OWN_CONTROLS = "button, a, input, select, textarea, [role='button']";

export default function PoiRow(props: PoiRowProps) {
  const { ranked, data, faction, heading, selected, onToggle, onDirections, children, footer } = props;
  const { poi, zone } = ranked;
  const panelId = `wm-row-map-${poi.id}`;

  function rowClick(e: MouseEvent<HTMLElement>) {
    if (e.target instanceof Element && e.target.closest(OWN_CONTROLS)) return;
    onToggle(poi.id);
  }

  function rowKey(e: KeyboardEvent<HTMLElement>) {
    if (e.key !== "Enter" || e.target !== e.currentTarget) return;
    e.preventDefault();
    onToggle(poi.id);
  }

  return (
    <article
      aria-label={`${heading ? `${heading}: ` : ""}${poi.name}`}
      aria-current={selected || undefined}
      data-poi-row={poi.id}
      tabIndex={0}
      onClick={rowClick}
      onKeyDown={rowKey}
      className={clsx(
        "rounded-lg border p-3 space-y-2 cursor-pointer transition-colors scroll-mt-4",
        // Concrete colours: the theme's `*-primary` tokens exist only as bg-/text- utilities (index.css).
        "hover:border-blue-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500",
        selected && "border-blue-500 ring-2 ring-blue-500/50",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="space-y-2">
          {heading && <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{heading}</p>}
          <div className="flex flex-wrap items-baseline gap-x-2">
            <h3 className="font-semibold">{poi.name}</h3>
            {poi.title && <span className="text-sm text-muted-foreground">{poi.title}</span>}
          </div>
        </div>
        {selected && (
          <button
            type="button"
            onClick={() => onToggle(poi.id)}
            aria-label={`Clear selection: ${poi.name}`}
            title="Clear selection (Esc)"
            className="-m-1 inline-flex shrink-0 items-center gap-1 rounded-md px-2 text-xs text-muted-foreground min-h-[44px] sm:min-h-[32px] hover:bg-muted/40 hover:text-foreground"
          >
            <X className="h-4 w-4" aria-hidden />
            {WORLD_MAP_COPY.clear}
          </button>
        )}
      </div>
      <p className="flex items-start gap-1.5 text-sm">
        <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
        <span>
          {areaLabel(poi, zone)} · {distanceLabel(ranked, data)}
        </span>
      </p>
      {children}
      <div className="flex flex-wrap gap-2">
        <ProvenanceBadge {...poiProvenance(poi)} />
        {poi.faction === FACTION.neutral && poi.kind === POI_KIND.service && (
          <Badge color="purple" label={WORLD_MAP_COPY.neutralTown} />
        )}
        {poi.faction === FACTION.neutral && poi.kind === POI_KIND.questGiver && (
          <Badge color="purple" label={WORLD_MAP_COPY.bothFactions} />
        )}
        {poi.faction !== FACTION.neutral && poi.faction !== faction && <Badge color="red" label={WORLD_MAP_COPY.otherFaction} />}
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => onToggle(poi.id)}
          aria-expanded={selected}
          aria-controls={panelId}
          className={clsx(
            "inline-flex items-center gap-1.5 rounded-md border px-3 text-sm min-h-[44px] sm:min-h-[32px] transition-colors",
            selected && "bg-primary text-primary-foreground",
            !selected && "hover:bg-muted/40",
          )}
        >
          {WORLD_MAP_COPY.showOnMap}
          <ChevronDown className={clsx("h-4 w-4 transition-transform", selected && "rotate-180")} aria-hidden />
        </button>
        <button
          type="button"
          onClick={() => onDirections(poi.id)}
          aria-label={`Directions to ${poi.name}`}
          className="inline-flex items-center gap-1.5 rounded-md border px-3 text-sm min-h-[44px] sm:min-h-[32px] hover:bg-muted/40"
        >
          <Route className="h-4 w-4" aria-hidden />
          Directions
        </button>
      </div>
      {selected && (
        <div id={panelId} className="flex flex-wrap items-center gap-2 border-t pt-3">
          <span className="text-sm text-muted-foreground">
            Map {formatCoord(poi.x)}, {formatCoord(poi.y)}
          </span>
          <WaypointButtons target={poiWaypoint(ranked)} />
        </div>
      )}
      {footer}
    </article>
  );
}
