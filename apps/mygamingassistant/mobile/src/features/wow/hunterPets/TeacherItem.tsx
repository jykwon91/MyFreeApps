import { HUNTER_PETS_COPY } from "@mygamingassistant/api-client/wow/data/hunterPets/hunterPetsCopy";
import { formatLevelRange } from "@mygamingassistant/api-client/wow/lib/hunterPets/formatHunterPets";
import type { TamableBeast } from "@mygamingassistant/api-client/wow/types/hunterPets/tamableBeast";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import BeastTags from "./BeastTags";

/** A beast under the rank it teaches: name, level, where it's found most and where that comes from. */
export default function TeacherItem({ beast }: { beast: TamableBeast }) {
  const { colors, spacing, fontSize } = useTheme();
  const level = formatLevelRange(beast);
  const place = [level ? HUNTER_PETS_COPY.level(level) : null, beast.zones[0]].filter(Boolean).join(" · ");
  return (
    <View style={{ gap: spacing.xs, paddingLeft: spacing.md, borderLeftWidth: 2, borderColor: colors.border }}>
      <Text style={{ fontSize: fontSize.sm, color: colors.foreground }}>
        <Text style={{ fontWeight: "600" }}>{beast.name}</Text>
        {place ? <Text style={{ color: colors.mutedForeground }}>{` · ${place}`}</Text> : null}
      </Text>
      <BeastTags beast={beast} />
    </View>
  );
}
