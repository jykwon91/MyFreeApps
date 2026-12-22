import { GUILD_SORT_DESCENDING_FIRST, GUILD_SORT_KEYS, GUILD_SORT_LABELS, type GuildSortKey } from "@mygamingassistant/api-client/wow/data/guild/guildConfig";
import { GUILD_LEVEL_CHOICES, GUILD_ROSTER_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildRosterCopy";
import { isSortKey } from "@mygamingassistant/api-client/wow/lib/guild/guildMembers";
import type { GuildMemberFilters } from "@mygamingassistant/api-client/wow/types/guild/guildMemberFilters";
import type { GuildMemberFiltersChange } from "@mygamingassistant/api-client/wow/types/guild/guildMemberFiltersChange";
import { MIN_TOUCH_TARGET, SearchField, useTheme, type SheetOption } from "@platform/mobile";
import ArrowDown from "lucide-react-native/icons/arrow-down";
import ArrowUp from "lucide-react-native/icons/arrow-up";
import { Pressable, View } from "react-native";
import { GUILD_FIELD_BASIS, GUILD_ICON_SIZES, GUILD_MESSAGES, GUILD_TEST_IDS } from "../../../constants/wowGuild";
import OptionPickerField from "../shared/OptionPickerField";

interface GuildRosterControlsProps {
  filters: GuildMemberFilters;
  /** The search words on the screen: a link's search only starts them off. */
  text: string;
  onText: (text: string) => void;
  onClearSearch: () => void;
  /** Each class in the guild with its member count. */
  classes: readonly [string, number][];
  onChange: (change: GuildMemberFiltersChange) => void;
}

const LEVEL_OPTIONS: readonly SheetOption<string>[] = GUILD_LEVEL_CHOICES.map(({ value, label }) => ({ value: String(value), label }));

/** The member search, the class and level filters and the sort with its direction. */
export default function GuildRosterControls({ filters, text, onText, onClearSearch, classes, onChange }: GuildRosterControlsProps) {
  const { colors, spacing, radius } = useTheme();
  const classOptions: SheetOption<string>[] = [
    { value: "", label: GUILD_ROSTER_COPY.anyClass },
    ...classes.map(([name, count]) => ({ value: name, label: GUILD_ROSTER_COPY.classOption(name, count) })),
  ];
  const sortOptions: SheetOption<GuildSortKey>[] = (Object.keys(GUILD_SORT_LABELS) as GuildSortKey[])
    .filter((key) => key !== GUILD_SORT_KEYS.skill || filters.profession)
    .map((key) => ({ value: key, label: GUILD_SORT_LABELS[key] }));
  const Direction = filters.descending ? ArrowDown : ArrowUp;
  return (
    <View accessibilityLabel={GUILD_ROSTER_COPY.searchLabel} accessibilityRole="search" style={{ gap: spacing.md }} testID={GUILD_TEST_IDS.controls}>
      <View testID={GUILD_TEST_IDS.search}>
        <SearchField accessibilityLabel={GUILD_MESSAGES.searchLabel} onChangeText={onText} onClear={onClearSearch} placeholder={GUILD_ROSTER_COPY.searchPlaceholder} value={text} />
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.md }}>
        <View style={{ flexGrow: 1, flexBasis: GUILD_FIELD_BASIS }}>
          <OptionPickerField
            label={GUILD_ROSTER_COPY.classLabel}
            onChange={(className) => onChange((current) => ({ ...current, className }))}
            options={classOptions}
            value={filters.className}
          />
        </View>
        <View style={{ flexGrow: 1, flexBasis: GUILD_FIELD_BASIS }}>
          <OptionPickerField
            label={GUILD_ROSTER_COPY.levelLabel}
            onChange={(level) => onChange((current) => ({ ...current, minLevel: Number(level) }))}
            options={LEVEL_OPTIONS}
            value={String(filters.minLevel)}
          />
        </View>
      </View>
      <View style={{ flexDirection: "row", alignItems: "flex-end", gap: spacing.sm }}>
        <View style={{ flex: 1 }}>
          <OptionPickerField
            label={GUILD_ROSTER_COPY.sortLabel}
            onChange={(sort) => {
              if (isSortKey(sort)) onChange((current) => ({ ...current, sort, descending: GUILD_SORT_DESCENDING_FIRST.has(sort) }));
            }}
            options={sortOptions}
            value={filters.sort}
          />
        </View>
        <Pressable
          accessibilityLabel={GUILD_ROSTER_COPY.reverseLabel(filters.descending)}
          accessibilityRole="button"
          onPress={() => onChange((current) => ({ ...current, descending: !current.descending }))}
          style={{ width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, alignItems: "center", justifyContent: "center", borderWidth: 1, borderRadius: radius.md, borderColor: colors.inputBorder }}
        >
          <Direction color={colors.foreground} size={GUILD_ICON_SIZES.direction} />
        </Pressable>
      </View>
    </View>
  );
}
