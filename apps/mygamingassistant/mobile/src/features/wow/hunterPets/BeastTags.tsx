import type { TamableBeast } from "@mygamingassistant/api-client/wow/types/hunterPets/tamableBeast";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import { useTheme } from "@platform/mobile";
import { View } from "react-native";
import ProvenanceBadge from "../shared/ProvenanceBadge";

/** Where a beast's details come from: Classic data, and Seen in game once the client has met it. */
export default function BeastTags({ beast }: { beast: TamableBeast }) {
  const { spacing } = useTheme();
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
      {beast.inClassic ? <ProvenanceBadge provenance={PROVENANCE.classic} /> : null}
      {beast.seenOn !== null ? <ProvenanceBadge date={beast.seenOn} provenance={PROVENANCE.seen} /> : null}
    </View>
  );
}
