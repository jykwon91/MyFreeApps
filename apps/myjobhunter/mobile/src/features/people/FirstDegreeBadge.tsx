import { LINKEDIN_CONNECTION_MESSAGES } from "@myjobhunter/api-client/constants/linkedInConnectionMessages";
import { Chip } from "@platform/mobile";
import { View } from "react-native";
import type { FirstDegreeBadgeProps } from "../../types/FirstDegreeBadgeProps";

/** Says a saved person is also one of your LinkedIn connections, as the website's badge does. */
export default function FirstDegreeBadge({ isFirstDegree }: FirstDegreeBadgeProps) {
  if (!isFirstDegree) return null;
  return (
    <View style={{ flexDirection: "row" }}>
      <Chip label={LINKEDIN_CONNECTION_MESSAGES.firstDegree} />
    </View>
  );
}
