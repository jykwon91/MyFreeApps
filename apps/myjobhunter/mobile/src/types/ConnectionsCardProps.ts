import type { ComponentRef, RefObject } from "react";
import type { Text } from "react-native";

export interface ConnectionsCardProps {
  /** The card's heading, which the screen reader is sent to when the line above the list jumps here. */
  headingRef: RefObject<ComponentRef<typeof Text> | null>;
}
