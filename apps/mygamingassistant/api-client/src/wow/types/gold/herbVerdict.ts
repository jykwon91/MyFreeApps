/** Whether a herb is worth the trip, from auction prices alone: priced high enough, cheap, or nobody is selling it. */
export const HERB_VERDICT = { worth: "worth", cheap: "cheap", unpriced: "unpriced" } as const;
export type HerbVerdict = (typeof HERB_VERDICT)[keyof typeof HERB_VERDICT];
