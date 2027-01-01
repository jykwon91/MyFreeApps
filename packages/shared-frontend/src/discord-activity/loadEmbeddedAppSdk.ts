import type * as EmbeddedAppSdk from "@discord/embedded-app-sdk";
import { memoizeUntilFailure } from "@platform/core/utils/memoizeUntilFailure";

/** The `@discord/embedded-app-sdk` module namespace. */
export type EmbeddedAppSdkModule = typeof EmbeddedAppSdk;

/** A constructed `DiscordSDK` client. */
export type DiscordSdkClient = InstanceType<EmbeddedAppSdkModule["DiscordSDK"]>;

/**
 * Load the Discord Embedded App SDK on demand.
 *
 * This dynamic `import()` is the ONLY place the SDK is referenced as a value,
 * so bundlers split it into its own chunk that is fetched only inside a
 * Discord Activity — the normal website never downloads it, and apps that
 * never call this never bundle it. Keep every other SDK reference type-only.
 * A failed load is not cached, so a later call can retry.
 */
export const loadEmbeddedAppSdk = memoizeUntilFailure((): Promise<EmbeddedAppSdkModule> => import("@discord/embedded-app-sdk"));
