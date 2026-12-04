import { WOW_REGIONS, wowRegionLabel } from "@mygamingassistant/api-client/wow/data/wowRegions";
import type { WowRegion } from "@mygamingassistant/api-client/wow/types/wowRegion";
import { MIN_TOUCH_TARGET, OptionSheet, useTheme } from "@platform/mobile";
import { useState } from "react";
import { Pressable, Text } from "react-native";
import { IN_APP_LINK_GLYPH } from "../../../constants/gameBoard";
import { SERVER_STATUS_MESSAGES } from "../../../constants/serverStatus";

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
      <Pressable
        accessibilityLabel={`${SERVER_STATUS_MESSAGES.region}: ${name}`}
        accessibilityRole="button"
        onPress={() => setIsOpen(true)}
        style={({ pressed }) => ({
          minHeight: MIN_TOUCH_TARGET,
          flexDirection: "row",
          alignItems: "center",
          gap: spacing.sm,
          backgroundColor: pressed ? colors.muted : undefined,
        })}
      >
        <Text style={{ flex: 1, fontSize: fontSize.md, color: colors.foreground }}>{SERVER_STATUS_MESSAGES.region}</Text>
        <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>{name}</Text>
        <Text importantForAccessibility="no" style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>
          {IN_APP_LINK_GLYPH}
        </Text>
      </Pressable>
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
