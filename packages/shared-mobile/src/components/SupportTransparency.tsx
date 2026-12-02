import { useState } from "react";
import type { SupportTransparencyProps } from "../types/SupportTransparencyProps";
import SupportTransparencyCard from "./SupportTransparencyCard";

/** The running-costs card. Trying again starts the card over, which asks for the figures again. */
export default function SupportTransparency({ apiBaseUrl }: SupportTransparencyProps) {
  const [attempt, setAttempt] = useState(0);
  return <SupportTransparencyCard apiBaseUrl={apiBaseUrl} key={attempt} onRetry={() => setAttempt((count) => count + 1)} />;
}
