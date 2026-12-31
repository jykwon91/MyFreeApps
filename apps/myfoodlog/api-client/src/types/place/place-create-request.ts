import type { PlaceProvider } from "./place-provider";

/** Body of POST /places: a place the owner confirmed, from a lookup result or typed in. */
export interface PlaceCreateRequest {
  client_id: string;
  provider: PlaceProvider;
  /** The OpenStreetMap element (`node/123`); absent for a manual place, required otherwise. */
  provider_ref: string | null;
  name: string;
  address: string | null;
  cuisine: string | null;
  lat: number;
  lng: number;
}
