export interface TabOption<T extends string> {
  value: T;
  label: string;
  /** A count or short status shown after the label in its own element (styled by Tabs' `badgeClassName`). */
  badge?: string;
  disabled?: boolean;
  testId?: string;
}
