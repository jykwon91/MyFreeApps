import { isRaidPlannerLink, raidLinkFromText } from "@mygamingassistant/api-client/wow/lib/raidLink";
import * as Clipboard from "expo-clipboard";
import { useRouter } from "expo-router";
import { useRef, useState, type ComponentRef } from "react";
import { Keyboard, type TextInput } from "react-native";
import { RAID_ENTRY_COPY } from "../constants/wowRaid";
import { raidHref } from "../utils/raidHref";

/**
 * The entry screen's link field: what is pasted or typed becomes a raid only when the person asks (Open, the keyboard's Go) or pastes, never while typing.
 * The leader's planner link carries a key that must go no further, so it is cut down to the raid's id the moment it is seen, and the key is never kept.
 * The field is emptied once a raid opens: its id is a secret link, kept nowhere.
 */
export function useRaidLinkEntry() {
  const router = useRouter();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [text, setText] = useState("");
  const [problem, setProblem] = useState<string>();
  const [isPlanner, setIsPlanner] = useState(false);

  function type(next: string) {
    setProblem(undefined);
    const link = isRaidPlannerLink(next) ? raidLinkFromText(next) : null;
    // A planner link, pasted into the field itself, is cut down to its raid before the key can stay in the field.
    setText(link === null ? next : link.webId);
    setIsPlanner(link !== null);
  }

  function reject(message: string) {
    setProblem(message);
    input.current?.focus();
  }

  /** Opens the raid the text names; a pasted planner link is cut down to the raid and waits for the button. */
  function take(candidate: string, isPasted: boolean) {
    const link = raidLinkFromText(candidate);
    if (link === null) {
      reject(RAID_ENTRY_COPY.notALink);
      return;
    }
    if (isPasted && isRaidPlannerLink(candidate)) {
      setText(link.webId);
      setProblem(undefined);
      setIsPlanner(true);
      return;
    }
    Keyboard.dismiss();
    setText("");
    setProblem(undefined);
    setIsPlanner(false);
    router.push(raidHref(link.webId, link.showGroups));
  }

  function submit() {
    if (!text.trim()) return;
    take(text, false);
  }

  async function paste() {
    let pasted: string;
    try {
      pasted = await Clipboard.getStringAsync();
    } catch {
      reject(RAID_ENTRY_COPY.clipboardFailed);
      return;
    }
    if (!pasted.trim()) {
      reject(RAID_ENTRY_COPY.nothingToPaste);
      return;
    }
    take(pasted, true);
  }

  return { input, text, problem, isPlanner, type, submit, paste };
}
