import { GUILD_SIM_TEXT } from "@mygamingassistant/api-client/wow/data/guild/guildSimConfig";
import { memberFullName } from "@mygamingassistant/api-client/wow/lib/guild/guildMembers";
import { simNoteText } from "@mygamingassistant/api-client/wow/lib/guild/sim/simNoteText";
import type { GuildHelpMember } from "@mygamingassistant/api-client/wow/types/guild/guildHelpMember";
import type { SimMemberNote } from "@mygamingassistant/api-client/wow/types/guild/sim/simMemberNote";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { GUILD_TEST_IDS } from "../../../../constants/wowGuild";
import GuildHelpFold from "./GuildHelpFold";
import GuildHelpNotCompared from "./GuildHelpNotCompared";

interface GuildHelpNotesProps {
  notes: readonly SimMemberNote[];
  members: readonly GuildHelpMember[];
}

/** Who is on quick picks and why, or what a simulation left out. One note shows as it is; more than one start folded. */
export default function GuildHelpNotes({ notes, members }: GuildHelpNotesProps) {
  const { colors, spacing, fontSize } = useTheme();
  if (notes.length === 0) return null;
  const names = new Map(members.map((member) => [member.slug, memberFullName(member)]));
  const list = (
    <View style={{ gap: spacing.sm }}>
      {notes.map((note) => (
        <View key={`${note.slug}-${note.kind}`} style={{ gap: spacing.xs }}>
          <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>
            <Text style={{ fontWeight: "600", color: colors.foreground }}>{names.get(note.slug)}</Text>: {note.kind === "notCompared" ? GUILD_SIM_TEXT.notComparedNote : simNoteText(note)}
          </Text>
          {note.kind === "notCompared" ? note.slots.map((slot) => <GuildHelpNotCompared crafts={slot.crafts} foldKey={`notes:${note.slug}:${slot.label}`} key={slot.label} label={slot.label} />) : null}
        </View>
      ))}
    </View>
  );
  return (
    <View testID={GUILD_TEST_IDS.helpNotes}>
      {notes.length > 1 ? (
        <GuildHelpFold foldKey="notes" label={GUILD_SIM_TEXT.notesSummary(new Set(notes.map((note) => note.slug)).size)}>
          {list}
        </GuildHelpFold>
      ) : (
        list
      )}
    </View>
  );
}
