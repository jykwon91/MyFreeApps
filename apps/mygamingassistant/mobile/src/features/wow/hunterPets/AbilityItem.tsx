import { HUNTER_PETS_COPY } from "@mygamingassistant/api-client/wow/data/hunterPets/hunterPetsCopy";
import { fileIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconUrls";
import type { HunterFamily } from "@mygamingassistant/api-client/wow/types/hunterPets/hunterFamily";
import type { PetAbility } from "@mygamingassistant/api-client/wow/types/hunterPets/petAbility";
import type { TamableBeast } from "@mygamingassistant/api-client/wow/types/hunterPets/tamableBeast";
import { Chip, CollapsibleHeader, useTheme } from "@platform/mobile";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import ChevronUp from "lucide-react-native/icons/chevron-up";
import { useState } from "react";
import { Text, View } from "react-native";
import { ABILITY_CHEVRON_SIZE, PET_ICON_SIZE, PET_MESSAGES } from "../../../constants/wowHunterPets";
import GameIcon from "../shared/GameIcon";
import AbilityRankItem from "./AbilityRankItem";

interface AbilityItemProps {
  ability: PetAbility;
  families: readonly HunterFamily[];
  teachers: ReadonlyMap<number, readonly TamableBeast[]>;
}

/** One ability: closed, its name and how many ranks; open, which families learn it and every rank. */
export default function AbilityItem({ ability, families, teachers }: AbilityItemProps) {
  const { colors, spacing, fontSize } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const Chevron = isOpen ? ChevronUp : ChevronDown;
  const ranks = HUNTER_PETS_COPY.rankCount(ability.ranks.length);
  const spoken = [ability.name, ranks, ability.isNew ? HUNTER_PETS_COPY.newInForever : null].filter(Boolean).join(", ");
  const learners = families.filter((family) => ability.familyIds.includes(family.id));
  return (
    <View style={{ gap: spacing.sm, paddingVertical: spacing.xs, borderTopWidth: 1, borderColor: colors.border }}>
      <CollapsibleHeader
        action={<Chevron color={colors.foreground} size={ABILITY_CHEVRON_SIZE} />}
        actionLabel={spoken}
        below={
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm, paddingLeft: PET_ICON_SIZE + spacing.sm }}>
            <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{ranks}</Text>
            {ability.isNew ? <Chip label={HUNTER_PETS_COPY.newInForever} /> : null}
          </View>
        }
        headingLabel={spoken}
        isOpen={isOpen}
        leading={<GameIcon icon={fileIcon(ability.icon)} size={PET_ICON_SIZE} />}
        onToggle={() => setIsOpen((value) => !value)}
        title={ability.name}
      />
      {isOpen ? (
        <View style={{ gap: spacing.md, paddingBottom: spacing.sm }}>
          <Text style={{ fontSize: fontSize.sm, color: colors.foreground }}>
            {learners.length === families.length ? PET_MESSAGES.learnedByEvery : HUNTER_PETS_COPY.learnedBy(learners.map((family) => family.name))}
          </Text>
          {ability.ranks.map((rank) => (
            <AbilityRankItem ability={ability} key={rank.spell} rank={rank} teachers={teachers.get(rank.spell) ?? []} />
          ))}
        </View>
      ) : null}
    </View>
  );
}
