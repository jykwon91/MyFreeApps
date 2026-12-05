import { SPELL_PLACEHOLDER } from "./macroTemplates";
import { TAG_MAX_MOBS } from "./tagMacro";
import { MACRO_MAX_LENGTH } from "./macroMaxLength";

/** The words the Macros page shows, on the website and the phone. */
export const MACROS_COPY = {
  title: "Macros",
  subtitle: "Hover-cast and other macros to paste into the in-game macro window, for every class. No addon needed.",
  /** The website ends this with the Unconfirmed tag. */
  infoAlert: (clientBuild: string) =>
    `Spell and item names are checked against the Forever client files (build ${clientBuild}). Forever runs modern WoW’s interface, so hover-cast macros and #showtooltip should work, but the game can’t be run here, so no macro has been tested in game. Syntax Forever may not support is tagged`,
  tagJumpLink: "Tag a mob first: paste its name, get a macro",
  howToHeading: "How to make a macro",
  tipsHeading: "Good to know",
  hoverHeading: "Hover-cast macros (mouseover)",
  hoverIntro: "A hover-cast macro casts on whoever your mouse is over, without changing your target.",
  builderHeading: "Make your own, for any class",
  builderSpellLabel: "Your spell name",
  builderSpellPlaceholder: "e.g. Flash Heal",
  builderSpellHint: `Leave it empty to copy with “${SPELL_PLACEHOLDER}”, then type the spell in the game.`,
  tagHeading: "Tag a mob first",
  tagIntro:
    "Paste a rare's or quest mob's name and press the macro the moment it appears: it targets the mob and hits it before anyone else can.",
  tagNamesLabel: `Mob name (one per line, up to ${TAG_MAX_MOBS})`,
  tagNamesPlaceholder: "e.g. Lord Gregor Lescovar",
  tagNamesHint: "Spell it exactly as the game does: the macro only finds a mob with exactly this name.",
  tagSpellLabel: "Spell to tag with",
  tagSkullLabel: "Put a skull on it too (may only work in a group)",
  tagMacroTitle: "Tag macro",
  tooLong: (length: number) => `Too long for one macro (${length} of ${MACRO_MAX_LENGTH} characters). Remove a name, or the skull.`,
  /** The Copy button's name for a screen reader, where a page has many of them. */
  copyName: (title: string) => `Copy macro: ${title}`,
  copied: (title: string) => `Copied "${title}"`,
  classListHeading: "Ready-made macros by class",
  classListIntro: "Copy, paste, done. Each class’s hover-cast macros come first.",
  classLabel: "Class",
  allClasses: "All classes",
  characterCount: (length: number) => `${length} of ${MACRO_MAX_LENGTH} characters`,
  namesChecked: (names: readonly string[]) => `Names checked against the Forever client: ${names.join(", ")}`,
  namesMissing: (names: readonly string[]) => `Not found in the Forever client: ${names.join(", ")}`,
  /** The phone's shorter forms of the two lines above, for a narrow card. */
  phoneCharacterCount: (length: number, areNamesChecked: boolean) =>
    `${length} / ${MACRO_MAX_LENGTH} characters${areNamesChecked ? " · names checked" : ""}`,
  phoneNamesMissing: (names: readonly string[]) => `Not in the game files: ${names.join(", ")}`,
} as const;
