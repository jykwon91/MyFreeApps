import { WOW_REGIONS, wowRegionLabel } from "@mygamingassistant/api-client/wow/data/wowRegions";
import type { WowRegion } from "@mygamingassistant/api-client/wow/types/wowRegion";
import { OptionSheet, useTheme } from "@platform/mobile";
import { useState } from "react";
import { Text, View } from "react-native";
import { SERVER_STATUS_MESSAGES } from "../../../constants/serverStatus";
import LinkRow from "../shared/LinkRow";

interface RegionRowProps {
  region: WowRegion;
  onChange: (region: WowRegion) => void;
}

/** "Region  Americas ›", opening the list of regions. */
export default function RegionRow({ region, onChange }: RegionRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const name = wowRegionLabel(region);
  return (
    <>
      <LinkRow label={`${SERVER_STATUS_MESSAGES.region}: ${name}`} onPress={() => setIsOpen(true)}>
        <View style={{ flexDirection: "row", gap: spacing.sm }}>
          <Text style={{ flex: 1, fontSize: fontSize.md, color: colors.foreground }}>{SERVER_STATUS_MESSAGES.region}</Text>
          <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>{name}</Text>
        </View>
      </LinkRow>
      <OptionSheet
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        onSelect={(next) => {
          onChange(next);
          setIsOpen(false);
        }}
        options={WOW_REGIONS}
        title={SERVER_STATUS_MESSAGES.region}
        value={region}
      />
    </>
  );
}
