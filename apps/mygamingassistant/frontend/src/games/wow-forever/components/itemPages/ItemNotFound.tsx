import EmptyStateNote from "@/games/wow-forever/components/shared/EmptyStateNote";
import ItemFinder from "@/games/wow-forever/components/itemPages/ItemFinder";
import WowPageHeader from "@/games/wow-forever/components/shared/WowPageHeader";
import { ITEM_PAGE_COPY } from "@mygamingassistant/api-client/wow/data/itemPages/itemPageCopy";
import type { ItemPageResult } from "@mygamingassistant/api-client/wow/types/itemPages/itemPageResult";
import { ITEM_PAGE_RESULT } from "@mygamingassistant/api-client/wow/types/itemPages/itemPageResultKind";

interface ItemNotFoundProps {
  result: Extract<ItemPageResult, { kind: typeof ITEM_PAGE_RESULT.unseen | typeof ITEM_PAGE_RESULT.unknown }>;
  backTo: string;
  backLabel: string;
}

/** A Classic item WoW Forever hasn't shown yet, or a link to no item — with a search to find the right one. */
export default function ItemNotFound({ result, backTo, backLabel }: ItemNotFoundProps) {
  const unseen = result.kind === ITEM_PAGE_RESULT.unseen;
  return (
    <div className="space-y-4" data-testid="item-not-found">
      <WowPageHeader
        title={unseen ? result.name : ITEM_PAGE_COPY.notFoundTitle}
        subtitle={unseen ? ITEM_PAGE_COPY.unseenSubtitle : ""}
        backTo={backTo}
        backLabel={backLabel}
      />
      <EmptyStateNote
        message={
          unseen ? ITEM_PAGE_COPY.unseenMessage : ITEM_PAGE_COPY.unknownMessageWithFinder
        }
      />
      <ItemFinder initialQuery={unseen ? result.name : ""} />
    </div>
  );
}
