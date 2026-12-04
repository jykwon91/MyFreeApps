import type { TalentClassData } from "./talentClassData";

/** A class's talent data while it loads. */
export type TalentClassState =
  | { status: "loading" }
  | { status: "error"; retry: () => void; retrying: boolean }
  | { status: "ready"; data: TalentClassData };
