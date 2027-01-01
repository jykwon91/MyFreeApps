import type { RaidPrepKey } from "@mygamingassistant/api-client/wow/types/raidPrep/raidPrepKey";
import { SegmentedControl } from "@platform/mobile";
import { RAID_PREP_RAIDS } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepRaids";
import { RAID_PREP_MESSAGES } from "../../../constants/wowRaidPrep";

const SEGMENTS = RAID_PREP_RAIDS.map((raid) => ({ value: raid.key, label: RAID_PREP_MESSAGES.raidOption(raid.name, raid.size) }));

/** The raids the phone has, smallest group first. Radios: one is the raid every part of the screen is about. They stack at a large text size. */
export default function RaidPicker({ raid, onPick }: { raid: RaidPrepKey; onPick: (raid: RaidPrepKey) => void }) {
  return <SegmentedControl accessibilityLabel={RAID_PREP_MESSAGES.raidLabel} onChange={onPick} role="radio" segments={SEGMENTS} value={raid} />;
}
