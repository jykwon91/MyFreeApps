import { ENTRY_TEXT_MAX_LENGTH } from "@myquicklist/api-client/constants/entryLimits";
import { ISO_TIMESTAMP_PATTERN, SHARED_CAPTURE_VERSION, SHARED_INBOX_ERROR, UUID_PATTERN } from "../../constants/sharedInbox";
import type { JsonFields } from "../../types/JsonFields";
import type { SharedCaptureParse } from "../../types/SharedCaptureParse";
import { stripControlCharacters } from "../../utils/stripControlCharacters";

function invalid(code: string): SharedCaptureParse {
  return { kind: "invalid", code };
}

function isFields(value: unknown): value is JsonFields {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseV1(fields: JsonFields): SharedCaptureParse {
  const { client_id: clientId, captured_at: capturedAt, ownerId, text } = fields;
  if (typeof clientId !== "string" || !UUID_PATTERN.test(clientId)) return invalid(SHARED_INBOX_ERROR.BAD_CLIENT_ID);
  if (typeof capturedAt !== "string" || !ISO_TIMESTAMP_PATTERN.test(capturedAt) || Number.isNaN(Date.parse(capturedAt))) {
    return invalid(SHARED_INBOX_ERROR.BAD_CAPTURED_AT);
  }
  if (typeof ownerId !== "string" || ownerId === "") return invalid(SHARED_INBOX_ERROR.BAD_OWNER_ID);
  if (typeof text !== "string") return invalid(SHARED_INBOX_ERROR.BAD_TEXT);
  // What the server sees is the stripped text. It counts code points; this counts UTF-16 units, which is never
  // fewer, so a note passing here passes there. (The extension must cap with text.utf16.count, not String.count.)
  const cleaned = stripControlCharacters(text);
  if (cleaned.length > ENTRY_TEXT_MAX_LENGTH) return invalid(SHARED_INBOX_ERROR.TOO_LONG);
  if (cleaned.trim() === "") return invalid(SHARED_INBOX_ERROR.EMPTY);
  return {
    kind: "ok",
    capture: {
      v: SHARED_CAPTURE_VERSION.V1,
      client_id: clientId.toLowerCase(),
      captured_at: new Date(capturedAt).toISOString(),
      ownerId,
      text: cleaned,
    },
  };
}

// One reader per version a shipped extension has written. Add one for a new version; never remove one.
const READERS: Readonly<Record<number, (fields: JsonFields) => SharedCaptureParse>> = {
  [SHARED_CAPTURE_VERSION.V1]: parseV1,
};

/**
 * Reads one drop box file. The container is shared with another process, so every field is checked here as if it
 * came off the network. Its answers carry codes, never the file's words.
 */
export function parseSharedCapture(raw: string): SharedCaptureParse {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return invalid(SHARED_INBOX_ERROR.UNREADABLE_JSON);
  }
  if (!isFields(value)) return invalid(SHARED_INBOX_ERROR.NOT_AN_OBJECT);
  const version = value.v;
  if (typeof version !== "number" || !Number.isInteger(version)) return invalid(SHARED_INBOX_ERROR.BAD_VERSION);
  const read = Object.hasOwn(READERS, version) ? READERS[version] : undefined;
  return read === undefined ? { kind: "unknown_version" } : read(value);
}
