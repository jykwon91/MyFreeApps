import { reportClientError } from "@platform/mobile";
import type { LinkError, LinkExit } from "react-native-plaid-link-sdk";
import { PLAID_REPORT } from "../constants/bankConnections";

/** Reports Link closing on an error, with Plaid's code and the ids Plaid's support asks for. */
export function reportPlaidExit(error: LinkError, exit: LinkExit): void {
  reportClientError({ description: PLAID_REPORT.exitDescription(error, exit.metadata), code: error.errorCode, tags: PLAID_REPORT.exitTags });
}
