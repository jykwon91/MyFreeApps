import type { ComponentRef, Ref } from "react";
import type { TextInput } from "react-native";

export interface TypedComposerProps {
  label: string;
  placeholder: string;
  /** A turn is streaming: Send shows that and waits. */
  busy: boolean;
  /** False while the check that gates starting the conversation is not done: Send and the microphone wait. */
  canSend: boolean;
  onSend: (text: string) => void;
  /** The learner typed: keeps the screen awake. */
  onActivity: () => void;
  /**
   * What the learner last sent, when the turn failed before it had a bubble in the transcript (the check was refused,
   * the connection was down, the session was gone): it goes back into the field so nothing they typed is lost, and
   * leaves it again when "Try again" sends it.
   */
  restore?: string;
  inputRef: Ref<ComponentRef<typeof TextInput>>;
}
