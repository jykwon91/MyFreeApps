import { PRE_BIS_COPY } from "@mygamingassistant/api-client/wow/data/preBis/preBisCopy";
import { spotPlainMapHref, spotText } from "@mygamingassistant/api-client/wow/lib/preBis/preBisSpotText";
import type { PreBisSpot } from "@mygamingassistant/api-client/wow/types/preBis/preBisWay";
import { useTheme } from "@platform/mobile";
import { Text } from "react-native";
import { MAP_MESSAGES } from "../../../constants/wowMap";
import TextLink from "../shared/TextLink";
import WowLink from "../shared/WowLink";

/** "Zone (x, y)", opening the World Map on that spot (the website opens directions there); its spoken name starts with that text. */
export default function PreBisPlace({ spot }: { spot: PreBisSpot | null }) {
  const { colors, fontSize } = useTheme();
  const muted = { fontSize: fontSize.sm, color: colors.mutedForeground };
  if (!spot) return <Text style={muted}>{PRE_BIS_COPY.placeMissing}</Text>;
  const text = spotText(spot);
  return (
    <WowLink fallback={<Text style={muted}>{text}</Text>} href={spotPlainMapHref(spot)}>
      {(open) => <TextLink accessibilityLabel={MAP_MESSAGES.placeOnMapLabel(text)} isSmall label={text} onPress={open} />}
    </WowLink>
  );
}
