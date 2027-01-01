import clsx from "clsx";
import ItemNameLink from "@/games/wow-forever/components/itemPages/ItemNameLink";
import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import { BUILDS_COPY } from "@mygamingassistant/api-client/wow/data/builds/buildsCopy";
import { PASSED_OVER_REASONS } from "@mygamingassistant/api-client/wow/data/builds/passedOverReasons";
import { PLACE_KINDS } from "@mygamingassistant/api-client/wow/data/builds/placeKindLabels";
import { QUALITY_TEXT_CLASSES } from "@mygamingassistant/api-client/wow/data/itemQualityStyles";
import type { PlaceGroup } from "@mygamingassistant/api-client/wow/types/builds/placeGroup";

/** One trip: a place, and everything on your list it gives. */
export default function PlaceGroupCard({ group }: { group: PlaceGroup }) {
  const kind = PLACE_KINDS.find((k) => k.id === group.kind);
  return (
    <li data-testid="place-group" className="rounded-xl border bg-card p-4 space-y-3 min-w-0">
      <div className="space-y-1">
        <h3 className="font-semibold">{group.place}</h3>
        <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          <span className="rounded border px-1.5 py-0.5">{kind?.label}</span>
          {kind?.tag ? <ProvenanceBadge {...kind.tag} /> : null}
        </p>
      </div>
      <ul className="divide-y">
        {group.picks.map((pick) => (
          <li key={pick.item.id} className="space-y-1 py-2 first:pt-0 last:pb-0">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <ItemNameLink
                itemId={pick.item.id}
                name={pick.item.name}
                item={pick.item}
                className={clsx("font-medium", QUALITY_TEXT_CLASSES[pick.item.quality])}
                withIcon
              />
              <span className="text-xs text-muted-foreground">{pick.slotLabel}</span>
            </div>
            <p className="text-xs text-muted-foreground">{pick.where.detail}</p>
            {pick.needs.map((need) => (
              <p key={need} className="text-xs text-muted-foreground">
                {need}
              </p>
            ))}
            {pick.passedOver ? (
              <p className="text-xs text-muted-foreground">
                {BUILDS_COPY.passedOver(pick.passedOver.name, PASSED_OVER_REASONS[pick.passedOver.why])}
              </p>
            ) : null}
          </li>
        ))}
      </ul>
    </li>
  );
}
