import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { resendVerificationEmail } from "../auth/mobileAuthApi";
import { SessionContext } from "../auth/SessionContext";
import SignInScreen from "../components/SignInScreen";
import { SIGN_IN_LINKS } from "../constants/signInLinks";
import type { MobileSession } from "../types/MobileSession";
import type { SignInRegistrationProps } from "../types/SignInRegistrationProps";
import type { SessionState } from "../types/SessionState";
import type { SignInResult } from "../types/SignInResult";
import { forgetFocusedFields, lastFocusedField } from "../../test-support/focusedField";
import { SHOWN } from "../../test-support/shown";
import { fieldLabel } from "../../test-support/fieldLabelPattern";

jest.mock("../auth/mobileAuthApi", () => ({
  ...jest.requireActual("../auth/mobileAuthApi"),
  resendVerificationEmail: jest.fn(),
}));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));

const SIGNED_OUT: SessionState = { status: "signedOut", endedByServer: false, lastEmail: "kept@example.com" };
const SIGNED_IN: SessionState = { status: "signedIn", email: "me@example.com", sessionId: "s" };

function fakeSession(signIn: jest.Mock<Promise<SignInResult>>, initial: SessionState): MobileSession {
  let state = initial;
  const listeners = new Set<() => void>();
  return {
    signIn: async (credentials: unknown) => {
      const result = await signIn(credentials);
      if (result.outcome === "signedIn") {
        state = SIGNED_IN;
        listeners.forEach((listener) => listener());
      }
      return result;
    },
    getState: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  } as unknown as MobileSession;
}

async function renderScreen(
  signIn: jest.Mock<Promise<SignInResult>>,
  onSignedIn = jest.fn(),
  initial: SessionState = SIGNED_OUT,
  registration: SignInRegistrationProps = { onCreateAccount: jest.fn() },
) {
  await render(
    <SessionContext.Provider value={fakeSession(signIn, initial)}>
      <SignInScreen appName="MyRecipes" onForgotPassword={jest.fn()} onSignedIn={onSignedIn} {...registration} />
    </SessionContext.Provider>,
  );
  return onSignedIn;
}

async function fillAndSubmit(password = "secret") {
  await fireEvent.changeText(screen.getByLabelText("Email"), "  me@example.com ");
  await fireEvent.changeText(screen.getByLabelText("Password"), password);
  await fireEvent.press(screen.getByRole("button", { name: "Sign in" }));
}

const failed = (failure: string) => ({ outcome: "failed", failure }) as SignInResult;
const resend = jest.mocked(resendVerificationEmail);
const RESEND = { name: "Resend verification email" };

beforeEach(() => resend.mockReset());

