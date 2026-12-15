/** " (needs 150)" after a herb or ore your skill is too low for. */
export default function GatheringLockedNote({ needs }: { needs: number | null }) {
  if (needs === null) return null;
  return <span className="text-red-600 dark:text-red-400"> (needs {needs})</span>;
}
