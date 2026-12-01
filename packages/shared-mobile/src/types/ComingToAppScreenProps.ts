import type { WebPath } from "./WebPath";

export interface ComingToAppScreenProps {
  title: string;
  /** The heading over the text, when the screen header already names the screen. Defaults to the title. */
  heading?: string;
  /** What the screen will have, when the screen header's own name doesn't say enough. */
  body?: string;
  /** Where this is on the website, until the app has its own screen. */
  webPath: WebPath;
  webBaseUrl: string;
}
