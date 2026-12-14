import { Check, ExternalLink } from "lucide-react";
import { extractErrorMessage, LoadingButton, showError, showSuccess } from "@platform/ui";
import { LINKEDIN_CONNECTION_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/linkedInConnectionMessages";
import { useTrackLinkedInConnectionMutation } from "@myjobhunter/api-client/store/linkedinConnectionsApi";
import { personProfileUrl } from "@myjobhunter/api-client/utils/personLinkUrls";
import type { CompanyConnectionRowProps } from "@/types/connections/company-connection-row-props";

/** One connection: who they are, their profile, and saving them to keep up with. */
export default function CompanyConnectionRow({ connection, companyId, applicationId }: CompanyConnectionRowProps) {
  const [track, { isLoading }] = useTrackLinkedInConnectionMutation();
  const name = `${connection.first_name} ${connection.last_name}`.trim();
  const profileUrl = connection.profile_url ? personProfileUrl(connection.profile_url) : null;

  async function handleTrack(): Promise<void> {
    try {
      await track({ id: connection.id, request: { company_id: companyId, application_id: applicationId ?? null } }).unwrap();
      showSuccess(MESSAGES.trackedToast);
    } catch (err) {
      showError(`${MESSAGES.trackFailed}: ${extractErrorMessage(err)}`);
    }
  }

  return (
    <li className="flex items-center justify-between gap-2 border rounded-lg p-3" data-testid={`connection-${connection.id}`}>
      <div className="min-w-0">
        <p className="text-sm font-medium truncate">{name}</p>
        {connection.position ? <p className="text-xs text-muted-foreground truncate">{connection.position}</p> : null}
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {profileUrl ? (
          <a
            href={profileUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={MESSAGES.openProfileLabel(name)}
            className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-md text-muted-foreground hover:bg-muted"
          >
            <ExternalLink size={14} aria-hidden="true" />
          </a>
        ) : null}
        {connection.person_id ? (
          <span className="inline-flex items-center gap-1 min-h-[44px] px-2 text-xs text-muted-foreground">
            <Check size={12} aria-hidden="true" />
            {MESSAGES.tracked}
          </span>
        ) : (
          <LoadingButton
            variant="secondary"
            isLoading={isLoading}
            loadingText={MESSAGES.tracking}
            onClick={() => void handleTrack()}
            aria-label={MESSAGES.trackLabel(name)}
            className="min-h-[44px]"
          >
            {MESSAGES.track}
          </LoadingButton>
        )}
      </div>
    </li>
  );
}
