import { OUTBOX_STATUS } from "@platform/core/constants/outbox";
import type { NewOutboxRow } from "@platform/core/types/outbox/new-outbox-row";
import type { OutboxRow } from "@platform/core/types/outbox/outbox-row";
import { DISH_OUTBOX_KIND, PHOTO_OUTBOX_KIND, PLACE_OUTBOX_KIND, VISIT_OUTBOX_KIND } from "../constants/outbox";
import type { DishOutboxPayload } from "../types/outbox/dish-outbox-payload";
import type { PhotoOutboxPayload } from "../types/outbox/photo-outbox-payload";
import type { PlannedOutboxRow } from "../types/outbox/planned-outbox-row";
import type { VisitRecipe } from "../types/outbox/visit-recipe";
import type { VisitSubmission } from "../types/outbox/visit-submission";
import type { PlaceCreateRequest } from "../types/place/place-create-request";
import { isDishFields, isPlaceRequest, isVisitRecipe } from "./outboxPayloadGuards";
import { isRecord } from "@platform/core/utils/isRecord";

function queuedRow(submission: VisitSubmission, kind: string, clientId: string, payload: unknown, fileUri: string | null): NewOutboxRow {
  return {
    client_id: clientId,
    account_id: submission.account,
    kind,
    payload,
    file_uri: fileUri,
    depends_on: null,
    captured_at: submission.captured_at,
    attempts: 0,
    next_attempt_at: 0,
    status: OUTBOX_STATUS.QUEUED,
  };
}

/** How the rows of a visit find the visit again: where its place is, and its own fields. */
export function recipeOf(submission: VisitSubmission): VisitRecipe {
  const { place } = submission;
  return {
    place: place.kind === "server" ? { kind: "server", place_id: place.place_id } : { kind: "queued", place: place.request },
    visit: submission.visit,
  };
}

/**
 * The rows one Save puts in the outbox, in the order to store them: the place (when it is new), the visit, then its dishes
 * and photos. Each names the row it waits for by client_id (the visit waits for a new place; a dish or photo for the
 * visit), which the store turns into an id as it stores them, so a photo is never sent before its visit.
 */
export function planVisitRows(submission: VisitSubmission): PlannedOutboxRow[] {
  const recipe = recipeOf(submission);
  const visitId = submission.visit.client_id;
  const rows: PlannedOutboxRow[] = [];
  let placeId: string | null = null;
  if (submission.place.kind === "new") {
    placeId = submission.place.request.client_id;
    rows.push({ row: queuedRow(submission, PLACE_OUTBOX_KIND, placeId, submission.place.request, null), depends_on_client_id: null });
  }
  rows.push({ row: queuedRow(submission, VISIT_OUTBOX_KIND, visitId, recipe, null), depends_on_client_id: placeId });
  for (const dish of submission.dishes) {
    const payload: DishOutboxPayload = { recipe, dish };
    rows.push({ row: queuedRow(submission, DISH_OUTBOX_KIND, dish.client_id, payload, null), depends_on_client_id: visitId });
  }
  for (const photo of submission.photos) {
    const payload: PhotoOutboxPayload = { recipe, taken_at: photo.taken_at };
    rows.push({ row: queuedRow(submission, PHOTO_OUTBOX_KIND, photo.client_id, payload, photo.file_uri), depends_on_client_id: visitId });
  }
  return rows;
}

/**
 * The planned rows that are not stored yet. A second visit at a place still waiting to be sent plans that place's row
 * again: it is already there, and the new visit waits for the stored one.
 */
export function rowsNotStored(planned: readonly PlannedOutboxRow[], storedIds: ReadonlyMap<string, number>): PlannedOutboxRow[] {
  return planned.filter((entry) => !storedIds.has(entry.row.client_id));
}

/** The row with the id of the row it waits for, once that one is stored. */
export function withDependency(planned: PlannedOutboxRow, idByClientId: ReadonlyMap<string, number>): NewOutboxRow {
  const { depends_on_client_id: parent } = planned;
  if (parent === null) return planned.row;
  const parentId = idByClientId.get(parent);
  if (parentId === undefined) throw new Error("A row's dependency is stored after it");
  return { ...planned.row, depends_on: parentId };
}

/** The client_id of the visit a dish or photo row belongs to, or null for a row that is neither. */
export function visitClientIdOf(row: OutboxRow): string | null {
  const payload = dishPayloadOf(row) ?? photoPayloadOf(row);
  return payload === null ? null : payload.recipe.visit.client_id;
}

/** A place row's request, or null for a row that isn't one. */
export function placePayloadOf(row: OutboxRow): PlaceCreateRequest | null {
  return row.kind === PLACE_OUTBOX_KIND && isPlaceRequest(row.payload) ? row.payload : null;
}

export function visitPayloadOf(row: OutboxRow): VisitRecipe | null {
  return row.kind === VISIT_OUTBOX_KIND && isVisitRecipe(row.payload) ? row.payload : null;
}

export function dishPayloadOf(row: OutboxRow): DishOutboxPayload | null {
  if (row.kind !== DISH_OUTBOX_KIND || !isRecord(row.payload)) return null;
  const { recipe, dish } = row.payload;
  return isVisitRecipe(recipe) && isDishFields(dish) ? { recipe, dish } : null;
}

/** A photo row's payload and file, or null for a row that isn't one or has lost its file. */
export function photoPayloadOf(row: OutboxRow): (PhotoOutboxPayload & { file_uri: string }) | null {
  if (row.kind !== PHOTO_OUTBOX_KIND || row.file_uri === null || !isRecord(row.payload)) return null;
  const { recipe, taken_at: takenAt } = row.payload;
  if (!isVisitRecipe(recipe) || (takenAt !== null && typeof takenAt !== "string")) return null;
  return { recipe, taken_at: takenAt, file_uri: row.file_uri };
}
