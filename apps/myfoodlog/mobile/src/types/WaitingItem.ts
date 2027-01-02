import type { PlaceRef } from "@myfoodlog/api-client/types/outbox/place-ref";

/**
 * One thing the outbox holds, as the Now tab lists it: a visit with its place, dishes and photos, or a dish or photo left
 * on its own once its visit has reached the server. `clientIds` are all the rows it is made of: what Try again and
 * Delete act on together.
 */
export interface WaitingItem {
  key: string;
  clientIds: readonly string[];
  /** Where a visit's place is: its name is in the row when the place is still to be created, else it is looked up. */
  place: PlaceRef | null;
  /** What it is, when it isn't a visit: a dish's name, "Photo". */
  title: string | null;
  dishes: number;
  photos: number;
  /** Failed when any of its rows was refused by the server for good; sending when one is on its way. */
  status: "queued" | "sending" | "failed";
}
