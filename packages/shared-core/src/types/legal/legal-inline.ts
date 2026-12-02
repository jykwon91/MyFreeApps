import type { LegalLinkTarget } from "./legal-link-target";

/** A run of text inside a paragraph or list item. A bare string is plain text. */
export type LegalInline =
  | string
  | { bold: string }
  | { code: string }
  | { link: LegalLinkTarget; text: string };
