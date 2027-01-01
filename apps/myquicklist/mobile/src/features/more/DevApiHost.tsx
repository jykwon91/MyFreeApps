import { useTheme } from "@platform/mobile";
import { Text } from "react-native";
import { API_BASE_URL } from "../../constants/api";
import { MORE_COPY } from "../../constants/more";
import { TEST_IDS } from "../../constants/testIds";
import { apiHost } from "../../utils/apiHost";

/** Development builds only: the server this build talks to, so a test flow can refuse to touch production. */
export default function DevApiHost() {
  const { colors, fontSize } = useTheme();
  if (!__DEV__) return null;
  return (
    <Text style={{ color: colors.mutedForeground, fontSize: fontSize.xs }} testID={TEST_IDS.devApiHost}>
      {MORE_COPY.apiHost(apiHost(API_BASE_URL))}
    </Text>
  );
}
