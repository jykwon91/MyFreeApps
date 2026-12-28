/** A paragraph of muted text the form draws between fields; the words are the form's own, so they wrap the same. */
export interface FormSkeletonParagraph {
  paragraph: string;
  /** Pulled up against the field above it, as a form does for a note that belongs to that field. */
  tight?: boolean;
}
