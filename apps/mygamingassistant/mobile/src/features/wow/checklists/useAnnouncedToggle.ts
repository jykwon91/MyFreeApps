import { stringIdStore } from "@mygamingassistant/api-client/wow/lib/checklists/stringIdStores";
import { checkedCount } from "@mygamingassistant/api-client/wow/lib/checklists/checkedCount";
import { useCallback } from "react";
import type { TickMessages } from "../../../types/TickMessages";
import type { TickToggleResult } from "../../../types/TickToggleResult";
import { useSettledAnnouncement } from "../shared/useSettledAnnouncement";

/**
 * Ticks or unticks one item of a saved list and says what happened once the taps stop ("Hogger seen. 13 seen.").
 * Pass `shouldAnnounce` when a tick is told another way (a toast) and the screen reader should not hear it twice.
 */
export function useAnnouncedToggle(
  storageKey: string,
  ids: readonly string[],
  messages: TickMessages,
): (id: string, name: string, shouldAnnounce?: (wasTicked: boolean) => boolean) => TickToggleResult {
  const announce = useSettledAnnouncement();
  return useCallback(
    (id, name, shouldAnnounce) => {
      // What the saved list says now, not what this render drew: two quick taps each see the other.
      const store = stringIdStore(storageKey);
      const wasTicked = store.read().has(id);
      const undo = store.toggle(id);
      if (shouldAnnounce?.(wasTicked) ?? true) {
        const count = checkedCount(ids, store.read());
        announce(wasTicked ? messages.unticked(name, count, ids.length) : messages.ticked(name, count, ids.length));
      }
      return { wasTicked, undo };
    },
    [announce, ids, messages, storageKey],
  );
}
