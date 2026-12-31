/** A place found on OpenStreetMap. Not saved until the owner confirms it. */
export interface PlaceCandidate {
  provider: string;
  provider_ref: string;
  name: string;
  address: string | null;
  cuisine: string | null;
  lat: number;
  lng: number;
}
