import type { PlaceCandidate } from "@myfoodlog/api-client/types/place/place-candidate";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { PLACE_STEP_COPY } from "../../constants/logVisit";
import { TEST_IDS } from "../../constants/testIds";
import { candidateDetail } from "../../utils/candidateDetail";
import PlaceResultRow from "./PlaceResultRow";

interface CandidateResultsProps {
  heading: string;
  items: readonly PlaceCandidate[];
  /** What OpenStreetMap's licence asks every screen showing its data to say. */
  attribution: string;
  onPick: (candidate: PlaceCandidate) => void;
}

/** What OpenStreetMap found, to pick from, with its attribution. */
export default function CandidateResults({ heading, items, attribution, onPick }: CandidateResultsProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.xs }}>
      <Text accessibilityRole="header" style={{ color: colors.mutedForeground, fontSize: fontSize.sm, fontWeight: "600" }}>
        {heading}
      </Text>
      {items.length === 0 ? <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }}>{PLACE_STEP_COPY.noResults}</Text> : null}
      {items.map((candidate, index) => (
        <PlaceResultRow
          detail={candidateDetail(candidate.address, candidate.cuisine)}
          key={candidate.provider_ref}
          name={candidate.name}
          onPress={() => onPick(candidate)}
          testID={TEST_IDS.placeResult(index)}
        />
      ))}
      <Text style={{ color: colors.mutedForeground, fontSize: fontSize.xs }}>{attribution}</Text>
    </View>
  );
}
