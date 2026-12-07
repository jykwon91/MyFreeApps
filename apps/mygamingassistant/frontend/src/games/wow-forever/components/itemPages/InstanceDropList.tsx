import InstanceDropRow from "@/games/wow-forever/components/itemPages/InstanceDropRow";
import { ITEM_SOURCES_COPY } from "@mygamingassistant/api-client/wow/data/itemPages/itemSourcesCopy";
import type { InstanceDrop } from "@mygamingassistant/api-client/wow/types/itemPages/instanceDrop";

interface InstanceDropListProps {
  drops: readonly InstanceDrop[];
  /** More mobs drop it than are listed (only told with the last list). */
  more: number;
  note: string;
}

export default function InstanceDropList({ drops, more, note }: InstanceDropListProps) {
  return (
    <div className="space-y-2">
      {note ? <p className="text-xs text-muted-foreground">{note}</p> : null}
      <ul className="space-y-2">
        {drops.map((d) => (
          <InstanceDropRow key={`${d.instance.id}-${d.name}`} drop={d} />
        ))}
      </ul>
      {more > 0 ? <p className="text-xs text-muted-foreground">{ITEM_SOURCES_COPY.andMoreMobsInside(more)}</p> : null}
    </div>
  );
}
