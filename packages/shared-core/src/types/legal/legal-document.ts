import type { LegalSection } from "./legal-section";

/** A privacy policy or terms of service, as data, so the website and the phone app show the same words. */
export interface LegalDocument {
  title: string;
  /** The date the text last changed, as YYYY-MM-DD. */
  lastUpdated: string;
  sections: readonly LegalSection[];
}
