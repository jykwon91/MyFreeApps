import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import api from "@/shared/lib/api";
import type { PublicWelcomeManualResponse } from "@/shared/types/welcome-manual/public-welcome-manual-response";
import WelcomeManualPreview from "@/app/features/welcome-manuals/WelcomeManualPreview";
import PublicWelcomeManualPinForm, {
  type PublicWelcomeManualUnlockError,
  type PublicWelcomeManualUnlockResult,
} from "@/app/features/welcome-manuals/PublicWelcomeManualPinForm";
import PublicWelcomeManualGateSkeleton from "@/app/features/welcome-manuals/PublicWelcomeManualGateSkeleton";
import {
  mapPublicPlacesToPreview,
  mapPublicSectionsToPreview,
} from "@/app/features/welcome-manuals/public-welcome-manual-preview-mapper";
import {
  GATE_PHASE,
  type GatePhase,
} from "@/app/features/welcome-manuals/public-welcome-manual-gate-phase";
import {
  unlockErrorKind,
  unlockFailureStatus,
} from "@/app/features/welcome-manuals/public-welcome-manual-unlock-error";

/**
 * Public, unauthenticated guest page for a shared welcome manual. The manual
 * holds Wi-Fi / check-in details, so nothing beyond the PIN form renders
 * until the guest submits the correct code. v1 intentionally has no guest
 * session — a page refresh re-prompts for the PIN. A link that was revoked,
 * or paused after too many wrong codes (a 404), shows the "ask your host"
 * state; any other failure (a 429 for too many tries from this network)
 * shows the PIN form with the error, since a retry can work.
 */
export default function PublicWelcomeManual() {
  const { token = "" } = useParams<{ token: string }>();
  const [phase, setPhase] = useState<GatePhase>(GATE_PHASE.LOADING);
  const [manual, setManual] = useState<PublicWelcomeManualResponse | null>(null);
  const [gateError, setGateError] = useState<PublicWelcomeManualUnlockError | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    api
      .get(`/public/welcome-manuals/${token}`)
      .then(() => {
        if (!cancelled) setPhase(GATE_PHASE.LOCKED);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const status = unlockFailureStatus(err);
        // Only a 404 means the link is dead. Anything else (too many tries from this
        // network, a server error) shows the form with what went wrong: a retry can work.
        if (status === 404) {
          setPhase(GATE_PHASE.NOT_ACTIVE);
          return;
        }
        setGateError(unlockErrorKind(status));
        setPhase(GATE_PHASE.LOCKED);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  async function handleUnlock(pin: string): Promise<PublicWelcomeManualUnlockResult> {
    try {
      const { data } = await api.post<PublicWelcomeManualResponse>(
        `/public/welcome-manuals/${token}/unlock`,
        { pin },
      );
      setManual(data);
      return { success: true };
    } catch (err) {
      const status = unlockFailureStatus(err);
      if (status === 404) {
        // Revoked, or paused after too many wrong codes, since the page opened:
        // no retry helps, so leave the form for the same "ask your host" state as the gate.
        setPhase(GATE_PHASE.NOT_ACTIVE);
        return { success: false };
      }
      return { success: false, error: unlockErrorKind(status) };
    }
  }

  if (manual) {
    return (
      <div className="min-h-screen bg-muted py-6 sm:py-12">
        <div className="mx-auto max-w-2xl px-4">
          <WelcomeManualPreview
            title={manual.title}
            introText={null}
            sections={mapPublicSectionsToPreview(manual.sections)}
            places={mapPublicPlacesToPreview(manual.places)}
          />
        </div>
      </div>
    );
  }

  if (phase === GATE_PHASE.LOADING) {
    return <PublicWelcomeManualGateSkeleton />;
  }

  if (phase === GATE_PHASE.NOT_ACTIVE) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-muted px-4">
        <div
          className="bg-card border rounded-lg p-8 w-full max-w-sm shadow-sm text-center"
          data-testid="public-welcome-manual-not-active"
        >
          <h1 className="text-xl font-semibold mb-2">This guide link isn't active</h1>
          <p className="text-sm text-muted-foreground">Ask your host for an updated link.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-muted px-4">
      <PublicWelcomeManualPinForm onSubmit={handleUnlock} initialError={gateError} />
    </div>
  );
}
