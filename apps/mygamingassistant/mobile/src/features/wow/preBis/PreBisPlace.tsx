import { PRE_BIS_COPY } from "@mygamingassistant/api-client/wow/data/preBis/preBisCopy";
import { spotMapHref, spotText } from "@mygamingassistant/api-client/wow/lib/preBis/preBisSpotText";
import type { PreBisSpot } from "@mygamingassistant/api-client/wow/types/preBis/preBisWay";
import { useTheme } from "@platform/mobile";
import { Text } from "react-native";
import { PRE_BIS_MESSAGES } from "../../../constants/wowPreBis";
import TextLink from "../shared/TextLink";
import WowLink from "../shared/WowLink";

/** "Zone (x, y)": directions on the World Map once the app has it, plain text until then. */
export default function PreBisPlace({ spot }: { spot: PreBisSpot | null }) {
  const { colors, fontSize } = useTheme();
  const muted = { fontSize: fontSize.sm, color: colors.mutedForeground };
  if (!spot) return <Text style={muted}>{PRE_BIS_COPY.placeMissing}</Text>;
  const text = spotText(spot);
  return (
    <WowLink fallback={<Text style={muted}>{text}</Text>} href={spotMapHref(spot)}>
      {(open) => <TextLink accessibilityLabel={PRE_BIS_MESSAGES.directionsTo(text)} isSmall label={text} onPress={open} />}
    </WowLink>
  );
}
