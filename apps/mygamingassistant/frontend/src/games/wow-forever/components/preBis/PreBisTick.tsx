import type { OwnershipStatus } from "@mygamingassistant/api-client/wow/types/owned/ownershipStatus";

interface PreBisTickProps {
  label: string;
  /** Ticked by the player. */
  checked: boolean;
  /** What the character's worn gear and saved bags say; worn and carried are ticked for you and can't be unticked here. */
  status?: OwnershipStatus;
  onToggle: () => void;
}

function text(status: OwnershipStatus, checked: boolean): string {
  if (status === "equipped") return "Wearing it";
  if (status === "carried") return "In bags or bank";
  if (checked) return "Have it (you ticked)";
  return status === "missing" ? "Don't have it" : "Have it";
}

/** "I have it", at a phone-sized tap target. */
export default function PreBisTick({ label, checked, status = "unknown", onToggle }: PreBisTickProps) {
  const auto = status === "equipped" || status === "carried";
  return (
    <label className="inline-flex min-h-11 items-center gap-2 text-sm" data-ownership={status}>
      <input type="checkbox" className="h-5 w-5" aria-label={`I have ${label}`} checked={checked || auto} disabled={auto} onChange={onToggle} />
      {text(status, checked)}
    </label>
  );
}
