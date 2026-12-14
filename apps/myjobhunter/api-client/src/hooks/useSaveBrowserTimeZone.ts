import { browserTimeZone } from "@platform/core/utils/browserTimeZone";
import { useEffect } from "react";
import { useGetProfileQuery, useUpdateProfileMutation } from "../store/profileApi";

/**
 * Fills in an empty profile time zone with this browser's, which the server needs to know
 * what "today" is for follow-ups. A zone the profile already has is never replaced.
 */
export function useSaveBrowserTimeZone({ enabled }: { enabled: boolean }): void {
  const { data: profile } = useGetProfileQuery(undefined, { skip: !enabled });
  const [updateProfile] = useUpdateProfileMutation();
  const needsZone = profile !== undefined && !profile.timezone;

  useEffect(() => {
    if (!needsZone) return;
    const timezone = browserTimeZone();
    // Nothing the user asked for, so a failed save says nothing; the next visit tries again.
    if (timezone) void updateProfile({ timezone });
  }, [needsZone, updateProfile]);
}
