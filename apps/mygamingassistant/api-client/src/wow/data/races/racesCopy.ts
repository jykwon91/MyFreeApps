import { RACES_TEXT, RACIAL_STATUS } from "./racesConfig";
import { PROVENANCE } from "../../types/provenance/provenance";
import type { NoteSegment } from "../../types/shared/noteSegment";
import type { RacialStatus } from "../../types/races/racialStatus";
import { CLASSIC_TAG } from "../provenance/provenanceTags";

/** The words the Races pages show, on the website and the phone (see also `RACES_TEXT` and the labels in `racesConfig`). */
export const RACES_COPY = {
  title: "Races",
  documentTitle: "Races · WoW Forever",
  raceTitle: (name: string) => `Races: ${name}`,
  subtitle: "Each race's faction, starting zone, classes and racial traits, and what Forever changed from Classic.",
  loadError: "Couldn't load the races.",
  loading: "Loading races",
  classes: "Classes",
  racialsOf: (name: string) => `${name} racials`,
  faction: "Faction",
  racialStatus: "Racial status",
  onlyChanged: "Only changed",
  canBeA: "Can be a",
  anyClass: "Any class",
  resetFilters: "Reset filters",
  raceCount: (count: number) => (count === 1 ? "1 race" : `${count} races`),
  racialCount: (count: number) => (count === 1 ? "1 racial" : `${count} racials`),
  startsIn: "Starts in",
  wasName: (name: string) => `Was: ${name}`,
  removedHeading: (count: number) => `Removed in Forever (${count}):`,
  otherClasses: "Other classes",
  noteTitle: "Where this comes from",
} as const;

/** Each racial status in a race row's summary: counted ("2 changed"; same-as-Classic ones aren't) and heading names. */
export const RACIAL_SUMMARY_COPY: Readonly<Record<RacialStatus, { count: string | null; heading: string }>> = {
  [RACIAL_STATUS.changed]: { count: "changed", heading: "Changed" },
  [RACIAL_STATUS.new]: { count: "new", heading: "New" },
  [RACIAL_STATUS.removed]: { count: "removed", heading: "Removed" },
  [RACIAL_STATUS.unchanged]: { count: null, heading: "Same as Classic" },
};

export const RACES_NOTE_PARAGRAPHS: readonly (readonly NoteSegment[])[] = [
  [
    "Races, their classes and every racial's name and text are read from the Forever game files ",
    { provenance: PROVENANCE.client },
    ". Each racial is compared with the same racial in the Classic Era game files: “New in Forever”, “Changed in Forever” (both texts side by side), “Same as Classic” or “Removed in Forever”.",
  ],
  [
    "Classic texts and Classic starting zones are Classic data ",
    CLASSIC_TAG,
    ". The Skyborne races aren't in Classic, so where they start is marked ",
    { provenance: PROVENANCE.unconfirmed },
    ".",
  ],
  [RACES_TEXT.unknownValue],
];
