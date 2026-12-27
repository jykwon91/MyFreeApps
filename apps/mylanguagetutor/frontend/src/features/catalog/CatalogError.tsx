import { AlertBox } from "@platform/ui";
import { CATALOG_COPY } from "@mylanguagetutor/api-client/constants/catalogCopy";

interface CatalogErrorProps {
  onRetry: () => void;
  /** What failed to load; the scenario list's by default. */
  message?: string;
}

export default function CatalogError({ onRetry, message = CATALOG_COPY.loadFailed }: CatalogErrorProps) {
  return (
    <AlertBox variant="error">
      <div className="flex items-center justify-between gap-3">
        <span role="alert">{message}</span>
        <button
          type="button"
          onClick={onRetry}
          className="min-h-[44px] rounded-md px-3 font-medium underline"
        >
          {CATALOG_COPY.retry}
        </button>
      </div>
    </AlertBox>
  );
}
