/** The uploaded files' contents, kept on this device only. */
import { createStoredListeners } from "../platform/createStoredListeners";
import { createStoredValue } from "../platform/createStoredValue";
import { parseStoredBags } from "./parseStoredBags";
import type { AdvisorUploads } from "../../types/advisor/advisorUploads";

export const ADVISOR_UPLOADS_KEY = "mga.wowForever.advisor.uploads.v1";

export const NO_UPLOADS: AdvisorUploads = { bags: {}, log: null };

export function parseUploads(raw: unknown): AdvisorUploads | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { bags, log } = raw as Partial<AdvisorUploads>;
  if (typeof bags !== "object" || bags === null || log === undefined) return null;
  return { bags: parseStoredBags(bags), log };
}

export const uploadsValue = createStoredValue(ADVISOR_UPLOADS_KEY, parseUploads, NO_UPLOADS);
export const uploadsListeners = createStoredListeners([ADVISOR_UPLOADS_KEY]);
