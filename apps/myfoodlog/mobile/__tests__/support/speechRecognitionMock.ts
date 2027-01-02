import { act } from "@testing-library/react-native";
import { useEffect } from "react";

type Listener = (event: unknown) => void;
const listeners = new Map<string, Set<Listener>>();

/** The phone's speech recognizer, as a test can drive it: `hearEvent` is the phone saying something. */
export const speechModule = {
  isRecognitionAvailable: jest.fn(() => true),
  supportsOnDeviceRecognition: jest.fn(() => true),
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  start: jest.fn(),
  stop: jest.fn(),
  abort: jest.fn(),
  setAudioSessionActiveIOS: jest.fn(),
};

export function useSpeechRecognitionEvent(name: string, listener: Listener): void {
  useEffect(() => {
    const set = listeners.get(name) ?? new Set<Listener>();
    set.add(listener);
    listeners.set(name, set);
    return () => void set.delete(listener);
  }, [name, listener]);
}

export async function hearEvent(name: string, event: unknown = {}): Promise<void> {
  await act(async () => {
    for (const listener of listeners.get(name) ?? []) listener(event);
  });
}

export const speechRecognitionMock = { ExpoSpeechRecognitionModule: speechModule, useSpeechRecognitionEvent };

