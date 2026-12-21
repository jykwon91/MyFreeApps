import { COMPARE_COPY } from "@mygamingassistant/api-client/wow/data/compare/compareCopy";
import { MIN_ITEM_QUERY_LENGTH } from "@mygamingassistant/api-client/wow/data/itemSearchConfig";

interface ItemSearchHintProps {
  /** True once something (but too little) is typed. */
  tooShort: boolean;
  exampleNames: readonly string[];
}

/** What to type, before there's enough to search for. */
export default function ItemSearchHint({ tooShort, exampleNames }: ItemSearchHintProps) {
  if (tooShort) {
    return (
      <p className="text-sm text-muted-foreground">{COMPARE_COPY.searchTooShort(MIN_ITEM_QUERY_LENGTH)}</p>
    );
  }
  return <p className="text-sm text-muted-foreground">{COMPARE_COPY.searchHint(exampleNames)}</p>;
}
