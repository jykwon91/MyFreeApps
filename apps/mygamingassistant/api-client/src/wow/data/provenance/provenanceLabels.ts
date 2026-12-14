import { PROVENANCE, type Provenance } from "../../types/provenance/provenance";

/** The badge's words. Short, so a badge never wraps on a phone. */
export const PROVENANCE_LABEL: Readonly<Record<Provenance, string>> = {
  seen: "Seen in game",
  published: "Official",
  client: "Game files",
  classic: "Classic data",
  noSource: "No Forever source",
  advice: "Our advice",
  unconfirmed: "Unconfirmed",
};

/** What each badge means: its tap / hover explanation and the "How to read these tags" list. */
export const PROVENANCE_DESCRIPTION: Readonly<Record<Provenance, string>> = {
  seen: "We saw this ourselves in WoW Forever on the date shown.",
  published: "The WoW Forever team said this in patch notes or an official post.",
  client:
    "Read from WoW Forever's own game files. It's what the game ships with, but Blizzard can still change it on their servers.",
  classic: "True in Classic WoW. Forever often matches, but it may differ.",
  noSource:
    "No Forever source: Classic data. Forever's game files have no table for this and Blizzard's API hasn't been checked, so nothing confirms it. It may differ.",
  advice: "Our own advice, drawn from Classic raiding. It isn't a game fact and Forever can't confirm it.",
  unconfirmed: "Nobody has checked this in Forever yet. Treat it as a best guess.",
};

/** Most trusted first: the order the "How to read these tags" list uses. */
export const PROVENANCE_ORDER: readonly Provenance[] = [
  PROVENANCE.seen,
  PROVENANCE.published,
  PROVENANCE.client,
  PROVENANCE.classic,
  PROVENANCE.noSource,
  PROVENANCE.advice,
  PROVENANCE.unconfirmed,
];

/** The extra lines a badge can carry, so the same reason always reads the same. */
export const PROVENANCE_DETAIL = {
  betaReport: "Players reported this in the beta. It hasn't been checked since launch.",
  classicRoute: "This is the Classic route or spot.",
  classicRule: "This is the Classic rule.",
  liveTalents: "Read from Blizzard's Game Data API: the live game's talent trees and tooltips.",
  legacyFiles: "Read from the WoW Forever game files: the Legacy trees, talents, point cap, challenges and rank rewards.",
  classicTrainers: "Who teaches this rank is read from the Classic game data; Forever may move or add trainers.",
  noSourceUnchecked: "This was meant to say that Forever has no source for it, but the check behind that tag is missing, so it is shown as unconfirmed.",
  loginHelp: "Written by us from common player reports; not from Blizzard.",
  newRaceStart: "Classic has no such race and the game files don't say where it starts; this is the World Map's own note.",
} as const;

/** The "How to read these tags" note in every WoW Forever page's footer. */
export const PROVENANCE_GUIDE = {
  title: "How to read these tags",
  intro: "Facts on these pages carry a tag that says where they come from. Tap, hover or focus a tag to read what it means.",
  untagged: "In a list that tags its rows, a row with no tag has been checked against WoW Forever.",
} as const;

/**
 * Read after a badge's label by screen readers: the badge opens an explanation.
 * Visually hidden text, not an aria-label, so the badge never answers a form
 * field's label query ("Classic data" contains "Class").
 */
export const PROVENANCE_BADGE_HINT = ": what this means";
