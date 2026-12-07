import { useItemTooltipData } from "@mygamingassistant/api-client/wow/hooks/useItemTooltipData";
import type { ReactNode } from "react";
import { offersItemPage } from "../../../utils/offersItemPage";
import ItemSheetTooltip from "./ItemSheetTooltip";

interface ItemSheetBodyProps {
  itemId: number;
  /** What the caller knows of the item (its price), under the tooltip whatever the tooltip's state. */
  children?: ReactNode;
  /** "See how to get it": drawn only for an item that has a page. */
  pageAction: ReactNode;
}

/** What the details sheet shows of an item: its tooltip as it loads, or why there are no stats. Mounted only while the sheet is open, so each open tries again. */
export default function ItemSheetBody({ itemId, children, pageAction }: ItemSheetBodyProps) {
  const state = useItemTooltipData(itemId);
  return (
    <>
      <ItemSheetTooltip state={state} />
      {children}
      {offersItemPage(state) ? pageAction : null}
    </>
  );
}
