interface TabBadgeProps {
  badge: string;
  /** Read after the badge by screen readers only. */
  context: string | undefined;
  className: string;
}

/**
 * A tab's count or status, after its label. `relative` keeps the sr-only
 * context (absolutely placed) inside a tab strip that scrolls sideways.
 */
export default function TabBadge({ badge, context, className }: TabBadgeProps) {
  const contextText = context === undefined ? null : <span className="sr-only">{context}</span>;
  return (
    <span className={`relative ${className}`} data-testid="tab-badge">
      {badge}
      {contextText === null ? null : " "}
      {contextText}
    </span>
  );
}
