export interface DeleteAccountScreenProps {
  /** Says what this app's account holds, since that differs between apps. */
  warning: string;
  /**
   * Awaited only once the server has confirmed the deletion, before the phone is signed out (never on an unconfirmed answer: a session also ends with the account still alive):
   * for what the app keeps on the phone for that account, which must not reach whoever signs in next. Gets the
   * deleted account's email, since the session no longer says. A rejection is reported and signing out goes ahead.
   */
  onLeaving?: (accountEmail: string) => Promise<void>;
  /** The phone has no network: says so, and Delete stays off, since a send that can't leave would read as unconfirmed. */
  isOffline?: boolean;
}
