import { RAID_PREP_PROOF as PROOF } from "./raidPrepProofTags";
import type { RaidPrepRaid } from "../../types/raidPrep/raidPrepRaid";

export const RAID_PREP_SOURCES = [
  {
    label: "Blizzard: raid sizes, locations and attunement",
    url: "https://news.blizzard.com/en-us/article/24303009/world-of-warcraft-forever-raid-overviewlocations-raid-sizes-and-attunement",
  },
  { label: "Blizzard: raids now live", url: "https://news.blizzard.com/en-us/article/24320506/world-of-warcraft-forever-raids-now-live" },
] as const;

export const RAID_RESET_NOTE = "Raids opened 9 December 2026 and reset weekly (Americas: Tuesday 7:00 AM PST; Europe: Wednesday 5:00 CET).";

/** The open raids, smallest first: the order to work through them. */
export const RAID_PREP_RAIDS: readonly RaidPrepRaid[] = [
  {
    key: "barrow_deeps",
    name: "Barrow Deeps",
    size: 10,
    bosses: 8,
    summary: { text: "10 players, 8 bosses, level 60, in Mount Hyjal.", proof: PROOF.announced },
    entrance: {
      text: "Entrances reached from Mount Hyjal, Winterspring and Blackmaw Hold.",
      proof: PROOF.announced,
    },
    entry: { text: "Blizzard announced no attunement or key.", proof: PROOF.notAnnounced },
    attunement: false,
    resistance: { text: "Blizzard names no resistance requirement, and boss damage types aren't published.", proof: PROOF.notAnnounced },
    resistStat: null,
  },
  {
    key: "hyjal_summit",
    name: "Hyjal Summit",
    size: 20,
    bosses: 13,
    summary: { text: "20 players, 13 bosses, level 60, at the top of Mount Hyjal.", proof: PROOF.announced },
    entrance: { text: "At the summit of Mount Hyjal, near Nordrassil.", proof: PROOF.announced },
    entry: { text: "Blizzard announced no attunement or key.", proof: PROOF.notAnnounced },
    attunement: false,
    resistance: { text: "Blizzard names no resistance requirement, and boss damage types aren't published.", proof: PROOF.notAnnounced },
    resistStat: null,
  },
  {
    key: "onyxia",
    name: "Onyxia's Lair",
    size: 40,
    bosses: 1,
    summary: { text: "40 players, one boss in three phases, level 60.", proof: PROOF.announced },
    entrance: { text: "The Wyrmbog, southern Dustwallow Marsh.", proof: PROOF.announced },
    entry: { text: "Every raider needs the Drakefire Amulet in their bags (it doesn't have to be worn).", proof: PROOF.announced },
    attunement: true,
    resistance: { text: "Blizzard: build fire resistance before going in. No number is given.", proof: PROOF.announced },
    resistStat: "fire_resistance",
  },
];
