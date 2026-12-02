/**
 * How sign-in treats new accounts. An open app must open its own sign-up screen; an invite-only app has
 * nothing to open and shows a note instead. The app can't leave sign-up unhandled.
 */
export type SignInRegistrationProps =
  | { registration: "invite_only"; onCreateAccount?: undefined }
  | {
      /** Defaults to "open". */
      registration?: "open";
      /** Opens the app's own sign-up screen. */
      onCreateAccount: () => void;
    };
