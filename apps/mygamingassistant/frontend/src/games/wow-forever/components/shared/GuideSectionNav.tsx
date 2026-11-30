import type { ReactNode } from "react";

interface GuideSectionNavProps {
  sections: readonly {
    id: string;
    label: string;
    /** Sits before the label. */
    icon?: ReactNode;
    /** A quieter word after the label. */
    detail?: string;
  }[];
  /** The nav's name for screen readers. */
  label?: string;
  /** On a phone, one row that scrolls sideways instead of wrapping (for long lists). */
  oneRow?: boolean;
}

/** Jump-link strip rendered at the top of Gold, Professions and similar WoW Forever pages. */
export default function GuideSectionNav({ sections, label = "Page sections", oneRow = false }: GuideSectionNavProps) {
  const layout = oneRow ? "flex gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0" : "flex flex-wrap gap-2";
  return (
    <nav aria-label={label} className={layout}>
      {sections.map((s) => (
        <a
          key={s.id}
          href={`#${s.id}`}
          className="shrink-0 rounded-full border bg-card px-3 py-2 text-sm hover:bg-muted/40 transition-colors min-h-[44px] inline-flex items-center"
        >
          {s.icon}
          {s.label}
          {s.detail ? <span className="ml-1.5 text-xs text-muted-foreground">{s.detail}</span> : null}
        </a>
      ))}
    </nav>
  );
}
