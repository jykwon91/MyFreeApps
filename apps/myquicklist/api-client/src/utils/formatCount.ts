const COUNT_FORMAT = new Intl.NumberFormat("en-US");

/** 10000 -> "10,000". */
export function formatCount(value: number): string {
  return COUNT_FORMAT.format(value);
}
