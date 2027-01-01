import type { GameIconKind } from "@mygamingassistant/api-client/wow/types/icons/gameIconKind";
import type { GameIconSize } from "@mygamingassistant/api-client/wow/types/icons/gameIconSize";
import type { WowIcon } from "@mygamingassistant/api-client/wow/types/icons/wowIcon";
import { useTheme } from "@platform/mobile";
import { Image } from "expo-image";
import type { LucideIcon } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";
import { GAME_ICON_GLYPHS } from "../../../constants/gameIconGlyphs";
import { wowIconUri } from "../../../utils/wowIconUri";

interface GameIconProps {
  /** Null when there is no icon: the placeholder shows. */
  icon: WowIcon | null;
  /** What the slot stands for, so the placeholder's glyph can say it. */
  kind?: GameIconKind;
  size: GameIconSize;
  /** What a screen reader calls it. Left out when the name is beside it: the picture is then hidden from the reader. */
  label?: string;
  /** Told when the picture can't be loaded, where an empty box wouldn't be enough. */
  onError?: () => void;
  /** The placeholder's picture, where the kind's own says too little (a flight master, an inn on the World Map). */
  glyph?: LucideIcon;
}

/**
 * An in-game icon in a muted frame. Missing or failed, the same box holds a glyph for its kind, so rows never shift
 * and no slot is blank. While it loads the frame is empty.
 * A picture once seen is kept on the phone, so it shows offline too.
 */
export default function GameIcon({ icon, kind = "unknown", size, label, onError, glyph }: GameIconProps) {
  const { colors, radius } = useTheme();
  const uri = icon ? wowIconUri(icon.fileDataId) : null;
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const Glyph = glyph ?? GAME_ICON_GLYPHS[kind];
  return (
    <View
      accessibilityElementsHidden={!label}
      accessibilityLabel={label}
      accessibilityRole={label ? "image" : undefined}
      accessible={Boolean(label)}
      importantForAccessibility={label ? "yes" : "no-hide-descendants"}
      style={{ width: size, height: size, overflow: "hidden", alignItems: "center", justifyContent: "center", borderWidth: 1, borderRadius: radius.sm, borderColor: colors.border, backgroundColor: colors.muted }}
    >
      {uri && failedUri !== uri ? (
        <Image
          cachePolicy="memory-disk"
          onError={() => {
            setFailedUri(uri);
            onError?.();
          }}
          source={{ uri }} style={{ width: "100%", height: "100%" }} testID="game-icon" />
      ) : (
        <Glyph color={colors.mutedForeground} size={Math.round(size * 0.75)} testID="game-icon-placeholder" />
      )}
    </View>
  );
}
