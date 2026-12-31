import type { ListState } from "./list-state";
import type { PlaceProvider } from "./place-provider";

/** A place as the API returns it. */
export interface Place {
  id: string;
  client_id: string;
  provider: PlaceProvider;
  provider_ref: string | null;
  name: string;
  address: string | null;
  cuisine: string | null;
  /** Null for a place typed in. */
  lat: number | null;
  lng: number | null;
  list_state: ListState | null;
  never_nudge: boolean;
  created_at: string;
  updated_at: string;
}
