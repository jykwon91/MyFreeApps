import { GUILD_TABS_LABEL } from "@mygamingassistant/api-client/wow/data/guild/guildTabs";
import { SegmentedControl } from "@platform/mobile";
import { View } from "react-native";
import { GUILD_PHONE_SEGMENTS, GUILD_TEST_IDS, type GuildPhoneTab } from "../../../constants/wowGuild";

interface GuildTabsProps {
  tab: GuildPhoneTab;
  onTab: (tab: GuildPhoneTab) => void;
}

/** The guild's sections the phone has, as tabs kept in the route. */
export default function GuildTabs({ tab, onTab }: GuildTabsProps) {
  return (
    <View testID={GUILD_TEST_IDS.tabs}>
      <SegmentedControl accessibilityLabel={GUILD_TABS_LABEL} onChange={onTab} segments={GUILD_PHONE_SEGMENTS} value={tab} />
    </View>
  );
}
