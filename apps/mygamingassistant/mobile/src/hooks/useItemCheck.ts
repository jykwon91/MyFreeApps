import type { ItemCheck } from "@mygamingassistant/api-client/wow/types/whatsNew/itemCheck";
import { useEffect, useState } from "react";

/** What the item facts were last checked against, once its record has loaded (null until then): the record is big, so no screen imports it up front. */
export function useItemCheck(): ItemCheck | null {
  const [itemCheck, setItemCheck] = useState<ItemCheck | null>(null);
  useEffect(() => {
    let live = true;
    void import("@mygamingassistant/api-client/wow/lib/whatsNew/itemCheckRecord").then((record) => {
      if (live) setItemCheck(record.ITEM_CHECK);
    });
    return () => {
      live = false;
    };
  }, []);
  return itemCheck;
}
