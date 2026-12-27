import { AlertTriangle } from "lucide-react";
import { describeClassifierCode } from "@/lib/review/describeClassifierCode";

interface ClassifierFlagsProps {
  codes: readonly string[];
}

/** Why the classifier left a suggestion blank or overrode its answer; nothing when it raised no flags. */
export default function ClassifierFlags({ codes }: ClassifierFlagsProps) {
  if (codes.length === 0) return null;
  return (
    <div className="px-3 pb-3" role="status" data-testid="classifier-flags">
      <p className="flex items-center gap-1.5 text-xs font-medium text-amber-600 dark:text-amber-400">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden />
        Classifier flags
      </p>
      <ul className="mt-1 list-disc pl-5 space-y-0.5 text-xs text-muted-foreground">
        {codes.map((code) => (
          <li key={code} title={code}>
            {describeClassifierCode(code)}
          </li>
        ))}
      </ul>
    </div>
  );
}
