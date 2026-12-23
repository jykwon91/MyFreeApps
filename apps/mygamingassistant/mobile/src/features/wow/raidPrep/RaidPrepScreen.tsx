import { RAID_PREP_COPY } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepCopy";
import { useGearData } from "@mygamingassistant/api-client/wow/hooks/useGearData";
import { usePreBisPlan } from "@mygamingassistant/api-client/wow/hooks/usePreBisPlan";
import { useRaidPrep } from "@mygamingassistant/api-client/wow/hooks/useRaidPrep";
import { SectionError } from "@platform/mobile";
import { WOW_MENU_ROUTE } from "../../../constants/wowMenu";
import { RAID_PREP_MESSAGES, RAID_PREP_TEST_IDS } from "../../../constants/wowRaidPrep";
import { useGearSettings } from "../../../hooks/useGearSettings";
import { useRaidPrepRaid } from "../../../hooks/useRaidPrepRaid";
import { useStackAnchor } from "../../../hooks/useStackAnchor";
import GearSettingsCard from "../gear/GearSettingsCard";
import PlainNote from "../shared/PlainNote";
import WowFormScroll from "../shared/WowFormScroll";
import RaidPicker from "./RaidPicker";
import RaidPrepChecklist from "./RaidPrepChecklist";
import RaidPrepSkeleton from "./RaidPrepSkeleton";
import RaidPrepSources from "./RaidPrepSources";

/**
 * The website's /wow-forever/raid-prep page: what to do before a raid, in order, for the chosen class, spec and faction (the settings the Pre-raid BiS plan
 * shares). The website shows the eight stages one under another; the phone opens one at a time. Barrow Deeps and Hyjal Summit; Onyxia's Lair, with its
 * attunement quests and resistance gear, is not on the phone yet.
 */
export default function RaidPrepScreen() {
  useStackAnchor(WOW_MENU_ROUTE);
  const [settings, update, characterDefault] = useGearSettings();
  const { raid, pick, note } = useRaidPrepRaid();
  const prep = useRaidPrep();
  const gear = useGearData();
  const plan = usePreBisPlan(gear, settings);
  return (
    <WowFormScroll testID={RAID_PREP_TEST_IDS.screen}>
      <RaidPicker onPick={pick} raid={raid.key} />
      {note ? <PlainNote testID={RAID_PREP_TEST_IDS.note} text={note} /> : null}
      <GearSettingsCard characterDefault={characterDefault} isPreRaid onChange={update} settings={settings} testID={RAID_PREP_TEST_IDS.settings} />
      {prep.status === "loading" ? <RaidPrepSkeleton /> : null}
      {prep.status === "error" ? (
        <SectionError isRetrying={prep.retrying} message={RAID_PREP_COPY.loadError} onRetry={prep.retry} retryingLabel={RAID_PREP_MESSAGES.retrying} retryLabel={RAID_PREP_MESSAGES.retry} />
      ) : null}
      {prep.status === "ready" ? (
        <>
          <RaidPrepChecklist key={raid.key} onChange={update} plan={plan} prep={prep.data} raid={raid} settings={settings} sources={prep.sources} />
          <RaidPrepSources data={prep.data} />
        </>
      ) : null}
    </WowFormScroll>
  );
}
