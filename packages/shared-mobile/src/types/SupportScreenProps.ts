export interface SupportScreenProps {
  /** The app's API address, where the shared `/transparency` figures are read from. */
  apiBaseUrl: string;
  /** The Ko-fi page to donate on. Leave out until there is one, and the button says donations are coming. */
  kofiUrl?: string;
  /** The inspiration video's YouTube ID. Leave out for a "coming soon" note. */
  youtubeVideoId?: string;
  /** False for an app that can't read the shared figures. */
  showTransparency?: boolean;
}
