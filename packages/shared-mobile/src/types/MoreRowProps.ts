import type { ReactNode } from "react";
import type { MoreMenuItem } from "./MoreMenuItem";

export interface MoreRowProps {
  item: MoreMenuItem;
  /** The line under the label, like the group a search result belongs to. */
  secondary?: string;
  /** Runs instead of opening the item, for results that stay on this screen. */
  onPress?: () => void;
  /** A small decorative picture in a tile before the label. A row with one holds the line under its label to two lines. */
  icon?: ReactNode;
  /** Stands in for the line under the label while that line is loading. The row then reads out its label alone. */
  linePlaceholder?: ReactNode;
}
