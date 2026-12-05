import { HUNTER_PETS_COPY } from "@mygamingassistant/api-client/wow/data/hunterPets/hunterPetsCopy";
import { HUNTER_PETS_EMPTY } from "@mygamingassistant/api-client/wow/data/hunterPets/hunterPetsConfig";
import { areBeastDetailsUnknown, beastDetailLine } from "@mygamingassistant/api-client/wow/lib/hunterPets/formatHunterPets";
import type { TamableBeast } from "@mygamingassistant/api-client/wow/types/hunterPets/tamableBeast";
import { ClampedText, useTheme } from "@platform/mobile";
import { memo } from "react";
import { Text, View } from "react-native";
import { BEAST_ZONE_LINES } from "../../../constants/wowHunterPets";
import BeastTags from "./BeastTags";
import TaughtAbility from "./TaughtAbility";

interface BeastItemProps {
  beast: TamableBeast;
  /** Null when the list is already narrowed to the family. */
  familyName: string | null;
}

/** One tamable beast: name and tags, family, level, attack speed, zones and what it teaches. */
function BeastItem({ beast, familyName }: BeastItemProps) {
  const { colors, spacing, fontSize } = useTheme();
  const details = beastDetailLine(beast, familyName);
  const note = { fontSize: fontSize.sm, color: colors.mutedForeground };
  return (
    <View style={{ gap: spacing.xs, paddingVertical: spacing.md, borderTopWidth: 1, borderColor: colors.border }} testID="pet-beast">
      <Text accessibilityRole="header" style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
        {beast.name}
      </Text>
      <BeastTags beast={beast} />
      {details ? <Text style={note}>{details}</Text> : null}
      {beast.zones.length > 0 ? (
        <ClampedText numberOfLines={BEAST_ZONE_LINES} style={note}>
          {beast.zones.join(", ")}
        </ClampedText>
      ) : null}
      {areBeastDetailsUnknown(beast) ? <Text style={note}>{HUNTER_PETS_EMPTY.beastUnknown}</Text> : null}
      {beast.teaches.length > 0 ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
          <Text style={note}>{HUNTER_PETS_COPY.teaches}</Text>
          {beast.teaches.map((teaching) => (
            <TaughtAbility key={teaching.spell} teaching={teaching} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

export default memo(BeastItem);
