import { HUNTER_PETS_COPY } from "@mygamingassistant/api-client/wow/data/hunterPets/hunterPetsCopy";
import { HUNTER_PETS_EMPTY, TEACHERS_PREVIEW } from "@mygamingassistant/api-client/wow/data/hunterPets/hunterPetsConfig";
import { areTeachersUnknown } from "@mygamingassistant/api-client/wow/lib/hunterPets/areTeachersUnknown";
import type { PetAbility } from "@mygamingassistant/api-client/wow/types/hunterPets/petAbility";
import type { PetAbilityRank } from "@mygamingassistant/api-client/wow/types/hunterPets/petAbilityRank";
import type { TamableBeast } from "@mygamingassistant/api-client/wow/types/hunterPets/tamableBeast";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import { Chip, LoadingButton, useTheme } from "@platform/mobile";
import { useContext, useRef, useState, type ComponentRef } from "react";
import { Text, View } from "react-native";
import { PET_MESSAGES } from "../../../constants/wowHunterPets";
import ProvenanceBadge from "../shared/ProvenanceBadge";
import { ScrollBackContext } from "../shared/ScrollBackContext";
import TeacherItem from "./TeacherItem";

interface AbilityRankItemProps {
  ability: PetAbility;
  rank: PetAbilityRank;
  teachers: readonly TamableBeast[];
}

/** One rank: the pet level it's learned at, its tooltip and the beasts that teach it. */
export default function AbilityRankItem({ ability, rank, teachers }: AbilityRankItemProps) {
  const { colors, spacing, fontSize } = useTheme();
  const [isShowingAll, setIsShowingAll] = useState(false);
  const scrollBack = useContext(ScrollBackContext);
  const topRef = useRef<ComponentRef<typeof View>>(null);
  const shown = isShowingAll ? teachers : teachers.slice(0, TEACHERS_PREVIEW);
  const isUnknown = areTeachersUnknown(ability, rank, teachers);
  const note = { fontSize: fontSize.sm, color: colors.mutedForeground };

  function toggle() {
    // Closing takes away the rows above the button, which would leave the reader somewhere further down the page.
    if (isShowingAll && topRef.current) scrollBack(topRef.current);
    setIsShowingAll(!isShowingAll);
  }

  return (
    <View collapsable={false} ref={topRef} style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
        <Text accessibilityRole="header" style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
          {PET_MESSAGES.rankLine(rank.rank, rank.level)}
        </Text>
        {rank.isNew ? <Chip label={HUNTER_PETS_COPY.newInForever} /> : null}
      </View>
      {rank.text ? <Text style={{ fontSize: fontSize.sm, color: colors.foreground }}>{rank.text}</Text> : null}
      {teachers.length === 0 ? (
        <>
          <Text style={note}>{isUnknown ? HUNTER_PETS_EMPTY.teachersUnknown : HUNTER_PETS_EMPTY.noTeachers}</Text>
          {isUnknown ? <ProvenanceBadge provenance={PROVENANCE.unconfirmed} /> : null}
        </>
      ) : (
        shown.map((beast) => <TeacherItem beast={beast} key={beast.id} />)
      )}
      {teachers.length > TEACHERS_PREVIEW ? (
        <LoadingButton accessibilityState={{ expanded: isShowingAll }} onPress={toggle} variant="secondary">
          {isShowingAll ? HUNTER_PETS_COPY.showFewer : HUNTER_PETS_COPY.showAll(teachers.length)}
        </LoadingButton>
      ) : null}
    </View>
  );
}
