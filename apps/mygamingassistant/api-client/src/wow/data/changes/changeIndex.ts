import indexJson from "./index.json";
import type { ChangeIndex } from "../../types/changes/changeIndex";

/** The feed's index (small, in the page's chunk): builds, counts, gaps and each category's shards. */
export const CHANGE_INDEX: ChangeIndex = indexJson;
