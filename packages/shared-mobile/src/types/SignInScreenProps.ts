import type { RequiredSignInScreenProps } from "./RequiredSignInScreenProps";

export type SignInScreenProps = RequiredSignInScreenProps & {
  onSignedIn?: () => void;
};
