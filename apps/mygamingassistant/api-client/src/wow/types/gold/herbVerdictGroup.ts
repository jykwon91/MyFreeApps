/** One sentence of the herb verdict: words, the herbs it names, then what ends it ("Look for: " + Kingsblood, Liferoot + "."). */
export interface HerbVerdictGroup {
  lead: string;
  herbs: readonly string[];
  tail: string;
}
