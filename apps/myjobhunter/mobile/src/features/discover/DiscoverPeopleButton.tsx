import { DISCOVER_PEOPLE_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/discoverPeopleMessages";
import { useLinkDiscoveredJobCompanyMutation } from "@myjobhunter/api-client/store/discoverApi";
import { discoverFailureMessage } from "@myjobhunter/api-client/utils/discoverFailureMessage";
import { repeatableWriteFailure } from "@myjobhunter/api-client/utils/repeatableWriteFailure";
import { LoadingButton, useToast } from "@platform/mobile";
import { router } from "expo-router";
import { DISCOVERED_JOB_MESSAGES } from "../../constants/discoveredJob";
import { PHONE_DISCOVER_PEOPLE_MESSAGES as PHONE } from "../../constants/discoverPeople";
import type { DiscoverPeopleButtonProps } from "../../types/DiscoverPeopleButtonProps";

/**
 * The website's People button: links the posting's company (finding or creating it), then opens the
 * people there with the searches that find more. Linking is harmless to repeat.
 */
export default function DiscoverPeopleButton({ job }: DiscoverPeopleButtonProps) {
  const { showToast } = useToast();
  const [linkCompany] = useLinkDiscoveredJobCompanyMutation();

  async function openPeople(): Promise<void> {
    try {
      const company = await linkCompany(job.id).unwrap();
      router.push({ pathname: "/discover-people/[companyId]", params: { companyId: company.id, companyName: company.name, roleTitle: job.title } });
    } catch (error) {
      const message = repeatableWriteFailure(error, (refusal) => discoverFailureMessage(refusal, MESSAGES.failed));
      if (message) showToast(message, "error");
    }
  }

  return (
    <LoadingButton
      accessibilityHint={PHONE.hint}
      accessibilityLabel={DISCOVERED_JOB_MESSAGES.actionFor(MESSAGES.button, job.title, job.company_name)}
      loadingText={MESSAGES.opening}
      onPress={openPeople}
      variant="secondary"
    >
      {MESSAGES.button}
    </LoadingButton>
  );
}
