import type { LegalInline } from "./legal-inline";

export type LegalBlock =
  /** A smaller heading inside a section. */
  | { type: "subheading"; text: string }
  | { type: "paragraph"; content: readonly LegalInline[]; tone?: "plain" | "aside" }
  | { type: "list"; items: readonly (readonly LegalInline[])[] };
