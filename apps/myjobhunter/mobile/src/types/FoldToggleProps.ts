export interface FoldToggleProps {
  /** What the control says, to the eye and to a screen reader. */
  label: string;
  /** What pressing it does, for a screen reader. */
  hint: string;
  isOpen: boolean;
  onToggle: () => void;
  /** Set in the heading's weight and colour, for a toggle that is a section's title rather than a note beneath it. */
  isTitle?: boolean;
}
