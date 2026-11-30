import type { PressHandler } from "@platform/mobile";

export interface WorkspaceMessageProps {
  heading: string;
  body: string;
  action: { label: string; onPress: PressHandler };
  canSignOut?: boolean;
}
