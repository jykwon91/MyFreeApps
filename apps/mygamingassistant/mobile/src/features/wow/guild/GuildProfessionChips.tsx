import { GUILD_ROSTER_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildRosterCopy";
import type { GuideProfession } from "@mygamingassistant/api-client/wow/data/professions/professionPicker";
import { professionIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import type { GuildProfessionCount } from "@mygamingassistant/api-client/wow/types/guild/guildProfessionCount";
import { ChipButton, SEGMENT_GROUP_ROLE, useTheme } from "@platform/mobile";
import { ScrollView } from "react-native";
import { GUILD_ICON_SIZES } from "../../../constants/wowGuild";
import GameIcon from "../shared/GameIcon";
import { useWowIconFileContext } from "../shared/wowIconFileContext";

interface GuildProfessionChipsProps {
  professions: readonly GuildProfessionCount[];
  /** The picked profession; "" for All. */
  value: GuideProfession | "";
  onChange: (profession: GuideProfession | "") => void;
  /** Everyone on the roster, for the All chip. */
  total: number;
}

/** One tap to the members with a profession: All, then each profession someone has, with its icon and count, in one row that slides sideways. Tapping the picked one goes back to All. */
export default function GuildProfessionChips({ professions, value, onChange, total }: GuildProfessionChipsProps) {
  const { spacing } = useTheme();
  const icons = useWowIconFileContext();
  if (professions.length === 0) return null;
  const label = GUILD_ROSTER_COPY.professionLabel;
  return (
    <ScrollView
      accessibilityLabel={label}
      accessibilityRole={SEGMENT_GROUP_ROLE.radio}
      contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: spacing.lg }}
      horizontal
      keyboardShouldPersistTaps="handled"
      showsHorizontalScrollIndicator={false}
    >
      <ChipButton
        accessibilityLabel={`${label}: ${GUILD_ROSTER_COPY.allProfessions}, ${total}`}
        isChecked={value === ""}
        isSingleChoice
        label={`${GUILD_ROSTER_COPY.allProfessions} ${total}`}
        onPress={() => onChange("")}
      />
      {professions.map((p) => (
        <ChipButton
          accessibilityLabel={`${label}: ${p.label}, ${p.count}`}
          icon={<GameIcon icon={icons ? professionIcon(p.id, icons) : null} kind="profession" size={GUILD_ICON_SIZES.profession} />}
          isChecked={value === p.id}
          isSingleChoice
          key={p.id}
          label={`${p.label} ${p.count}`}
          onPress={() => onChange(value === p.id ? "" : p.id)}
        />
      ))}
    </ScrollView>
  );
}
