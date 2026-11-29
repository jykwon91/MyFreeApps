import * as Application from "expo-application";
import * as Device from "expo-device";
import { Platform } from "react-native";
import {
  CLIENT_ERROR_APP_VERSION_MAX_LENGTH,
  CLIENT_ERROR_APP_VERSION_PATTERN,
  CLIENT_ERROR_CODE_MAX_LENGTH,
  CLIENT_ERROR_CODE_PATTERN,
  CLIENT_ERROR_MESSAGE_MAX_LENGTH,
  CLIENT_ERROR_NO_MESSAGE,
  CLIENT_ERROR_SCREEN_MAX_LENGTH,
  CLIENT_ERROR_SCREEN_PATTERN,
  CLIENT_ERROR_STACK_MAX_LENGTH,
  CLIENT_ERROR_TAG_VALUE_MAX_LENGTH,
} from "@platform/core/constants/clientErrors";
import type { ClientErrorReport } from "@platform/core/types/clientError/client-error-report";
import type { ClientErrorTags } from "@platform/core/types/clientError/client-error-tags";
import { cutText } from "@platform/core/utils/cutText";
import { describeError } from "@platform/core/utils/describeError";
import { isClientErrorPlatform } from "@platform/core/utils/isClientErrorPlatform";
import { textIfValid } from "@platform/core/utils/textIfValid";
import type { ClientErrorInput } from "../types/ClientErrorInput";

function deviceTags(): ClientErrorTags {
  return {
    os_version: String(Platform.Version),
    device: Device.modelName ?? undefined,
    build: Application.nativeBuildVersion ?? undefined,
  };
}

function cutTags(tags: ClientErrorTags): ClientErrorTags {
  const cutDown: ClientErrorTags = {};
  for (const [key, value] of Object.entries(tags) as [keyof ClientErrorTags, string | undefined][]) {
    const kept = cutText(value, CLIENT_ERROR_TAG_VALUE_MAX_LENGTH);
    if (kept) cutDown[key] = kept;
  }
  return cutDown;
}

function messageOf({ description, error }: ClientErrorInput): string {
  const described = error === undefined ? undefined : describeError(error);
  const message = description && described ? `${description}: ${described}` : (description ?? described);
  return cutText(message, CLIENT_ERROR_MESSAGE_MAX_LENGTH) ?? CLIENT_ERROR_NO_MESSAGE;
}

/** The report for one error, cut to what the server accepts. Null on a platform the server doesn't know. */
export function buildClientErrorReport(input: ClientErrorInput, screen: string | null, now: Date): ClientErrorReport | null {
  if (!isClientErrorPlatform(Platform.OS)) return null;
  return {
    platform: Platform.OS,
    kind: input.kind,
    message: messageOf(input),
    stack: cutText(input.error instanceof Error ? input.error.stack : undefined, CLIENT_ERROR_STACK_MAX_LENGTH),
    app_version: textIfValid(Application.nativeApplicationVersion, CLIENT_ERROR_APP_VERSION_MAX_LENGTH, CLIENT_ERROR_APP_VERSION_PATTERN),
    screen: textIfValid(screen, CLIENT_ERROR_SCREEN_MAX_LENGTH, CLIENT_ERROR_SCREEN_PATTERN),
    error_code: textIfValid(input.code, CLIENT_ERROR_CODE_MAX_LENGTH, CLIENT_ERROR_CODE_PATTERN),
    tags: cutTags({ ...deviceTags(), ...input.tags }),
    occurred_at: now.toISOString(),
  };
}
