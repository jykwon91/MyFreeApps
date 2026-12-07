import { itemPageHref } from "@mygamingassistant/api-client/wow/lib/itemPages/itemPageHref";
import { LoadingButton, SheetHeader, SheetModal, SheetScrollView, useTheme } from "@platform/mobile";
import { usePathname } from "expo-router";
import { type ReactNode, useEffect, useRef } from "react";
import { ITEM_MESSAGES, ITEM_SHEET_TEST_IDS } from "../../../constants/wowItems";
import WowLink from "../shared/WowLink";
import ItemSheetBody from "./ItemSheetBody";

interface ItemSheetProps {
  itemId: number;
  name: string;
  isOpen: boolean;
  onRequestClose: () => void;
  /** What the caller knows of the item, such as its auction price, shown under the tooltip. */
  children?: ReactNode;
}

/**
 * An item's tooltip in a sheet: what the website shows on hover. "See how to get it" closes the sheet and goes to the item's page
 * once the sheet has finished closing (a page pushed under a sheet that is still sliding away leaves it over the new page).
 * It's left out on that item's own page, and for an item with no page of its own (see `offersItemPage`).
 */
export default function ItemSheet({ itemId, name, isOpen, onRequestClose, children }: ItemSheetProps) {
  const { spacing } = useTheme();
  const pathname = usePathname();
  const href = itemPageHref(itemId);
  const goOnceClosed = useRef<(() => void) | null>(null);

  // A push the sheet never finished closing for (opened again first) must not fire after the next close.
  useEffect(() => {
    if (isOpen) goOnceClosed.current = null;
  }, [isOpen]);

  function onClosed() {
    const go = goOnceClosed.current;
    goOnceClosed.current = null;
    go?.();
  }

  return (
    <SheetModal isOpen={isOpen} onClosed={onClosed} onRequestClose={onRequestClose} testID={ITEM_SHEET_TEST_IDS.sheet}>
      <SheetHeader actions={[{ label: ITEM_MESSAGES.sheetClose, onPress: onRequestClose }]} title={name} />
      <SheetScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}>
        <ItemSheetBody
          itemId={itemId}
          pageAction={
            pathname === href ? null : (
              <WowLink href={href}>
                {(open) => (
                  <LoadingButton
                    onPress={() => {
                      goOnceClosed.current = open;
                      onRequestClose();
                    }}
                    variant="secondary"
                  >
                    {ITEM_MESSAGES.seeHowToGet}
                  </LoadingButton>
                )}
              </WowLink>
            )
          }
        >
          {children}
        </ItemSheetBody>
      </SheetScrollView>
    </SheetModal>
  );
}
