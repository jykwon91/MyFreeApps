import clsx from "clsx";
import { checkedProvenanceTag } from "@mygamingassistant/api-client/wow/data/provenance/noSourceTags";
import { PROVENANCE_ICON } from "@mygamingassistant/api-client/wow/data/provenance/provenanceIcons";
import { PROVENANCE_LABEL } from "@mygamingassistant/api-client/wow/data/provenance/provenanceLabels";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import type { ProvenanceTag } from "@mygamingassistant/api-client/wow/types/provenance/provenanceTag";
import { WOW_SYMBOLS } from "@/games/wow-forever/web/wowSymbols";

interface ProvenanceChipProps {
  /** A whole tag, so a "No Forever source" chip always comes with its evidence. */
  tag: ProvenanceTag;
  className?: string;
}

/** The look of a provenance badge: icon + word in a neutral outline that never wraps. Unconfirmed is dashed. */
export default function ProvenanceChip({ tag, className }: ProvenanceChipProps) {
  const { provenance, date } = checkedProvenanceTag(tag);
  const Icon = WOW_SYMBOLS[PROVENANCE_ICON[provenance]];
  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1 whitespace-nowrap rounded border px-1.5 py-0.5 text-xs font-normal leading-none text-muted-foreground align-middle",
        provenance === PROVENANCE.unconfirmed && "border-dashed",
        className,
      )}
    >
      <Icon className="h-3 w-3 shrink-0" aria-hidden />
      {PROVENANCE_LABEL[provenance]}
      {date ? ` ${date}` : null}
    </span>
  );
}
