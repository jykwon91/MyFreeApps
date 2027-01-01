import { useBuildTalents } from "@mygamingassistant/api-client/wow/hooks/useBuildTalents";
import { useGearData } from "@mygamingassistant/api-client/wow/hooks/useGearData";
import { playstylesFor } from "@mygamingassistant/api-client/wow/lib/builds/playstyleFor";
import { useLocalSearchParams } from "expo-router";
import { useTheme } from "@platform/mobile";
import { useDeferredValue } from "react";
import { View } from "react-native";
import { BUILDS_TEST_IDS } from "../../../constants/wowBuilds";
import { REFRESHING_OPACITY } from "../../../constants/wowFade";
import { WOW_MENU_ROUTE } from "../../../constants/wowMenu";
import { useBuildsAnnouncement } from "../../../hooks/useBuildsAnnouncement";
import { useBuildsPlaystyle } from "../../../hooks/useBuildsPlaystyle";
import { useGearSettings } from "../../../hooks/useGearSettings";
import { useStackAnchor } from "../../../hooks/useStackAnchor";
import GearSettingsCard from "../gear/GearSettingsCard";
import WowFormScroll from "../shared/WowFormScroll";
import BuildGear from "./BuildGear";
import BuildPhaseNote from "./BuildPhaseNote";
import BuildStatField from "./BuildStatField";
import BuildTalents from "./BuildTalents";
import PlaystylePicker from "./PlaystylePicker";
import PlaystyleSummary from "./PlaystyleSummary";

/**
 * The website's /wow-forever/builds and /wow-forever/builds/:style page: pick how you want to play, and see the talents, the best gear
 * for every slot, and where to get each piece. `style` only picks where it starts: the choice is remembered, not kept in the route.
 */
export default function BuildsScreen() {
  useStackAnchor(WOW_MENU_ROUTE);
  const { spacing } = useTheme();
  const { style, stat: routeStat } = useLocalSearchParams<{ style?: string; stat?: string }>();
  const [settings, update, characterDefault] = useGearSettings();
  const { playstyle, stat, setPlaystyle, setStat } = useBuildsPlaystyle(settings.classId, style, routeStat);
  const state = useGearData();
  // The chips answer at once; the talents and the re-ranked gear follow, the old ones dimmed until they do.
  const shown = useDeferredValue(playstyle);
  const shownStat = useDeferredValue(stat);
  const isPending = shown !== playstyle || shownStat !== stat;
  const talents = useBuildTalents(settings.classId, shown.id);
  useBuildsAnnouncement(shown, talents, state, settings.level);
  return (
    <WowFormScroll testID={BUILDS_TEST_IDS.screen}>
      <GearSettingsCard characterDefault={characterDefault} onChange={update} settings={settings} testID={BUILDS_TEST_IDS.settings} />
      <PlaystylePicker onChange={setPlaystyle} options={playstylesFor(settings.classId)} value={playstyle.id} />
      {playstyle.id === "stat" ? <BuildStatField onChange={setStat} value={stat} /> : null}
      <PlaystyleSummary playstyle={playstyle} />
      <View aria-busy={isPending} style={{ gap: spacing.lg, opacity: isPending ? REFRESHING_OPACITY : 1 }}>
        <BuildPhaseNote />
        <BuildTalents classId={settings.classId} level={settings.level} playstyle={shown.id} state={talents} />
        <BuildGear playstyle={shown.id} settings={settings} state={state} stat={shownStat} />
      </View>
    </WowFormScroll>
  );
}
