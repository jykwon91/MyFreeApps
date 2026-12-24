import { TOO_MANY_TRIES_COPY } from "@platform/core/constants/tooManyTries";

/** A signed-out page whose first request got a 429: the link may be fine, so say to wait, not that it's dead. */
export default function TooManyTriesNotice() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-muted px-4">
      <div
        className="bg-card border rounded-lg p-8 w-full max-w-sm shadow-sm text-center"
        data-testid="too-many-tries"
        role="status"
      >
        <h1 className="text-xl font-semibold mb-2">{TOO_MANY_TRIES_COPY.title}</h1>
        <p className="text-sm text-muted-foreground">{TOO_MANY_TRIES_COPY.body}</p>
      </div>
    </div>
  );
}
