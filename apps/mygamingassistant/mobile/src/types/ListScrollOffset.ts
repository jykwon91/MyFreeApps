/** How far down the list was scrolled, kept by the screen so it comes back after the directions cover the list. */
export interface ListScrollOffset {
  read: () => number;
  write: (offset: number) => void;
}
