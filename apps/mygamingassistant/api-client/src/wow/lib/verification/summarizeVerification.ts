import type { VerificationManifest } from "../../types/verification/verificationManifest";
import type { VerificationSummary } from "../../types/verification/verificationSummary";

export function summarizeVerification(manifest: VerificationManifest): VerificationSummary {
  const unconfirmed = manifest.missing.length + Object.keys(manifest.differs).length;
  return { apiBuild: manifest.apiBuild, checked: manifest.checked, confirmed: manifest.checked - unconfirmed };
}
