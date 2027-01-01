import type { PickTarget } from "../worldMap/trip";

/** What "Choose on map" says under its name for each end, in the words of the screen's pointer ("Click…" on the website, "Tap…" on a phone). */
export type PickPrompts = Readonly<Record<PickTarget, string>>;
