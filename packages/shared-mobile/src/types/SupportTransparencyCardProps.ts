export interface SupportTransparencyCardProps {
  apiBaseUrl: string;
  /** Called to ask for the figures again, after they couldn't be read. */
  onRetry: () => void;
}
