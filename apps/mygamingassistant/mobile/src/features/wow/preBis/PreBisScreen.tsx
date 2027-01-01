import type { PreBisSection } from "@mygamingassistant/api-client/wow/types/preBis/preBisSection";
import { PRE_BIS_COPY } from "@mygamingassistant/api-client/wow/data/preBis/preBisCopy";
import { useCoveredPicks } from "@mygamingassistant/api-client/wow/hooks/useCoveredPicks";
import { useGearData } from "@mygamingassistant/api-client/wow/hooks/useGearData";
import { useOwnedItems } from "@mygamingassistant/api-client/wow/hooks/useOwnedItems";
import { usePreBisPlan } from "@mygamingassistant/api-client/wow/hooks/usePreBisPlan";
import type { CharacterDefaultState } from "@mygamingassistant/api-client/wow/types/character/characterDefaultState";
import type { GearSettings } from "@mygamingassistant/api-client/wow/types/gearSettings";
import { SectionError } from "@platform/mobile";
import { useState } from "react";
import { WOW_MENU_ROUTE } from "../../../constants/wowMenu";
import { PRE_BIS_MESSAGES, PRE_BIS_TEST_IDS } from "../../../constants/wowPreBis";
import { useGearSettings } from "../../../hooks/useGearSettings";
import { useStackAnchor } from "../../../hooks/useStackAnchor";
import GearSettingsCard from "../gear/GearSettingsCard";
import PlainNote from "../shared/PlainNote";
import WowFormScroll from "../shared/WowFormScroll";
import PreBisPlanView from "./PreBisPlanView";
import PreBisSkeleton from "./PreBisSkeleton";

/**
 * The website's /wow-forever/pre-bis page: the best pre-raid item and enchant per slot, every way to get each, a checklist per dungeon and a travel route,
 * for the chosen class, spec and faction (the settings Best gear and Playstyle builds share, without a level or PvP). The website shows the four parts one
 * under another; the phone shows one at a time. A bags file is added in the Advisor; until one is kept, only what the character wears is ticked for you.
 */
export default function PreBisScreen() {
  useStackAnchor(WOW_MENU_ROUTE);
  const [settings, update, characterDefault] = useGearSettings();
  const [section, setSection] = useState<PreBisSection>("slots");
  const [interactions, setInteractions] = useState(0);
  const interact = () => setInteractions((count) => count + 1);
  const data = useGearData();
  const state = usePreBisPlan(data, settings);
  const items = useOwnedItems(settings.classId);
  const covered = useCoveredPicks(data, state.status === "ready" ? state.plan : null, settings);
  const change = (patch: Partial<GearSettings>) => {
    interact();
    update(patch);
  };
  // A plan that changes because the character's settings were restored is announced like one changed by hand.
  const withInteraction = (state: CharacterDefaultState | null): CharacterDefaultState | null => {
    const reset = state?.reset;
    if (!state || !reset) return state;
    return {
      ...state,
      reset: () => {
        interact();
        reset();
      },
    };
  };
  return (
    <WowFormScroll testID={PRE_BIS_TEST_IDS.screen}>
      <GearSettingsCard characterDefault={withInteraction(characterDefault)} isPreRaid onChange={change} settings={settings} testID={PRE_BIS_TEST_IDS.settings} />
      <PlainNote testID={PRE_BIS_TEST_IDS.note} text={PRE_BIS_COPY.note} />
      {state.status === "loading" ? <PreBisSkeleton classId={settings.classId} section={section} /> : null}
      {state.status === "error" ? (
        <SectionError isRetrying={state.retrying} message={PRE_BIS_COPY.loadError} onRetry={state.retry} retryLabel={PRE_BIS_MESSAGES.retry} retryingLabel={PRE_BIS_MESSAGES.retrying} />
      ) : null}
      {state.status === "ready" ? (
        <PreBisPlanView
          covered={covered}
          faction={settings.faction}
          isWarlock={settings.classId === "warlock"}
          interactions={interactions}
          items={items}
          onInteract={interact}
          onSection={setSection}
          plan={state.plan}
          section={section}
        />
      ) : null}
    </WowFormScroll>
  );
}
