import type { MoreMenuItem } from "./MoreMenuItem";

/** An app whose items carry more, such as who may see them, passes its own item type. */
export interface MoreMenuGroup<Item extends MoreMenuItem = MoreMenuItem> {
  /** A larger heading above the title, for the first of several groups that belong together. */
  heading?: string;
  title: string;
  items: readonly Item[];
}
