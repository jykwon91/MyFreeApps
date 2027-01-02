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
  /** Both or neither: an OpenStreetMap place always has them; a place typed in has none (the phone never attaches its own position). */
  lat: number | null;
  lng: number | null;
}
