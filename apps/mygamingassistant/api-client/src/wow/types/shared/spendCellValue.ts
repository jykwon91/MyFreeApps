/** A spend cell read as a slider by a screen reader: the rank in numbers and in words (the label never says it). */
export interface SpendCellValue {
  min: number;
  max: number;
  now: number;
  text: string;
}
