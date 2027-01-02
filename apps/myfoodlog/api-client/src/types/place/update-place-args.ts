import type { PlaceUpdateRequest } from "./place-update-request";

export interface UpdatePlaceArgs {
  placeId: string;
  changes: PlaceUpdateRequest;
}
