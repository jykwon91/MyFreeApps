import { SKILL_COLOR, type SkillColor } from "@mygamingassistant/api-client/wow/types/gathering/skillColor";
import { TONE_NAME, type ToneName } from "@mygamingassistant/api-client/wow/types/shared/toneName";

/** The tone each node colour is drawn in. The colour's word is always printed too. */
export const SKILL_COLOR_TONE: Readonly<Record<SkillColor, ToneName>> = {
  [SKILL_COLOR.red]: TONE_NAME.danger,
  [SKILL_COLOR.orange]: TONE_NAME.warning,
  [SKILL_COLOR.yellow]: TONE_NAME.caution,
  [SKILL_COLOR.green]: TONE_NAME.success,
  [SKILL_COLOR.grey]: TONE_NAME.muted,
};

export const GATHERING_ICON_SIZE = 24;
export const GATHERING_SMALL_ICON_SIZE = 16;
export const GATHERING_SWATCH_SIZE = 10;
/** Rows the loading outline draws for the zone list. */
export const GATHERING_SKELETON_ZONES = 3;

export const GATHERING_TEST_IDS = {
  guide: "wow-gathering",
  skeleton: "wow-gathering-skeleton",
  zoneSkeleton: "wow-gathering-zone-skeleton",
  directionsSkeleton: "wow-gathering-directions-skeleton",
  now: "wow-gathering-now",
  skinNow: "wow-gathering-skin-now",
  capped: "wow-gathering-capped",
  zone: "wow-gathering-zone",
  band: "wow-gathering-band",
  nodeTable: "wow-gathering-node-table",
  crafts: "wow-gathering-crafts",
  leather: "wow-gathering-leather",
} as const;

export const GATHERING_MESSAGES = {
  skillLabel: "Your skill",
  loading: "Loading where to gather",
  loadFailed: (verb: string) => `Couldn't load where to ${verb}.`,
  retry: "Try again",
  retrying: "Trying again",
  nowTitle: (verb: string) => `What can I ${verb} right now?`,
  routeTitle: "Leveling route",
  referenceTitle: "Reference",
  whereToGo: "Where to go",
  noZones: "No zone on your side has enough of these to be worth the trip.",
  noSkinZones: "No zone on your side has enough beasts in this level range: try a level or two lower.",
  nothingWorth: (verb: string) => `Nothing gives skill to ${verb} at your skill: everything you can reach is green or gray.`,
  nextUnlock: "Next unlock:",
  rare: "rare",
  youAreHere: "You are here",
  bandTitle: (range: string) => `Skill ${range}`,
  milestone: "Milestone",
  smeltTitle: "Smelting and camp items",
  campItems: "Camp items",
  nodeTableTitle: (nodeLabel: string) => `Every ${nodeLabel.toLowerCase()} and its skill`,
  leatherTitle: "Leather by beast level",
  leatherSummary: "What each beast level skins into and the skill it takes.",
  yourRange: "your range",
  tooHard: (harder: number, total: number, skill: number) => `${harder} of ${total} spawns here need more skill than ${skill}.`,
  spawnLine: (count: number, skill: number, place: string) => `${count} spawn points at skill ${skill}, most near ${place}`,
  needs: (skill: number) => `needs ${skill}`,
  skinZoneBeasts: (spawns: number) => `${spawns} beasts in your range`,
  skinMobLine: (spawns: number, place: string) => `${spawns} spawns, most near ${place}`,
  theySkinInto: "They skin into",
  learnAt: (skill: number) => `learn at ${skill}`,
  at: (focus: string) => `at a ${focus}`,
  atSkill: (skill: number) => `at ${skill}`,
  orangeNote: "Orange (the skill it needs):",
  easierColorsNote: "Yellow, green and gray:",
  sourceUnknown: "Source unknown",
  inAll: (count: number) => `${count} in all`,
  smeltReagent: (count: number, name: string) => `${count} × ${name}`,
} as const;
