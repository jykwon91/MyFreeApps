import { useEffect, useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { describeAuthError, isAlreadyVerifiedError } from "@platform/ui";
import { MailCheck } from "lucide-react";
import api from "@/lib/api";
import { VerifyState } from "@/constants/verifyState";

const NO_TOKEN_MESSAGE =
  "No verification token found in the link. Please check your email and try again.";

export default function VerifyEmail() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token");

  const [state, setState] = useState<VerifyState>(token ? VerifyState.VERIFYING : VerifyState.ERROR);
  const [errorMessage, setErrorMessage] = useState(token ? "" : NO_TOKEN_MESSAGE);

  useEffect(() => {
    if (!token) return;

    api
      .post("/auth/verify", { token })
      .then(() => setState(VerifyState.SUCCESS))
      .catch((err: unknown) => {
        if (isAlreadyVerifiedError(err)) {
          setState(VerifyState.SUCCESS);
          return;
        }
        setState(VerifyState.ERROR);
        setErrorMessage(describeAuthError(err));
      });
  }, [token]);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-muted/30 px-4">
      <div className="mb-8 flex flex-col items-center gap-2">
        <div className="w-12 h-12 rounded-xl bg-primary flex items-center justify-center">
          <MailCheck className="w-6 h-6 text-primary-foreground" aria-hidden />
        </div>
        <span className="text-xl font-semibold tracking-tight">__APP_DISPLAY_NAME__</span>
      </div>

      <div className="w-full max-w-sm bg-background border rounded-xl p-8 shadow-xs text-center">
        {state === VerifyState.VERIFYING && (
          <>
            <div className="flex justify-center mb-4">
              <div
                className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent"
                role="status"
                aria-label="Verifying your email"
              />
            </div>
            <p className="text-muted-foreground text-sm">Verifying your email...</p>
          </>
        )}

        {state === VerifyState.SUCCESS && (
          <>
            <h1 className="text-lg font-semibold mb-2">You're verified.</h1>
            <p className="text-sm text-muted-foreground mb-6">
              Your email has been verified. You can now sign in.
            </p>
            <Link
              to="/login"
              className="inline-block bg-primary text-primary-foreground rounded-md px-4 py-2 text-sm font-medium hover:bg-primary/90 min-h-[44px] leading-7"
            >
              Sign in
            </Link>
          </>
        )}

        {state === VerifyState.ERROR && (
          <>
            <h1 className="text-lg font-semibold mb-2">Couldn't verify</h1>
            <p className="text-destructive text-sm mb-6" role="alert">
              {errorMessage}
            </p>
            <p className="text-sm text-muted-foreground">
              Need a new link?{" "}
              <Link to="/login" className="text-primary hover:underline">
                Go to sign in
              </Link>{" "}
              and request a new verification email.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
