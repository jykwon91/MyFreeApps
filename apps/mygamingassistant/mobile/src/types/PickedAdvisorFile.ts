/** The part of a picked document the Advisor reads. */
export interface PickedAdvisorFile {
  uri: string;
  name: string;
  /** What the picker says; the file's own size is checked too. */
  size?: number;
  lastModified: number;
}
