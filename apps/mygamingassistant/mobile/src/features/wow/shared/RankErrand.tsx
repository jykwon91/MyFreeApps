import type { TrainerNpc } from "@mygamingassistant/api-client/wow/data/professions/professionTypes";
import { npcMapHref } from "@mygamingassistant/api-client/wow/lib/worldMap/npcMapHref";
import { itemIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { PROFESSION_ICON_SIZE } from "../../../constants/wowProfessions";
import ItemNameLink from "../items/ItemNameLink";
import GameIcon from "./GameIcon";
import MapLink from "./MapLink";
import NpcDirectionsLink from "./NpcDirectionsLink";
import { useWowIconFileContext } from "./wowIconFileContext";

interface RankErrandProps {
  /** What to do there: "(1 gold in the game files) from". */
  text: string;
  npc: TrainerNpc;
  /** What the quest asks, or the rest of the sentence. */
  detail?: string;
  /** How to get there. */
  trip: string;
  /** The book the errand fetches: its icon and name (which opens the item) lead the sentence, after the verb. */
  book?: { verb: string; itemId: number; name: string };
}

/** A rank you get from one NPC (a book vendor, a quest giver), with the trip to reach them: "{book} {text} {npc} ({where}). {detail}". */
export default function RankErrand({ text, npc, detail, trip, book }: RankErrandProps) {
  const { colors, spacing, fontSize } = useTheme();
  const icons = useWowIconFileContext();
  return (
    <View style={{ gap: spacing.xs }}>
      {book ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
          <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{book.verb}</Text>
          <GameIcon icon={icons ? itemIcon(book.itemId, icons) : null} kind="item" size={PROFESSION_ICON_SIZE} />
          <ItemNameLink itemId={book.itemId} name={book.name} />
        </View>
      ) : null}
      <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>
        {text} <Text style={{ fontWeight: "600" }}>{npc.name}</Text> ({npc.where}).{detail ? ` ${detail}` : ""}
      </Text>
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{trip}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.md }}>
        <MapLink name={npc.name} href={npcMapHref(npc.npcId)} />
        <NpcDirectionsLink npc={npc} />
      </View>
    </View>
  );
}
