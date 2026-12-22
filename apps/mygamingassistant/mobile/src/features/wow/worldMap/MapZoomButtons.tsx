import { useTheme } from "@platform/mobile";
import Maximize from "lucide-react-native/icons/maximize";
import Minus from "lucide-react-native/icons/minus";
import Plus from "lucide-react-native/icons/plus";
import { View } from "react-native";
import { MAP_MESSAGES, MAP_TEST_IDS } from "../../../constants/wowMap";
import MapIconButton from "./MapIconButton";

interface MapZoomButtonsProps {
  canZoomIn: boolean;
  canZoomOut: boolean;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFit: () => void;
  /** Room left at the bottom: the safe area, and the picked place's card when it shows. */
  bottom: number;
}

/** Zoom in, zoom out and fit, in the map's bottom right corner; each is dimmed at its limit. */
export default function MapZoomButtons({ canZoomIn, canZoomOut, onZoomIn, onZoomOut, onFit, bottom }: MapZoomButtonsProps) {
  const { spacing } = useTheme();
  return (
    <View style={{ position: "absolute", right: spacing.sm, bottom: bottom + spacing.sm, gap: spacing.xs }} testID={MAP_TEST_IDS.zoomButtons}>
      <MapIconButton disabled={!canZoomIn} icon={Plus} label={MAP_MESSAGES.zoomIn} onPress={onZoomIn} />
      <MapIconButton disabled={!canZoomOut} icon={Minus} label={MAP_MESSAGES.zoomOut} onPress={onZoomOut} />
      <MapIconButton disabled={!canZoomOut} icon={Maximize} label={MAP_MESSAGES.fitLabel} onPress={onFit} />
    </View>
  );
}
