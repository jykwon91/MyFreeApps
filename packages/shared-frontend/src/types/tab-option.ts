export interface TabOption<T extends string> {
  value: T;
  label: string;
  /** A count or short status shown after the label in its own element (styled by Tabs' `badgeClassName`). */
  badge?: string;
  /** Words read after the badge by screen readers only (e.g. "open" for "Groceries 4 open"). */
  badgeContext?: string;
  disabled?: boolean;
  testId?: string;
}