describe("SignInScreen", () => {
  it("fills in the email it last knew", async () => {
    await renderScreen(jest.fn());
    expect(screen.getByLabelText("Email").props.value).toBe("kept@example.com");
  });

  it("explains an empty form rather than sending it", async () => {
    const signIn = jest.fn();
    await renderScreen(signIn);
    await fireEvent.changeText(screen.getByLabelText("Email"), "");
    await fireEvent.press(screen.getByRole("button", { name: "Sign in" }));
    expect(screen.getByText("Enter your email.", SHOWN)).toBeTruthy();
    expect(screen.getByText("Enter your password.", SHOWN)).toBeTruthy();
    expect(signIn).not.toHaveBeenCalled();
  });

  it("signs in with a trimmed email and an untouched password", async () => {
    const signIn = jest.fn().mockResolvedValue({ outcome: "signedIn" });
    const onSignedIn = await renderScreen(signIn);
    await fillAndSubmit(" spaced ");
    expect(signIn).toHaveBeenCalledWith({ email: "me@example.com", password: " spaced ", totpCode: undefined });
    expect(onSignedIn).toHaveBeenCalledTimes(1);
  });

  it("moves from the email to the password, then signs in, from the keyboard", async () => {
    forgetFocusedFields();
    const signIn = jest.fn().mockResolvedValue({ outcome: "signedIn" });
    await renderScreen(signIn);
    await fireEvent(screen.getByLabelText("Email"), "submitEditing");
    expect(lastFocusedField()).toBe("Password");

    await fireEvent.changeText(screen.getByLabelText("Password"), "secret");
    await fireEvent(screen.getByLabelText("Password"), "submitEditing");
    expect(signIn).toHaveBeenCalledWith({ email: "kept@example.com", password: "secret", totpCode: undefined });
  });

  it("signs in once when Return is followed by a tap on Sign in, and shows it signing in", async () => {
    let answer = (_result: SignInResult): void => undefined;
    const signIn = jest.fn(() => new Promise<SignInResult>((resolve) => (answer = resolve)));
    await renderScreen(signIn);
    await fireEvent.changeText(screen.getByLabelText("Email"), "me@example.com");
    await fireEvent.changeText(screen.getByLabelText("Password"), "secret");
    await fireEvent(screen.getByLabelText("Password"), "submitEditing");

    expect(screen.getByTestId("loading-button-spinner")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Signing in..." }));
    expect(signIn).toHaveBeenCalledTimes(1);
    await act(async () => answer({ outcome: "signedIn" }));
  });

  it("signs in once when Sign in is tapped and then Return pressed", async () => {
    let answer = (_result: SignInResult): void => undefined;
    const signIn = jest.fn(() => new Promise<SignInResult>((resolve) => (answer = resolve)));
    await renderScreen(signIn);
    await fireEvent.changeText(screen.getByLabelText("Email"), "me@example.com");
    await fireEvent.changeText(screen.getByLabelText("Password"), "secret");
    await fireEvent.press(screen.getByRole("button", { name: "Sign in" }));
    await fireEvent(screen.getByLabelText("Password"), "submitEditing");
    expect(signIn).toHaveBeenCalledTimes(1);
    await act(async () => answer({ outcome: "signedIn" }));
  });

  it("closes straight away when reached already signed in", async () => {
    const onSignedIn = jest.fn();
    await renderScreen(jest.fn(), onSignedIn, SIGNED_IN);
    expect(onSignedIn).toHaveBeenCalledTimes(1);
  });

  it("shows and hides the password", async () => {
    await renderScreen(jest.fn());
    expect(screen.getByLabelText("Password").props.secureTextEntry).toBe(true);
    await fireEvent.press(screen.getByRole("button", { name: "Show password" }));
    expect(screen.getByLabelText("Password").props.secureTextEntry).toBe(false);
    await fireEvent.press(screen.getByRole("button", { name: "Hide password" }));
    expect(screen.getByLabelText("Password").props.secureTextEntry).toBe(true);
  });

  it.each([
    ["bad_credentials", "That email or password isn't right. Check them and try again."],
    ["rate_limited", "Too many attempts. Wait a few minutes, then try again."],
    ["unreachable", "Can't reach MyRecipes. Check your connection and try again."],
    ["not_verified", "Verify your email before signing in."],
    ["storage", "Your phone couldn't save your sign-in, so you're not signed in. Try again."],
    ["unexpected", "Something went wrong. Please try again."],
  ])("explains %s", async (failure, message) => {
    await renderScreen(jest.fn().mockResolvedValue(failed(failure)));
    await fillAndSubmit();
    expect(screen.getByText(message, { ...SHOWN, exact: false })).toBeTruthy();
    expect(screen.getByLabelText(fieldLabel("Password")).props.value).toBe("secret");
  });

  describe("resending the verification email", () => {
    it.each(["bad_credentials", "rate_limited", "unreachable", "unexpected"])("isn't offered for %s", async (failure) => {
      await renderScreen(jest.fn().mockResolvedValue(failed(failure)));
      await fillAndSubmit();
      expect(screen.queryByRole("button", RESEND)).toBeNull();
    });

    it("sends it to the address that couldn't sign in, then says so", async () => {
      let answer: (outcome: "sent") => void = () => {};
      resend.mockReturnValue(new Promise((resolve) => (answer = resolve)));
      await renderScreen(jest.fn().mockResolvedValue(failed("not_verified")));
      await fillAndSubmit();
      await fireEvent.changeText(screen.getByLabelText("Email"), "typo@example.com");
      await fireEvent.press(screen.getByRole("button", RESEND));

      expect(resend).toHaveBeenCalledWith("me@example.com");
      const busy = screen.getByRole("button", { name: /Sending/ });
      expect(busy.props.accessibilityState).toMatchObject({ busy: true, disabled: true });

      await act(async () => answer("sent"));
      expect(screen.getByText("Verification email sent. Check your inbox.")).toBeTruthy();
      expect(screen.queryByRole("button", RESEND)).toBeNull();
    });

    it.each([
      ["rate_limited", "Too many requests. Wait a few minutes, then try again."],
      ["failed", "Couldn't resend right now. Try again shortly."],
    ] as const)("explains %s and lets them try again", async (outcome, message) => {
      resend.mockResolvedValueOnce(outcome).mockResolvedValueOnce("sent");
      await renderScreen(jest.fn().mockResolvedValue(failed("not_verified")));
      await fillAndSubmit();
      await fireEvent.press(screen.getByRole("button", RESEND));
      expect(await screen.findByText(message)).toBeTruthy();

      await fireEvent.press(screen.getByRole("button", RESEND));
      expect(await screen.findByText("Verification email sent. Check your inbox.")).toBeTruthy();
      expect(screen.queryByText(message, SHOWN)).toBeNull();
    });
  });

  it("explains an invite-only app instead of linking to a sign-up page", async () => {
    await renderScreen(jest.fn(), jest.fn(), SIGNED_OUT, { registration: "invite_only" });
    expect(screen.getByText("MyRecipes is invite-only. Use the link in your invite email to create an account.")).toBeTruthy();
    expect(screen.queryByRole("link", { name: /Create an account/ })).toBeNull();
    expect(screen.getByRole("link", { name: /Forgot your password/ })).toBeTruthy();
  });

  describe("the app's own sign-up and reset screens", () => {
    async function renderWithScreens(registration: SignInRegistrationProps) {
      const onForgotPassword = jest.fn();
      await render(
        <SessionContext.Provider value={fakeSession(jest.fn(), SIGNED_OUT)}>
          <SignInScreen appName="MyRecipes" onForgotPassword={onForgotPassword} onSignedIn={jest.fn()} {...registration} />
        </SessionContext.Provider>,
      );
      return onForgotPassword;
    }

    it("opens them in the app", async () => {
      const onCreateAccount = jest.fn();
      const onForgotPassword = await renderWithScreens({ onCreateAccount });
      await fireEvent.press(screen.getByRole("link", { name: SIGN_IN_LINKS.forgotPassword }));
      await fireEvent.press(screen.getByRole("link", { name: SIGN_IN_LINKS.createAccount }));
      expect(onForgotPassword).toHaveBeenCalledTimes(1);
      expect(onCreateAccount).toHaveBeenCalledTimes(1);
    });

    it("still explains an invite-only app instead of offering sign-up", async () => {
      await renderWithScreens({ registration: "invite_only" });
      expect(screen.getByText("MyRecipes is invite-only. Use the link in your invite email to create an account.")).toBeTruthy();
      expect(screen.queryByRole("link", { name: /Create an account/ })).toBeNull();
      expect(screen.getByRole("link", { name: SIGN_IN_LINKS.forgotPassword })).toBeTruthy();
    });

    it("has no link that leaves the app", async () => {
      await renderWithScreens({ onCreateAccount: jest.fn() });
      expect(screen.getAllByRole("link")).toHaveLength(2);
      expect(screen.queryByText(/on the website/)).toBeNull();
    });
  });

  describe("second factor", () => {
    async function reachCodeStep(signIn: jest.Mock<Promise<SignInResult>>) {
      signIn.mockResolvedValueOnce({ outcome: "totpRequired" });
      const onSignedIn = await renderScreen(signIn);
      await fillAndSubmit();
      return onSignedIn;
    }

    it("sends the code with the same email and password", async () => {
      const signIn = jest.fn();
      const onSignedIn = await reachCodeStep(signIn);
      signIn.mockResolvedValueOnce({ outcome: "signedIn" });

      await fireEvent.changeText(screen.getByLabelText("Authentication code"), "123 456");
      await fireEvent.press(screen.getByRole("button", { name: "Verify" }));

      expect(signIn).toHaveBeenLastCalledWith({ email: "me@example.com", password: "secret", totpCode: "123456" });
      expect(onSignedIn).toHaveBeenCalledTimes(1);
    });

    it("never sends a code on its own", async () => {
      const signIn = jest.fn();
      await reachCodeStep(signIn);
      await fireEvent.changeText(screen.getByLabelText("Authentication code"), "123456");
      expect(signIn).toHaveBeenCalledTimes(1);
    });

    it("clears a wrong code and explains it", async () => {
      const signIn = jest.fn();
      await reachCodeStep(signIn);
      signIn.mockResolvedValueOnce(failed("invalid_totp"));
      await fireEvent.changeText(screen.getByLabelText("Authentication code"), "123456");
      await fireEvent.press(screen.getByRole("button", { name: "Verify" }));
      expect(screen.getByText(/Each code works once/, SHOWN)).toBeTruthy();
      expect(screen.getByLabelText(fieldLabel("Authentication code")).props.value).toBe("");
    });

    it("takes a recovery code", async () => {
      const signIn = jest.fn();
      await reachCodeStep(signIn);
      signIn.mockResolvedValueOnce({ outcome: "signedIn" });
      await fireEvent.press(screen.getByRole("button", { name: "Use a recovery code instead" }));
      await fireEvent.changeText(screen.getByLabelText("Recovery code"), "ab12-cd34");
      await fireEvent.press(screen.getByRole("button", { name: "Verify" }));
      expect(signIn).toHaveBeenLastCalledWith(expect.objectContaining({ totpCode: "AB12CD34" }));
    });

    it("keeps the rate-limit message on the code step", async () => {
      const signIn = jest.fn();
      await reachCodeStep(signIn);
      signIn.mockResolvedValueOnce(failed("rate_limited"));
      await fireEvent.changeText(screen.getByLabelText("Authentication code"), "123456");
      await fireEvent.press(screen.getByRole("button", { name: "Verify" }));
      expect(screen.getByText(/Too many attempts/)).toBeTruthy();
      expect(screen.getByLabelText("Authentication code")).toBeTruthy();
    });

    it("goes back to the password if it stopped working", async () => {
      const signIn = jest.fn();
      await reachCodeStep(signIn);
      signIn.mockResolvedValueOnce(failed("bad_credentials"));
      await fireEvent.changeText(screen.getByLabelText("Authentication code"), "123456");
      await fireEvent.press(screen.getByRole("button", { name: "Verify" }));
      expect(screen.getByText(/isn't right/, SHOWN)).toBeTruthy();
      expect(screen.getByLabelText("Email").props.value.trim()).toBe("me@example.com");
    });

    it("goes back keeping what was typed", async () => {
      const signIn = jest.fn();
      await reachCodeStep(signIn);
      await act(async () => {
        await fireEvent.press(screen.getByRole("button", { name: "Back" }));
      });
      expect(screen.getByLabelText("Password").props.value).toBe("secret");
    });
  });
});
