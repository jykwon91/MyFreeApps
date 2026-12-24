/**
 * Where an import is: nothing chosen, a file chosen and waiting for the go-ahead (only when it replaces an earlier
 * import), being sent, or sent without an answer and kept so it can be sent again as it is.
 */
export type ConnectionsImportStep =
  | { kind: "idle" }
  | { kind: "ready"; name: string; sizeText: string }
  | { kind: "importing"; name: string }
  | { kind: "unsent"; name: string };
