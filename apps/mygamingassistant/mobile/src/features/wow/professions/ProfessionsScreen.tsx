import { PROFESSION_PARAM, type GuideProfession } from "@mygamingassistant/api-client/wow/data/professions/professionPicker";
import { useSelectedCharacter } from "@mygamingassistant/api-client/wow/hooks/useSelectedCharacter";
import { useWowSearchParams } from "@mygamingassistant/api-client/wow/hooks/useWowSearchParams";
import { characterGuideProfessions } from "@mygamingassistant/api-client/wow/lib/character/characterGuideProfessions";
import { parseGuideProfession } from "@mygamingassistant/api-client/wow/lib/guideProfession";
import { useTheme } from "@platform/mobile";
import { useMemo } from "react";
import { Text } from "react-native";
import { PROFESSIONS_MESSAGES, PROFESSIONS_TEST_ID } from "../../../constants/wowProfessions";
import { WOW_MENU_ROUTE } from "../../../constants/wowMenu";
import { useStackAnchor } from "../../../hooks/useStackAnchor";
import WowIconFileProvider from "../shared/WowIconFileProvider";
import WowScreenScroll from "../shared/WowScreenScroll";
import ProfessionGuide from "./ProfessionGuide";
import ProfessionPicker from "./ProfessionPicker";
import ProfessionPlayerFields from "./ProfessionPlayerFields";

/**
 * The website's /wow-forever/professions page: how to train each profession and the fastest route to 300. The profession
 * lives in the route (`?p=`, replaced as it changes); with none, the selected character's first profession opens.
 */
export default function ProfessionsScreen() {
  useStackAnchor(WOW_MENU_ROUTE);
  const { colors, fontSize } = useTheme();
  const [params, setParams] = useWowSearchParams();
  const { character } = useSelectedCharacter();
  const mine = useMemo(() => (character ? characterGuideProfessions(character) : []), [character]);
  const profession = parseGuideProfession(params.get(PROFESSION_PARAM), mine[0]);

  function select(next: GuideProfession) {
    setParams(() => new URLSearchParams({ [PROFESSION_PARAM]: next }), { replace: true });
  }

  return (
    <WowScreenScroll testID={PROFESSIONS_TEST_ID}>
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{PROFESSIONS_MESSAGES.subtitle}</Text>
      <WowIconFileProvider>
        <ProfessionPicker mine={mine} onChange={select} value={profession} />
        <ProfessionPlayerFields />
        <ProfessionGuide profession={profession} />
      </WowIconFileProvider>
    </WowScreenScroll>
  );
}
