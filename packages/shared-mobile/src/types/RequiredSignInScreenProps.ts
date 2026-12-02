import type { SignInRegistrationProps } from "./SignInRegistrationProps";

export type RequiredSignInScreenProps = SignInRegistrationProps & {
  appName: string;
  /** Opens the app's own forgot-password screen. */
  onForgotPassword: () => void;
};
