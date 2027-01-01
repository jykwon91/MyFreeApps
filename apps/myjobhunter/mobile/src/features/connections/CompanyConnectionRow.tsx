import { LINKEDIN_CONNECTION_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/linkedInConnectionMessages";
import { PERSON_MESSAGES } from "@myjobhunter/api-client/constants/personMessages";
import { useTrackLinkedInConnectionMutation } from "@myjobhunter/api-client/store/linkedinConnectionsApi";
import { personProfileUrl } from "@myjobhunter/api-client/utils/personLinkUrls";
import { Chip, LoadingButton, useTheme, useToast } from "@platform/mobile";
import { Text, View } from "react-native";
import { PHONE_LINKEDIN_MESSAGES as PHONE } from "../../constants/linkedIn";
import { writeFailure } from "../../lib/writeFailure";
import type { CompanyConnectionRowProps } from "../../types/CompanyConnectionRowProps";
import PersonCardFrame from "../people/PersonCardFrame";
import PersonLink from "../people/PersonLink";

/** One connection: who they are, their profile, and saving them to People, as the website's row. */
export default function CompanyConnectionRow({ connection, companyId, applicationId }: CompanyConnectionRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { showToast } = useToast();
  const [track, { isLoading }] = useTrackLinkedInConnectionMutation();
  const name = `${connection.first_name} ${connection.last_name}`.trim();
  const profileUrl = connection.profile_url ? personProfileUrl(connection.profile_url) : null;

  async function handleTrack(): Promise<void> {
    try {
      await track({ id: connection.id, request: { company_id: companyId, application_id: applicationId ?? null } }).unwrap();
      showToast(MESSAGES.trackedToast);
    } catch (error) {
      // Saving is harmless to repeat (the server answers with the person it already has), so a lost answer says it may have gone through.
      const message = writeFailure(error, MESSAGES.trackFailed, PHONE.goneConnection);
      if (message) showToast(message, "error");
    }
  }

  return (
    <PersonCardFrame testID={`connection-${connection.id}`}>
      <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{name}</Text>
      {connection.position ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{connection.position}</Text> : null}
      {profileUrl ? (
        <PersonLink accessibilityLabel={MESSAGES.openProfileLabel(name)} hint={PHONE.profileHint} label={PERSON_MESSAGES.openProfile} url={profileUrl} />
      ) : null}
      <View style={{ flexDirection: "row", gap: spacing.sm }}>
        {connection.person_id ? (
          <Chip label={MESSAGES.tracked} />
        ) : (
          <LoadingButton
            accessibilityLabel={MESSAGES.trackLabel(name)}
            isLoading={isLoading}
            loadingText={MESSAGES.tracking}
            onPress={handleTrack}
            variant="secondary"
          >
            {MESSAGES.track}
          </LoadingButton>
        )}
      </View>
    </PersonCardFrame>
  );
}
