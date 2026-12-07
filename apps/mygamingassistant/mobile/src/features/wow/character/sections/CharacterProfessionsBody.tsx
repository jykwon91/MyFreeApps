import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";
import { useWowIconFile } from "@mygamingassistant/api-client/wow/hooks/useWowIconFile";
import { characterProfessionsNote } from "@mygamingassistant/api-client/wow/lib/character/characterProfessions";
import type { CharacterProfessions } from "@mygamingassistant/api-client/wow/types/character/characterProfessions";
import { useTheme } from "@platform/mobile";
import { useState } from "react";
import { View } from "react-native";
import CharacterProfessionGroup from "./CharacterProfessionGroup";
import CharacterSectionNote from "./CharacterSectionNote";

/** What the professions section holds once opened. The icon map loads here, not with the sheet. One card is open at a time. */
export default function CharacterProfessionsBody({ professions }: { professions: CharacterProfessions | null }) {
  const { spacing } = useTheme();
  const icons = useWowIconFile();
  const [openId, setOpenId] = useState<number | null>(null);
  const note = characterProfessionsNote(professions);
  if (note || !professions) return <CharacterSectionNote>{note ?? ""}</CharacterSectionNote>;
  const iconFile = icons.status === "ready" ? icons.data : null;
  const toggle = (id: number) => setOpenId(openId === id ? null : id);
  return (
    <View style={{ gap: spacing.md }}>
      <CharacterProfessionGroup iconFile={iconFile} label={CHARACTER_COPY.mainProfessions} onToggle={toggle} openId={openId} professions={professions.primaries} />
      <CharacterProfessionGroup iconFile={iconFile} label={CHARACTER_COPY.secondaryProfessions} onToggle={toggle} openId={openId} professions={professions.secondaries} />
    </View>
  );
}
