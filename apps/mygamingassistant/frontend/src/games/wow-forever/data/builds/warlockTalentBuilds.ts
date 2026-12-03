import type { TalentBuildPreset } from "@/games/wow-forever/types/builds/talentBuildPreset";

/** The published guide linked where we don't suggest a build of our own. */
export const WARLOCK_DAMAGE_GUIDE = {
  title: "Warcraft Tavern: WoW Forever Warlock guide",
  url: "https://www.warcrafttavern.com/forever/guides/warlock/",
  checked: "2 December 2026",
} as const;

/**
 * Our suggestions from the Forever talent text — untested in game.
 * `wowBuildsTalentPlan.test.ts` fails when a tree change makes one illegal.
 */
export const WARLOCK_TALENT_BUILDS: readonly TalentBuildPreset[] = [
  {
    classId: "warlock",
    playstyleId: "survive",
    title: "Survive: 10 Affliction / 31 Demonology / 10 Destruction",
    note: "Sacrifice the Felhunter for its health regeneration, then summon the Voidwalker for Soul Link. Whether those two stack isn't verified.",
    steps: [
      ["Demonic Embrace", 5],
      ["Bane", 5],
      ["Molten Skin", 5],
      ["Demonic Aegis", 2],
      ["Fel Vitality", 3],
      ["Improved Voidwalker", 3],
      ["Demonic Sacrifice", 1],
      ["Master Summoner", 2],
      ["Fel Domination", 1],
      ["Unholy Power", 3],
      ["Soul Link", 1],
      ["Demonic Knowledge", 3],
      ["Unholy Power", 1],
      ["Master Demonologist", 5],
      ["Demonic Pact", 1],
      ["Suppression", 5],
      ["Improved Drains", 3],
      ["Soul Harvest", 2],
    ],
  },
  {
    classId: "warlock",
    playstyleId: "drain",
    title: "Drain tank: 31 Affliction / 10 Demonology / 10 Destruction",
    note: "Corruption and your drains do the work; Demonic Embrace and Molten Skin keep you standing.",
    steps: [
      ["Improved Corruption", 5],
      ["Improved Drains", 3],
      ["Soul Harvest", 2],
      ["Fel Concentration", 3],
      ["Improved Bane of Agony", 2],
      ["Nightfall", 2],
      ["Malevolence", 5],
      ["Siphon Life", 1],
      ["Soul Siphon", 2],
      ["Shadow Mastery", 5],
      ["Wrack", 1],
      ["Demonic Embrace", 5],
      ["Demonic Aegis", 2],
      ["Fel Vitality", 3],
      ["Bane", 5],
      ["Molten Skin", 5],
    ],
  },
  {
    classId: "warlock",
    playstyleId: "pvp",
    title: "PvP: 16 Affliction / 25 Demonology / 10 Destruction",
    note: "Soul Link and Molten Skin to survive being focused, Curse of Exhaustion to keep players away, a quicker Spell Lock from your Felhunter.",
    steps: [
      ["Demonic Embrace", 5],
      ["Bane", 5],
      ["Molten Skin", 5],
      ["Demonic Aegis", 2],
      ["Fel Vitality", 3],
      ["Demonic Energies", 2],
      ["Demonic Sacrifice", 1],
      ["Master Summoner", 2],
      ["Fel Domination", 1],
      ["Unholy Power", 4],
      ["Soul Link", 1],
      ["Improved Felhunter", 3],
      ["Demonic Knowledge", 1],
      ["Suppression", 5],
      ["Improved Drains", 3],
      ["Soul Harvest", 2],
      ["Amplify Curse", 1],
      ["Fel Concentration", 3],
      ["Improved Bane of Agony", 1],
      ["Curse of Exhaustion", 1],
    ],
  },
];
