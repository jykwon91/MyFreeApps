import {
  CHART_CHAR_WIDTH_RATIO,
  CHART_LABEL_DIGIT_WIDTH_RATIO,
  CHART_LABEL_LETTER_WIDTH_RATIO,
  CHART_LABEL_LINE_HEIGHT_RATIO,
  CHART_LABEL_ROW_HEIGHT,
  CHART_LABEL_SPACE_WIDTH_RATIO,
  CHART_Y_AXIS_PADDING,
  CHART_Y_AXIS_WIDTH,
} from "../constants/groupedBarChart";

function textWidth(text: string, fontSize: number, fontScale: number): number {
  return text.length * fontSize * fontScale * CHART_CHAR_WIDTH_RATIO;
}

function labelCharRatio(char: string): number {
  if (/\d/.test(char)) return CHART_LABEL_DIGIT_WIDTH_RATIO;
  if (/\s/.test(char)) return CHART_LABEL_SPACE_WIDTH_RATIO;
  return CHART_LABEL_LETTER_WIDTH_RATIO;
}

function labelTextWidth(text: string, fontSize: number, fontScale: number): number {
  const ratios = Array.from(text, labelCharRatio);
  return ratios.reduce((sum, ratio) => sum + ratio, 0) * fontSize * fontScale;
}

/** Wide enough for the longest side-axis label at the phone's text size, never narrower than the normal-size axis. */
export function yAxisWidth(widestLabel: string, fontSize: number, fontScale: number): number {
  return Math.max(CHART_Y_AXIS_WIDTH, Math.ceil(textWidth(widestLabel, fontSize, fontScale) + CHART_Y_AXIS_PADDING));
}

/** Tall enough for one line of label text at the phone's text size. */
export function labelRowHeight(fontSize: number, fontScale: number): number {
  return Math.max(CHART_LABEL_ROW_HEIGHT, Math.ceil(fontSize * fontScale * CHART_LABEL_LINE_HEIGHT_RATIO));
}

/** Which groups show a label, and how many slots wide each one is. */
export interface LabelPlan {
  /** False when every label fits its own slot: they are drawn centred at their natural width, as ever. */
  isThinned: boolean;
  /** Group index to the number of slots its label may use, running left from the right edge of its own slot. */
  slots: ReadonlyMap<number, number>;
}

/**
 * Which groups keep their label. When the labels don't fit their slots, every Nth one
 * is shown whole, counting back from the LAST group so the newest months always keep
 * theirs and the oldest are the ones left bare. A label stands for the N slots ending at
 * its own, so none overlaps another. The last group always shows one: when even N slots
 * don't fit before the bars begin (huge text on a narrow screen), it gets every slot
 * there is and is cut short as a last resort, rather than nothing showing.
 */
export function planLabels(labels: readonly string[], slotWidth: number, fontSize: number, fontScale: number): LabelPlan {
  const widest = Math.max(0, ...labels.map((label) => labelTextWidth(label, fontSize, fontScale)));
  const step = slotWidth > 0 ? Math.max(1, Math.ceil(widest / slotWidth)) : 1;
  const last = labels.length - 1;
  if (step === 1) return { isThinned: false, slots: new Map(labels.map((_, index) => [index, 1])) };
  const slots = new Map<number, number>();
  for (let index = last; index >= 0; index -= step) {
    const room = index + 1;
    if (room >= step) slots.set(index, step);
    else if (index === last) slots.set(index, room);
  }
  return { isThinned: true, slots };
}
