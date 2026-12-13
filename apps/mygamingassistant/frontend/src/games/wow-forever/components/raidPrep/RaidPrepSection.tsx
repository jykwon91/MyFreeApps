import type { ReactNode } from "react";

interface RaidPrepSectionProps {
  id: string;
  step: number;
  title: string;
  /** e.g. "2 / 6 done"; null when there's nothing to tick. */
  progress?: string | null;
  children: ReactNode;
}

/** One numbered stage of getting ready, in the order to do them. */
export default function RaidPrepSection({ id, step, title, progress = null, children }: RaidPrepSectionProps) {
  return (
    <section id={id} data-testid={`raid-prep-${id}`} className="scroll-mt-4 space-y-3">
      <h2 className="flex flex-wrap items-baseline gap-x-2 text-lg font-semibold">
        {step}. {title}
        {progress ? <span className="text-sm font-normal text-muted-foreground">{progress}</span> : null}
      </h2>
      {children}
    </section>
  );
}
