/** A wait for the app to be in the foreground that can be called off. */
export interface AppActiveWait {
  active: Promise<void>;
  cancel: () => void;
}
