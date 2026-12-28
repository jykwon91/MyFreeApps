/** A paragraph of text the form draws between fields; the words are the form's own, so they wrap the same. */
export interface FormSkeletonParagraph {
  paragraph: string;
  /** Pulled up against the field above it, as a form does for a note that belongs to that field. */
  tight?: boolean;
  /** The text size: muted notes are `sm` (the default), a line like an empty list's `md`, a heading `lg`. */
  size?: "sm" | "md" | "lg";
  /** Set for a heading. */
  weight?: "600";
}
