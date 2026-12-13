import type { ReactNode } from "react";

interface RaidPrepTickProps {
  checked: boolean;
  onToggle: () => void;
  children: ReactNode;
}

/** A to-do with a phone-sized tap target; the text is the checkbox's label. */
export default function RaidPrepTick({ checked, onToggle, children }: RaidPrepTickProps) {
  return (
    <label className="flex min-h-11 items-center gap-3 text-sm">
      <input type="checkbox" className="h-5 w-5 shrink-0" checked={checked} onChange={onToggle} />
      <span className={checked ? "text-muted-foreground line-through" : undefined}>{children}</span>
    </label>
  );
}
