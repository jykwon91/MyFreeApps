import { PERSON_STATUS_LABELS } from "@myjobhunter/api-client/constants/personStatusLabels";
import { PERSON_STATUS_ORDER } from "@myjobhunter/api-client/constants/personStatusOrder";

/** The outreach statuses, for the choice sheet. */
export const PERSON_STATUS_CHOICES = PERSON_STATUS_ORDER.map((value) => ({ value, label: PERSON_STATUS_LABELS[value] }));
