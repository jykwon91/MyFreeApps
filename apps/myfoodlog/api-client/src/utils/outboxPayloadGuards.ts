import { isRecord } from "@platform/core/utils/isRecord";
import { REACTIONS } from "../constants/reactions";
import type { DishFields } from "../types/dish/dish-fields";
import type { PlaceCreateRequest } from "../types/place/place-create-request";
import type { PlaceRef } from "../types/outbox/place-ref";
import type { Reaction } from "../types/reaction";
import type { VisitRecipe } from "../types/outbox/visit-recipe";
import type { VisitFields } from "../types/visit/visit-fields";

const isText = (value: unknown): value is string => typeof value === "string";
const isTextOrNull = (value: unknown): value is string | null => value === null || typeof value === "string";
const isBooleanOrNull = (value: unknown): value is boolean | null => value === null || typeof value === "boolean";
const isReactionOrNull = (value: unknown): value is Reaction | null => value === null || (isText(value) && REACTIONS.some((reaction) => reaction === value));

/** Both numbers, or (for a place typed in) neither. */
function isPosition(provider: unknown, lat: unknown, lng: unknown): boolean {
  if (typeof lat === "number" && typeof lng === "number") return true;
  return provider === "manual" && lat === null && lng === null;
}

/**
 * What a row's payload must be to be sent: a row from a build with other shapes, or one a bug wrote, is refused for
 * good (poison) rather than sent as something the server would take for a different thing.
 */
export function isPlaceRequest(value: unknown): value is PlaceCreateRequest {
  return (
    isRecord(value) &&
    isText(value.client_id) &&
    (value.provider === "osm" || value.provider === "manual") &&
    isTextOrNull(value.provider_ref) &&
    isText(value.name) &&
    isTextOrNull(value.address) &&
    isTextOrNull(value.cuisine) &&
    isPosition(value.provider, value.lat, value.lng)
  );
}

export function isVisitFields(value: unknown): value is VisitFields {
  return (
    isRecord(value) &&
    isText(value.client_id) &&
    isText(value.visited_at) &&
    isText(value.local_tz) &&
    isTextOrNull(value.left_at) &&
    isReactionOrNull(value.reaction) &&
    isBooleanOrNull(value.would_return) &&
    isTextOrNull(value.notes)
  );
}

export function isDishFields(value: unknown): value is DishFields {
  return (
    isRecord(value) &&
    isText(value.client_id) &&
    isText(value.name) &&
    isReactionOrNull(value.reaction) &&
    isBooleanOrNull(value.order_again)
  );
}

function isPlaceRef(value: unknown): value is PlaceRef {
  if (!isRecord(value)) return false;
  if (value.kind === "server") return isText(value.place_id);
  return value.kind === "queued" && isPlaceRequest(value.place);
}

export function isVisitRecipe(value: unknown): value is VisitRecipe {
  return isRecord(value) && isPlaceRef(value.place) && isVisitFields(value.visit);
}
