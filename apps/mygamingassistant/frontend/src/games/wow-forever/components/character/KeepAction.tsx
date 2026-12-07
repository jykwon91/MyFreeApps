import type { ReactNode } from "react";
import { Button } from "@platform/ui";

interface KeepActionProps {
  children: ReactNode;
  /** What pressing it does and keeps. */
  note: string;
  onClick: () => void;
}

/** An outlined button with what it does written under it. */
export default function KeepAction({ children, note, onClick }: KeepActionProps) {
  return (
    <div className="space-y-1">
      <Button type="button" variant="secondary" size="sm" onClick={onClick} className="min-h-[44px] sm:min-h-[36px]">
        {children}
      </Button>
      <p className="text-xs text-muted-foreground">{note}</p>
    </div>
  );
}
