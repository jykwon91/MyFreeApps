import { WORLD_MAP_COPY } from "@mygamingassistant/api-client/wow/data/worldMap/worldMapCopy";
import { formatCoord } from "@mygamingassistant/api-client/wow/worldMap/geometry";

interface PositionConfirmProps {
  zoneName: string;
  x: number;
  y: number;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Clicking a zone you're only browsing asks first — browsing the map must
 * never move your saved position by accident.
 */
export default function PositionConfirm({ zoneName, x, y, onConfirm, onCancel }: PositionConfirmProps) {
  return (
    <div role="status" className="flex flex-wrap items-center gap-2 rounded-lg border bg-card p-2 text-sm">
      <span>
        {WORLD_MAP_COPY.positionQuestion(zoneName, formatCoord(x), formatCoord(y))}
      </span>
      <button
        type="button"
        onClick={onConfirm}
        className="rounded-md bg-primary px-3 text-primary-foreground min-h-[44px] sm:min-h-[32px]"
      >
        {WORLD_MAP_COPY.setPositionHere}
      </button>
      <button type="button" onClick={onCancel} className="rounded-md border px-3 min-h-[44px] sm:min-h-[32px]">
        {WORLD_MAP_COPY.cancel}
      </button>
    </div>
  );
}
