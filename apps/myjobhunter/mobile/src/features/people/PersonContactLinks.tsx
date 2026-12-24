import { PERSON_MESSAGES } from "@myjobhunter/api-client/constants/personMessages";
import { personEmailUrl, personProfileUrl } from "@myjobhunter/api-client/utils/personLinkUrls";
import { PHONE_PEOPLE_MESSAGES as MESSAGES } from "../../constants/people";
import type { PersonContactLinksProps } from "../../types/PersonContactLinksProps";
import PersonLink from "./PersonLink";

/** How to reach someone: their LinkedIn profile and email. Only http, https and plain-address mailto links open. */
export default function PersonContactLinks({ person }: PersonContactLinksProps) {
  return (
    <>
      {person.linkedin_url ? (
        <PersonLink hint={MESSAGES.profileHint} label={PERSON_MESSAGES.openProfile} plainLabel={person.linkedin_url} url={personProfileUrl(person.linkedin_url)} />
      ) : null}
      {person.email ? <PersonLink hint={MESSAGES.emailHint} label={person.email} url={personEmailUrl(person.email)} /> : null}
    </>
  );
}
