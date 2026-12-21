import { useGearData } from "@mygamingassistant/api-client/wow/hooks/useGearData";
import { useGearPageRanking } from "@mygamingassistant/api-client/wow/hooks/useGearPageRanking";
import { WOW_MENU_ROUTE } from "../../../constants/wowMenu";
import { GEAR_TEST_IDS } from "../../../constants/wowGear";
import { useGearAnnouncement } from "../../../hooks/useGearAnnouncement";
import { useGearSettings } from "../../../hooks/useGearSettings";
import { useStackAnchor } from "../../../hooks/useStackAnchor";
import WowFormScroll from "../shared/WowFormScroll";
import GearPhaseNote from "./GearPhaseNote";
import GearRankingView from "./GearRankingView";
import GearSettingsCard from "./GearSettingsCard";
import GearViewPicker from "./GearViewPicker";

/**
 * The website's /wow-forever/gear page: the top items per slot for your class, spec and level, while leveling and then for the pre-raid
 * list at 60. Its "My lists" (lists of your own to edit and share) isn't on the phone yet. The settings are the ones Playstyle builds shares.
 */
export default function GearScreen() {
  useStackAnchor(WOW_MENU_ROUTE);
  const [settings, update, characterDefault] = useGearSettings();
  const state = useGearData();
  const page = useGearPageRanking(settings, state);
  useGearAnnouncement(settings, state, page);
  return (
    <WowFormScroll testID={GEAR_TEST_IDS.screen}>
      <GearSettingsCard characterDefault={characterDefault} onChange={update} settings={settings} testID={GEAR_TEST_IDS.settings} />
      <GearViewPicker onChange={(view) => update({ view })} value={settings.view} />
      <GearPhaseNote />
      <GearRankingView page={page} settings={settings} state={state} />
    </WowFormScroll>
  );
}
