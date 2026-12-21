import { COMPARE_COPY } from "@mygamingassistant/api-client/wow/data/compare/compareCopy";
import { itemSourceText } from "@mygamingassistant/api-client/wow/lib/compare/itemSourceText";
import { isEditedFromGameFiles } from "@mygamingassistant/api-client/wow/lib/itemNumbers";
import type { CompareItem } from "@mygamingassistant/api-client/wow/types/compareItem";

interface ItemSourceNoteProps {
  item: CompareItem;
  /** The earlier card holding the same game-file item, if any. */
  sameAsPosition: number | null;
  onReset: () => void;
}

/** Where the card's numbers came from; for game-file items, whether they've been edited since. */
export default function ItemSourceNote({ item, sameAsPosition, onReset }: ItemSourceNoteProps) {
  const edited = isEditedFromGameFiles(item);
  return (
    <div className="space-y-1 text-xs text-muted-foreground">
      <p>
        <span>{itemSourceText(item)}</span>
        {sameAsPosition !== null ? <span> · {COMPARE_COPY.sameAsItem(sameAsPosition)}</span> : null}
        {edited ? (
          <>
            {" · "}
            <button type="button" onClick={onReset} className="underline underline-offset-2 hover:text-foreground">
              {COMPARE_COPY.resetToGameFiles}
            </button>
          </>
        ) : null}
      </p>
      {item.source === "database" ? <p>{COMPARE_COPY.gameFilesMayDiffer}</p> : null}
    </div>
  );
}
