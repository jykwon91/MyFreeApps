export interface PersonLinkProps {
  label: string;
  /** Where the link goes, or null when the value isn't safe to open: it then shows as plain text. */
  url: string | null;
  hint: string;
  /** What to show instead of `label` when there's no link, so the raw value is still readable. Defaults to `label`. */
  plainLabel?: string;
  /** What a screen reader says in place of `label`, when it needs to say whose link this is. */
  accessibilityLabel?: string;
}
