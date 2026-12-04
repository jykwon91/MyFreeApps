/** A line of a racial's text; `label` names the classes it's for, or null when it's the only version. */
export interface RacialTextLine {
  key: string;
  label: string | null;
  text: string;
}
