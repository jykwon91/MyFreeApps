import BuildGearSection from "@/games/wow-forever/components/builds/BuildGearSection";
import BuildPhaseBanner from "@/games/wow-forever/components/builds/BuildPhaseBanner";
import BuildTalentsSection from "@/games/wow-forever/components/builds/BuildTalentsSection";
import PlaystyleSummary from "@/games/wow-forever/components/builds/PlaystyleSummary";
import StatSearchField from "@/games/wow-forever/components/builds/StatSearchField";
import UseCharacterReset from "@/games/wow-forever/components/character/UseCharacterReset";
import GearSettingsBar from "@/games/wow-forever/components/gear/GearSettingsBar";
import SegmentedToggle from "@/games/wow-forever/components/shared/SegmentedToggle";
import WowPageHeader from "@/games/wow-forever/components/shared/WowPageHeader";
import { BUILDS_COPY } from "@mygamingassistant/api-client/wow/data/builds/buildsCopy";
import { useGearData } from "@mygamingassistant/api-client/wow/hooks/useGearData";
import { useGearSettings } from "@/games/wow-forever/hooks/useGearSettings";
import { usePlaystyle } from "@/games/wow-forever/hooks/usePlaystyle";
import { playstylesFor } from "@mygamingassistant/api-client/wow/lib/builds/playstyleFor";

/** /wow-forever/builds — pick how you want to play: the talents, the gear and where to get it. */
export default function WowBuildsPage() {
  const [settings, update, characterDefault] = useGearSettings();
  const { playstyle, stat, setPlaystyle, setStat } = usePlaystyle(settings.classId);
  const state = useGearData();

  return (
    <div className="p-4 sm:p-8 space-y-6 max-w-5xl">
      <WowPageHeader
        title={BUILDS_COPY.title}
        subtitle={BUILDS_COPY.subtitle}
        backTo="/wow-forever"
        backLabel="Back to WoW Forever"
      />
      <GearSettingsBar settings={settings} onChange={update} />
      <UseCharacterReset state={characterDefault} />
      <SegmentedToggle
        label={BUILDS_COPY.playstyleLabel}
        options={playstylesFor(settings.classId)}
        value={playstyle.id}
        onChange={setPlaystyle}
        className="flex-wrap"
      />
      {playstyle.id === "stat" ? <StatSearchField value={stat} onChange={setStat} /> : null}
      <PlaystyleSummary playstyle={playstyle} />
      <BuildPhaseBanner />
      <BuildTalentsSection classId={settings.classId} playstyle={playstyle.id} level={settings.level} />
      <BuildGearSection settings={settings} state={state} playstyle={playstyle.id} stat={stat} />
    </div>
  );
}
