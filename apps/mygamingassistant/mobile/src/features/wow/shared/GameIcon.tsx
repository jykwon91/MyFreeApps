import type { GameIconSize } from "@mygamingassistant/api-client/wow/types/icons/gameIconSize";
import type { WowIcon } from "@mygamingassistant/api-client/wow/types/icons/wowIcon";
import { useTheme } from "@platform/mobile";
import { Image } from "expo-image";
import { useState } from "react";
import { View } from "react-native";
import { wowIconUri } from "../../../utils/wowIconUri";

interface GameIconProps {
  /** Null when there is no icon: the empty frame shows. */
  icon: WowIcon | null;
  size: GameIconSize;
  /** What a screen reader calls it. Left out when the name is beside it: the picture is then hidden from the reader. */
  label?: string;
  /** Told when the picture can't be loaded, where an empty box wouldn't be enough. */
  onError?: () => void;
}

/**
 * An in-game icon in a muted frame. Missing, still loading or failed, it keeps the same box, so rows never shift.
 * A picture once seen is kept on the phone, so it shows offline too.
 */
export default function GameIcon({ icon, size, label, onError }: GameIconProps) {
  const { colors, radius } = useTheme();
  const uri = icon ? wowIconUri(icon.fileDataId) : null;
  const [failedUri, setFailedUri] = useState<string | null>(null);
  return (
    <View
      accessibilityElementsHidden={!label}
      accessibilityLabel={label}
      accessibilityRole={label ? "image" : undefined}
      accessible={Boolean(label)}
      importantForAccessibility={label ? "yes" : "no-hide-descendants"}
      style={{ width: size, height: size, overflow: "hidden", borderWidth: 1, borderRadius: radius.sm, borderColor: colors.border, backgroundColor: colors.muted }}
    >
      {uri && failedUri !== uri ? (
        <Image
          cachePolicy="memory-disk"
          onError={() => {
            setFailedUri(uri);
            onError?.();
          }}
          source={{ uri }} style={{ width: "100%", height: "100%" }} testID="game-icon" />
      ) : null}
    </View>
  );
}
