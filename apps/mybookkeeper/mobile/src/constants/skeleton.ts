/**
 * A placeholder for a label over a value, as `TransactionFact` and the Home totals draw one. Derived from font
 * metrics, not measured from a render: font sizes 14 + 16 and the 4 pt gap add to 34, and the rendered line
 * heights (no lineHeight is set) make it about 40 on iOS and about 44 on Android. Large text sizes grow it.
 */
export const SKELETON_FACT_HEIGHT = 40;

/** The label line and the row of options a paged choice field draws, in points before large text grows them. */
export const SKELETON_CHOICE_LABEL_HEIGHT = 20;
export const SKELETON_CHOICE_OPTIONS_HEIGHT = 48;
