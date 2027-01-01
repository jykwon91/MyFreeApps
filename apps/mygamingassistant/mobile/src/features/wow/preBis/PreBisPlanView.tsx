import type { PreBisSection } from "@mygamingassistant/api-client/wow/types/preBis/preBisSection";
import { PRE_BIS_ROUTE_START } from "@mygamingassistant/api-client/wow/data/preBis/preBisConfig";
import { usePreBisProgress } from "@mygamingassistant/api-client/wow/hooks/usePreBisProgress";
import type { OwnedItems } from "@mygamingassistant/api-client/wow/types/owned/ownedItems";
import type { PreBisPlan } from "@mygamingassistant/api-client/wow/types/preBis/preBisPlan";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { View } from "react-native";
import { useTheme } from "@platform/mobile";
import { usePreBisAnnouncement } from "../../../hooks/usePreBisAnnouncement";
import PreBisEnchantsSection from "./PreBisEnchantsSection";
import PreBisOwnedNotice from "./PreBisOwnedNotice";
import PreBisRouteSection from "./PreBisRouteSection";
import PreBisRunsSection from "./PreBisRunsSection";
import PreBisSectionPicker from "./PreBisSectionPicker";
import PreBisSlotsSection from "./PreBisSlotsSection";
import PreBisSummary from "./PreBisSummary";

interface PreBisPlanViewProps {
  plan: PreBisPlan;
  faction: PlayerFaction;
  isWarlock: boolean;
  /** What the selected character wears and carries. */
  items: OwnedItems;
  /** Picks the character has no need to get, with the worn piece that scores as high or higher. */
  covered: ReadonlyMap<number, string>;
  /** The part on the screen: kept by the screen, so changing the class (which draws the plan again) stays on it. */
  section: PreBisSection;
  onSection: (section: PreBisSection) => void;
  /** How many settings and ticks the player has changed: none, and nothing is read out when the screen opens. */
  interactions: number;
  onInteract: () => void;
}

/** Progress and next run first, then one part of the plan at a time: slots, dungeon runs, route or enchants. */
export default function PreBisPlanView({ plan, faction, isWarlock, items, covered, section, onSection, interactions, onInteract }: PreBisPlanViewProps) {
  const { spacing } = useTheme();
  const progress = usePreBisProgress(plan, items, covered, faction);
  usePreBisAnnouncement(progress, interactions);
  const toggle = (id: string) => {
    onInteract();
    progress.have.toggle(id);
  };
  return (
    <View style={{ gap: spacing.lg }}>
      <PreBisOwnedNotice owned={items} />
      <PreBisSummary progress={progress} />
      <PreBisSectionPicker onChange={onSection} value={section} />
      {section === "slots" ? <PreBisSlotsSection covered={covered} items={items} onToggle={toggle} plan={plan} progress={progress} /> : null}
      {section === "runs" ? <PreBisRunsSection clashes={plan.clashes} runs={progress.runs} /> : null}
      {section === "route" ? <PreBisRouteSection isWarlock={isWarlock} route={progress.route} start={PRE_BIS_ROUTE_START[faction].name} /> : null}
      {/* The enchant tick announces itself (a CheckRow), so it skips `onInteract`, which would announce the plan a second time. */}
      {section === "enchants" ? <PreBisEnchantsSection have={progress.have} onToggle={progress.have.toggle} plan={plan} /> : null}
    </View>
  );
}
