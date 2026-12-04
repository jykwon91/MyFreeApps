import type { ClassResource } from "../../types/classes/classDetail";

/** The words the Classes pages show, on the website and the phone. */
export const CLASSES_COPY = {
  title: "Classes",
  documentTitle: "Classes · WoW Forever",
  indexSubtitle: "Pick a class to see its races, spellbook, talents, macros and what Forever changed.",
  allClassesLabel: "All classes",
  pickSubtitle: "Pick a class.",
  pickPrompt: "Pick a class to get started.",
  unknownClass: (name: string) => `There's no class called "${name}".`,
  classSubtitle: "Races, proficiencies, spellbook, talents, macros and what Forever changed.",
  playableRaces: "Playable races",
  proficiencies: "Proficiencies",
  armor: "Armor",
  weapons: "Weapons",
  noWeapons: "None",
  shield: "Shield",
  dualWield: "Dual wield",
  trainsAt: (level: number) => `(trains at level ${level})`,
  changedVsClassic: "Changed vs Classic",
  changedTalents: "Talents",
  changedSpells: "Class spells",
  changedCount: (count: number, heading: string) => `${count} changed ${heading.toLowerCase()}`,
  noChanges: "None found.",
  seeAll: (count: number) => `See all ${count} →`,
  seeAllInChanges: "See all in Changes →",
  toolsFor: (name: string) => `Tools for ${name}`,
  pagesOf: (name: string) => `${name} pages`,
  spellbook: (name: string) => `${name} spellbook`,
  spellbookDescription: "All spells and ranks",
  talents: (name: string) => `${name} talents`,
  talentsDescription: "Plan a build, share a link",
  macros: "Macros",
  macrosDescription: (name: string) => `Hover-cast and other macros for ${name}`,
  downrank: "Downrank calculator",
  downrankDescription: "Best rank per mana at your level",
  trainers: "Find class trainers",
  trainersDescription: (name: string) => `Search "${name.toLowerCase()} trainer" on the World Map`,
  spellChanges: "Spell changes vs Classic",
  spellChangesDescription: "Spells Forever added or changed",
  talentChanges: "Talent changes vs Classic",
  talentChangesDescription: "Talents Forever added or changed",
} as const;

export const CLASS_ROLE_COPY = { healer: "Healer", tank: "Tank", damage: "DPS" } as const;

export const CLASS_RESOURCE_LABEL: Readonly<Record<ClassResource, string>> = {
  mana: "Mana",
  rage: "Rage",
  energy: "Energy",
};
