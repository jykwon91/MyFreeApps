import { useBuildTalents } from "@mygamingassistant/api-client/wow/hooks/useBuildTalents";
import { useGearData } from "@mygamingassistant/api-client/wow/hooks/useGearData";
import { playstylesFor } from "@mygamingassistant/api-client/wow/lib/builds/playstyleFor";
import { useLocalSearchParams } from "expo-router";
import { BUILDS_TEST_IDS } from "../../../constants/wowBuilds";
import { WOW_MENU_ROUTE } from "../../../constants/wowMenu";
import { useBuildsAnnouncement } from "../../../hooks/useBuildsAnnouncement";
import { useBuildsPlaystyle } from "../../../hooks/useBuildsPlaystyle";
import { useBuildsSettings } from "../../../hooks/useBuildsSettings";
import { useStackAnchor } from "../../../hooks/useStackAnchor";
import WowFormScroll from "../shared/WowFormScroll";
import BuildGear from "./BuildGear";
import BuildPhaseNote from "./BuildPhaseNote";
import BuildsSettings from "./BuildsSettings";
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
  const { style, stat: routeStat } = useLocalSearchParams<{ style?: string; stat?: string }>();
  const [settings, update, characterDefault] = useBuildsSettings();
  const { playstyle, stat, setPlaystyle, setStat } = useBuildsPlaystyle(settings.classId, style, routeStat);
  const state = useGearData();
  const talents = useBuildTalents(settings.classId, playstyle.id);
  useBuildsAnnouncement(playstyle, talents, state, settings.level);
  return (
    <WowFormScroll testID={BUILDS_TEST_IDS.screen}>
      <BuildsSettings characterDefault={characterDefault} onChange={update} settings={settings} />
      <PlaystylePicker onChange={setPlaystyle} options={playstylesFor(settings.classId)} value={playstyle.id} />
      {playstyle.id === "stat" ? <BuildStatField onChange={setStat} value={stat} /> : null}
      <PlaystyleSummary playstyle={playstyle} />
      <BuildPhaseNote />
      <BuildTalents classId={settings.classId} level={settings.level} playstyle={playstyle.id} state={talents} />
      <BuildGear playstyle={playstyle.id} settings={settings} state={state} stat={stat} />
    </WowFormScroll>
  );
}
