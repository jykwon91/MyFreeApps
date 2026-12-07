import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";
import { PVP_FAILED_NOTE, PVP_NONE_NOTE } from "@mygamingassistant/api-client/wow/data/character/characterPvpConfig";
import { formatWhole } from "@mygamingassistant/api-client/wow/lib/character/formatWhole";
import { hasNoPvp, pvpRankDetail, pvpRankLabel, pvpRows, pvpSummary, topHonorContinent } from "@mygamingassistant/api-client/wow/lib/character/characterPvp";
import type { CharacterResponse } from "@mygamingassistant/api-client/wow/types/character/characterResponse";
import { useTheme } from "@platform/mobile";
import { View } from "react-native";
import { CHARACTER_TEST_IDS } from "../../../../constants/wowCharacter";
import CharacterStatRows from "../CharacterStatRows";
import CharacterPvpTile from "./CharacterPvpTile";
import CharacterSection from "./CharacterSection";
import CharacterSectionNote from "./CharacterSectionNote";

/** The character's PvP record: rank and honorable kills first, then deaths to players. */
export default function CharacterPvpSection({ character }: { character: CharacterResponse }) {
  const { spacing } = useTheme();
  const pvp = character.pvp;
  const rows = pvp ? pvpRows(pvp) : [];
  return (
    <CharacterSection summary={pvpSummary(pvp)} testID={CHARACTER_TEST_IDS.pvp} title={CHARACTER_COPY.sections.pvp}>
      {pvp ? (
        <>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.md }}>
            <CharacterPvpTile detail={pvpRankDetail(pvp.rank)} label={CHARACTER_COPY.pvpRank} value={pvpRankLabel(pvp.rank)} />
            <CharacterPvpTile detail={topHonorContinent(pvp)} label={CHARACTER_COPY.pvpKills} value={formatWhole(pvp.honorable_kills)} />
          </View>
          {rows.length > 0 ? <CharacterStatRows lines={rows} testID={`${CHARACTER_TEST_IDS.pvp}-deaths`} /> : null}
          {hasNoPvp(pvp) ? <CharacterSectionNote>{PVP_NONE_NOTE}</CharacterSectionNote> : null}
        </>
      ) : (
        <CharacterSectionNote>{PVP_FAILED_NOTE}</CharacterSectionNote>
      )}
    </CharacterSection>
  );
}
