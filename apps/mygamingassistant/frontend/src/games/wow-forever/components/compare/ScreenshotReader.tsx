import { useState } from "react";
import { AlertBox, LoadingButton } from "@platform/ui";
import ScreenshotDropTarget from "@/games/wow-forever/components/compare/ScreenshotDropTarget";
import ScreenshotPreview from "@/games/wow-forever/components/compare/ScreenshotPreview";
import ScreenshotReaderOpenInBrowser from "@/games/wow-forever/components/compare/ScreenshotReaderOpenInBrowser";
import TurnstileField from "@/games/wow-forever/components/shared/TurnstileField";
import { useExtractItemMutation } from "@mygamingassistant/api-client/wow/api/wowItemsApi";
import { useTurnstileToken } from "@mygamingassistant/api-client/wow/hooks/useTurnstileToken";
import { isScreenshotReaderBrowserOnly, isScreenshotReaderOffered } from "@/games/wow-forever/lib/itemReaderAvailability";
import { itemReaderErrorMessage } from "@/games/wow-forever/lib/itemReaderErrorMessage";
import type { ItemExtractionResponse } from "@mygamingassistant/api-client/wow/types/extractionResponse";

interface ScreenshotReaderProps {
  onRead: (response: ItemExtractionResponse) => void;
}

const ACCEPTED_TYPES = "image/png,image/jpeg,image/webp";
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/**
 * Read an item from a screenshot with AI. Open to everyone, but each read
 * spends API money, so the backend gates it with a Cloudflare Turnstile check,
 * a per-IP limit and a shared daily budget. When any of those says no, the
 * message points back to pasting tooltip text copied from a website.
 */
export default function ScreenshotReader({ onRead }: ScreenshotReaderProps) {
  const [file, setFile] = useState<File | null>(null);
  // The shown screenshot has been read into the item — kept on screen so it can be checked.
  const [wasRead, setWasRead] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Turnstile tokens are single-use: every read gets a fresh one.
  const turnstile = useTurnstileToken();
  const { needsToken, token } = turnstile;
  const [extractItem, { isLoading }] = useExtractItemMutation();

  if (!isScreenshotReaderOffered()) {
    return (
      <AlertBox variant="info">
        Reading screenshots isn't switched on for this site. Paste tooltip text copied from a website instead.
      </AlertBox>
    );
  }

  if (isScreenshotReaderBrowserOnly()) return <ScreenshotReaderOpenInBrowser />;

  function choose(next: File) {
    if (next.size > MAX_IMAGE_BYTES) {
      setError("That image is over 5 MB — crop it to just the tooltip.");
      return;
    }
    setError(null);
    setWasRead(false);
    setFile(next);
  }

  function remove() {
    setFile(null);
    setWasRead(false);
    setError(null);
  }

  async function read() {
    if (!file) return;
    setError(null);
    try {
      onRead(await extractItem({ image: file, turnstileToken: token || undefined }).unwrap());
      setWasRead(true);
    } catch (err) {
      setError(itemReaderErrorMessage(err));
    } finally {
      turnstile.reset();
    }
  }

  const waitingForCheck = needsToken && !token;

  return (
    <div className="space-y-2">
      {file && <ScreenshotPreview file={file} wasRead={wasRead} disabled={isLoading} onRemove={remove} />}
      {!file && (
        <ScreenshotDropTarget accept={ACCEPTED_TYPES} disabled={isLoading} onImage={choose} onProblem={setError} />
      )}
      {needsToken && (
        <TurnstileField
          resetKey={turnstile.resetKey}
          expired={turnstile.expired}
          onVerify={turnstile.onVerify}
          onExpire={turnstile.onExpire}
          onRetry={turnstile.reset}
        />
      )}
      {!wasRead && (
        <LoadingButton
          isLoading={isLoading}
          loadingText="Reading screenshot..."
          disabled={!file || waitingForCheck}
          onClick={read}
          size="sm"
        >
          Read screenshot
        </LoadingButton>
      )}
      <p className="text-xs text-muted-foreground">
        {waitingForCheck ? "Complete the quick human check above to enable reading. " : null}
        Screenshot reading uses AI on a small shared daily budget. If it's busy or unavailable, paste tooltip text
        copied from a website instead.
      </p>
      {error ? <AlertBox variant="error">{error}</AlertBox> : null}
    </div>
  );
}
