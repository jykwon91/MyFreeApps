interface LiveRegionProps {
  message: string;
}

/** The page's one polite status region, for screen readers only. */
export default function LiveRegion({ message }: LiveRegionProps) {
  return (
    <p role="status" aria-live="polite" className="sr-only" data-testid="page-status">
      {message}
    </p>
  );
}
