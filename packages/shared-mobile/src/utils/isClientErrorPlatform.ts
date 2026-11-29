import { CLIENT_ERROR_PLATFORMS } from "../constants/errorReporting";
import type { ClientErrorPlatform } from "../types/ClientErrorPlatform";

export function isClientErrorPlatform(os: string): os is ClientErrorPlatform {
  return (CLIENT_ERROR_PLATFORMS as readonly string[]).includes(os);
}
