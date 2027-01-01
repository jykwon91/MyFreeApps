import { fetchDevices } from "@platform/core/auth/deviceSessions";
import { useDataExport } from "@platform/mobile";
import { API_BASE_URL } from "../constants/api";
import { DATA_EXPORT_FILE_PREFIX } from "../constants/dataExport";
import { session } from "../lib/session";

/** Downloads the account's export and opens the share sheet on it. A request first renews the sign-in the download skips. */
export function useExportMyData(): () => Promise<void> {
  return useDataExport({ apiBaseUrl: API_BASE_URL, session, filePrefix: DATA_EXPORT_FILE_PREFIX }, fetchDevices);
}
