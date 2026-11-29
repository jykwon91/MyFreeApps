import { CLIENT_ERROR_PLATFORMS } from "../constants/clientErrors";
import type { ClientErrorPlatform } from "../types/clientError/client-error-platform";

export function isClientErrorPlatform(os: string): os is ClientErrorPlatform {
  return (CLIENT_ERROR_PLATFORMS as readonly string[]).includes(os);
}
