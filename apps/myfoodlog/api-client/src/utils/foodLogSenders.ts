import { SEND_OUTCOME } from "@platform/core/constants/outbox";
import type { OutboxRow } from "@platform/core/types/outbox/outbox-row";
import type { OutboxSender } from "@platform/core/types/outbox/outbox-sender";
import type { SendOutcome } from "@platform/core/types/outbox/send-outcome";
import { apiErrorParts } from "@platform/core/utils/apiErrorParts";
import { failureOutcome } from "@platform/core/utils/failureOutcome";
import { outboxRetryAfterMs } from "@platform/core/utils/outboxRetryAfterMs";
import { DISH_OUTBOX_KIND, PHOTO_OUTBOX_KIND, PLACE_OUTBOX_KIND, VISIT_OUTBOX_KIND } from "../constants/outbox";
import { dishesApi } from "../store/dishesApi";
import { mediaApi } from "../store/mediaApi";
import { placesApi } from "../store/placesApi";
import { visitsApi } from "../store/visitsApi";
import type { FoodLogSenderDeps } from "../types/outbox/food-log-sender-deps";
import type { FoodLogSent } from "../types/outbox/food-log-sent";
import type { PlaceRef } from "../types/outbox/place-ref";
import type { VisitRecipe } from "../types/outbox/visit-recipe";
import { dishPayloadOf, photoPayloadOf, placePayloadOf, visitPayloadOf } from "./visitOutbox";

/**
 * One sender per row kind, for createOutboxDrainer. Each sends its row with the row's own client_id every time, so the
 * server keeps one thing however often it arrives, and maps what the server said to an outcome (failureOutcome): a
 * payload that isn't the kind's is refused for good. Nothing the owner wrote or where they were reaches a log.
 *
 * A dish or photo needs its visit's server id, and a visit its place's, which the server makes. The rows that are gone
 * from the outbox can't say, so each carries what its parents were (a recipe) and asks POST /places and POST /visits
 * again, which answer the first place or visit; the ids it got are remembered while the app runs, so that is one
 * request per parent, not one per row.
 */
export function createFoodLogSenders(deps: FoodLogSenderDeps): Record<string, OutboxSender<FoodLogSent>> {
  const { dispatch, now } = deps;
  const placeIds = new Map<string, string>();
  const visitIds = new Map<string, string>();

  async function placeIdOf(ref: PlaceRef): Promise<string> {
    if (ref.kind === "server") return ref.place_id;
    const known = placeIds.get(ref.place.client_id);
    if (known !== undefined) return known;
    const place = await dispatch(placesApi.endpoints.createPlace.initiate(ref.place)).unwrap();
    placeIds.set(ref.place.client_id, place.id);
    return place.id;
  }

  async function visitIdOf(recipe: VisitRecipe): Promise<string> {
    const known = visitIds.get(recipe.visit.client_id);
    if (known !== undefined) return known;
    const placeId = await placeIdOf(recipe.place);
    const visit = await dispatch(visitsApi.endpoints.createVisit.initiate({ ...recipe.visit, place_id: placeId })).unwrap();
    visitIds.set(recipe.visit.client_id, visit.id);
    return visit.id;
  }

  async function attempt(send: () => Promise<FoodLogSent | null>): Promise<SendOutcome<FoodLogSent>> {
    try {
      const sent = await send();
      return sent === null ? { kind: SEND_OUTCOME.POISON } : { kind: SEND_OUTCOME.SENT, result: sent };
    } catch (error) {
      const { status, retryAfter } = apiErrorParts(error);
      return failureOutcome(status, outboxRetryAfterMs(retryAfter, now()));
    }
  }

  return {
    [PLACE_OUTBOX_KIND]: (row: OutboxRow) =>
      attempt(async () => {
        const request = placePayloadOf(row);
        if (request === null) return null;
        const place = await dispatch(placesApi.endpoints.createPlace.initiate({ ...request, client_id: row.client_id })).unwrap();
        placeIds.set(row.client_id, place.id);
        return place;
      }),
    [VISIT_OUTBOX_KIND]: (row: OutboxRow) =>
      attempt(async () => {
        const recipe = visitPayloadOf(row);
        if (recipe === null) return null;
        const placeId = await placeIdOf(recipe.place);
        const visit = await dispatch(visitsApi.endpoints.createVisit.initiate({ ...recipe.visit, client_id: row.client_id, place_id: placeId })).unwrap();
        visitIds.set(row.client_id, visit.id);
        return visit;
      }),
    [DISH_OUTBOX_KIND]: (row: OutboxRow) =>
      attempt(async () => {
        const payload = dishPayloadOf(row);
        if (payload === null) return null;
        const visitId = await visitIdOf(payload.recipe);
        return dispatch(dishesApi.endpoints.createDish.initiate({ ...payload.dish, client_id: row.client_id, visit_id: visitId })).unwrap();
      }),
    [PHOTO_OUTBOX_KIND]: (row: OutboxRow) =>
      attempt(async () => {
        const payload = photoPayloadOf(row);
        if (payload === null) return null;
        const visitId = await visitIdOf(payload.recipe);
        const form = deps.photoForm(row.client_id, payload.file_uri, payload.taken_at);
        if (form === null) return null;
        return dispatch(mediaApi.endpoints.uploadVisitPhoto.initiate({ visitId, form })).unwrap();
      }),
  };
}
