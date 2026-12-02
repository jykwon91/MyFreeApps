import type { LegalDocumentId } from "./legal-document-id";

/** Where a link in a legal document goes. */
export type LegalLinkTarget =
  /** A site that isn't ours; opens outside the app. */
  | { kind: "external"; url: string }
  /** Another legal document of the same app, optionally at one of its sections. */
  | { kind: "document"; documentId: LegalDocumentId; anchor?: string }
  /** A page that exists only on the website, such as a public sign-up form. A phone app shows it as plain text. */
  | { kind: "page"; path: string };
