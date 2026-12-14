/**
 * What MGA can tell about the character's items.
 * - `no-character`: nobody selected, so nothing is known.
 * - `other-class`: the page plans for a class other than the selected character's.
 * - `no-bags`: only the worn gear is known; no Syndicator file was added for this character.
 * - `ready`: worn gear and the saved bags, bank and mail.
 */
export type OwnedItemsState = "no-character" | "other-class" | "no-bags" | "ready";
