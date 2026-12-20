/** What a screen reader hears after a tick: the item's name, how many are ticked now, and how many there are. */
export interface TickMessages {
  ticked: (name: string, count: number, total: number) => string;
  unticked: (name: string, count: number, total: number) => string;
}
