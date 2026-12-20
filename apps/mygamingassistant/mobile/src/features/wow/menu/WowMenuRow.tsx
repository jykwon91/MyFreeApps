import type { GameFeature } from "@mygamingassistant/api-client/types/gameFeature";
import { MoreRow, useTheme } from "@platform/mobile";
import type { Href } from "expo-router";
import type { ReactNode } from "react";
import { WOW_FEATURE_ICONS } from "../../../constants/wowFeatureIcons";
import { PHONE_WOW_DESCRIPTIONS, WOW_MENU_ICON_SIZE } from "../../../constants/wowMenu";
import { phoneFeatureIconName } from "../../../utils/phoneFeatureIconName";

interface WowMenuRowProps {
  feature: GameFeature;
  /** Replaces the page's description. */
  line?: string;
  linePlaceholder?: ReactNode;
}

/** One page on the WoW menu: its picture, name and what it's for. */
export default function WowMenuRow({ feature, line, linePlaceholder }: WowMenuRowProps) {
  const { colors } = useTheme();
  const Icon = WOW_FEATURE_ICONS[phoneFeatureIconName(feature)];
  return (
    <MoreRow
      icon={Icon ? <Icon color={colors.foreground} size={WOW_MENU_ICON_SIZE} /> : undefined}
      item={{ label: feature.title, description: PHONE_WOW_DESCRIPTIONS[feature.path] ?? feature.description, screen: feature.path as Href }}
      linePlaceholder={linePlaceholder}
      secondary={line}
    />
  );
}
