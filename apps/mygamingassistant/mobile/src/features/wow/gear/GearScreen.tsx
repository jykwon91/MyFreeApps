import { useGearData } from "@mygamingassistant/api-client/wow/hooks/useGearData";
import { useGearPageRanking } from "@mygamingassistant/api-client/wow/hooks/useGearPageRanking";
import { useLocalSearchParams } from "expo-router";
import { useDeferredValue } from "react";
import { View } from "react-native";
import { REFRESHING_OPACITY } from "../../../constants/wowFade";
import { WOW_MENU_ROUTE } from "../../../constants/wowMenu";
import { GEAR_TEST_IDS } from "../../../constants/wowGear";
import { firstGearPick } from "../../../utils/firstGearPick";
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
 * The route's `view` (leveling or preraid) only picks the table it opens on. The controls answer at once; re-ranking every slot follows from a deferred copy of the settings, the old list dimmed until it does.
 */
export default function GearScreen() {
  useStackAnchor(WOW_MENU_ROUTE);
  const { view } = useLocalSearchParams<{ view?: string }>();
  const [settings, update, characterDefault] = useGearSettings(firstGearPick(view));
  const state = useGearData();
  const shown = useDeferredValue(settings);
  const isPending = shown !== settings;
  const page = useGearPageRanking(shown, state);
  useGearAnnouncement(shown, state, page);
  return (
    <WowFormScroll testID={GEAR_TEST_IDS.screen}>
      <GearSettingsCard characterDefault={characterDefault} onChange={update} settings={settings} testID={GEAR_TEST_IDS.settings} />
      <GearViewPicker onChange={(view) => update({ view })} value={settings.view} />
      <GearPhaseNote />
      <View aria-busy={isPending} style={{ opacity: isPending ? REFRESHING_OPACITY : 1 }}>
        <GearRankingView page={page} settings={shown} state={state} />
      </View>
    </WowFormScroll>
  );
}
