import { Fragment, type ReactNode } from "react";
import ItemIcon from "@/games/wow-forever/components/shared/ItemIcon";
import type { ItemRef } from "@mygamingassistant/api-client/wow/types/itemRef";

interface ItemNameListProps<T extends ItemRef> {
  items: readonly T[];
  /** Printed after an item's name. */
  suffix?: (item: T) => ReactNode;
}

/** "Light Leather, Medium Leather", each with its icon before the name. */
export default function ItemNameList<T extends ItemRef>({ items, suffix }: ItemNameListProps<T>) {
  return (
    <>
      {items.map((item, i) => (
        <Fragment key={item.name}>
          {i > 0 ? ", " : null}
          <ItemIcon itemId={item.id} />
          {item.name}
          {suffix?.(item)}
        </Fragment>
      ))}
    </>
  );
}
