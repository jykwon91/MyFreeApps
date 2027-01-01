import { randomUUID } from "crypto";

/** Lowercase words joined by single hyphens. platform_shared.testing.scrub_proof_marker keeps the same rule. */
const MARKER_PREFIX = /^[a-z]+(?:-[a-z]+)*$/;

/**
 * A unique text for a test to throw in an error and find the stored report by: the prefix plus 32 random hex
 * digits. The server scrubs a report's text before it keeps it, and a hyphenated uuid is sometimes rewritten
 * (its digits can read as an EIN), which would make the lookup find nothing and leave the report behind.
 * Hex digits with no hyphens are never rewritten. A conformance test (test_conformance_client_errors.py) checks that
 * this matches the Python helper and that every spec that looks a report up uses it.
 */
export function scrubProofMarker(prefix: string): string {
  if (!MARKER_PREFIX.test(prefix)) {
    throw new Error(`A marker prefix is lowercase words joined by single hyphens (like "auth-chain"); got "${prefix}".`);
  }
  return `${prefix}-${randomUUID().replace(/-/g, "")}`;
}
