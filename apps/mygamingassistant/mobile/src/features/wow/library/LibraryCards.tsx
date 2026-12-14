import type { WowIconFile } from "@mygamingassistant/api-client/wow/types/icons/wowIconFile";
import type { LibraryCard } from "@mygamingassistant/api-client/wow/types/library/libraryCard";
import { itemIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { LIBRARY_ICON_SIZE, LIBRARY_MESSAGES, LIBRARY_TEST_IDS } from "../../../constants/wowLibrary";
import { useWowQualityColors } from "../../../hooks/useWowQualityColors";
import GameIcon from "../shared/GameIcon";
import ProvenanceBadge from "../shared/ProvenanceBadge";
import SectionCard from "../shared/SectionCard";

interface LibraryCardsProps {
  cards: readonly LibraryCard[];
  icons: WowIconFile | null;
}

/** The library cards Forever added, one per city: icon, name in its quality colour and the source tag. */
export default function LibraryCards({ cards, icons }: LibraryCardsProps) {
  const { colors, spacing, fontSize } = useTheme();
  const qualityColors = useWowQualityColors();
  if (cards.length === 0) return null;
  return (
    <View testID={LIBRARY_TEST_IDS.cards}>
      <SectionCard title={LIBRARY_MESSAGES.cards}>
        <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>{LIBRARY_MESSAGES.cardsNote}</Text>
        {cards.map((card) => (
          <View key={card.id} style={{ minHeight: LIBRARY_ICON_SIZE, flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }} testID={LIBRARY_TEST_IDS.card}>
            <GameIcon icon={icons ? itemIcon(card.id, icons) : null} kind="item" size={LIBRARY_ICON_SIZE} />
            <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: qualityColors[card.quality] }}>{card.name}</Text>
            <ProvenanceBadge provenance={PROVENANCE.client} />
          </View>
        ))}
      </SectionCard>
    </View>
  );
}
