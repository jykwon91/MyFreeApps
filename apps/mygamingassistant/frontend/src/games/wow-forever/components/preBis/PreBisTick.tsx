interface PreBisTickProps {
  label: string;
  checked: boolean;
  /** Ticked because the selected character wears it: can't be unticked here. */
  worn?: boolean;
  onToggle: () => void;
}

/** "I have it", at a phone-sized tap target. */
export default function PreBisTick({ label, checked, worn = false, onToggle }: PreBisTickProps) {
  return (
    <label className="inline-flex min-h-11 items-center gap-2 text-sm">
      <input type="checkbox" className="h-5 w-5" aria-label={`I have ${label}`} checked={checked || worn} disabled={worn} onChange={onToggle} />
      {worn ? "Wearing it" : "Have it"}
    </label>
  );
}
