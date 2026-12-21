import type { ItemCheck } from "@mygamingassistant/api-client/wow/types/whatsNew/itemCheck";
import { reportClientError } from "@platform/mobile";
import { useEffect, useState } from "react";

/**
 * What the item facts were last checked against, once its record has loaded (null until then, and if it can't be loaded: the
 * footnote then leaves that line out). The record is big, so no screen imports it up front.
 */
export function useItemCheck(): ItemCheck | null {
  const [itemCheck, setItemCheck] = useState<ItemCheck | null>(null);
  useEffect(() => {
    let live = true;
    import("@mygamingassistant/api-client/wow/lib/whatsNew/itemCheckRecord").then(
      (record) => {
        if (live) setItemCheck(record.ITEM_CHECK);
      },
      (error: unknown) => reportClientError({ description: "The item check record couldn't be loaded", error, code: "wow_item_check_unreadable" }),
    );
    return () => {
      live = false;
    };
  }, []);
  return itemCheck;
}
