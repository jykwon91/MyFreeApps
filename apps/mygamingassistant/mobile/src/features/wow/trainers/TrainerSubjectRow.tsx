import { classIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconUrls";
import { professionIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import type { WowIconFile } from "@mygamingassistant/api-client/wow/types/icons/wowIconFile";
import type { TrainerSubject } from "@mygamingassistant/api-client/wow/types/trainers/trainerSubject";
import { useTheme } from "@platform/mobile";
import { useRouter, type Href } from "expo-router";
import { Text } from "react-native";
import { TRAINER_SUBJECT_ICON_SIZE, TRAINERS_PATH } from "../../../constants/wowTrainers";
import GameIcon from "../shared/GameIcon";
import LinkRow from "../shared/LinkRow";

interface TrainerSubjectRowProps {
  subject: TrainerSubject;
  /** The icon map once loaded; a profession's icon waits for it. */
  icons: WowIconFile | null;
  replace: boolean;
}

/** One class or profession: its icon and name; a tap opens its trainers. */
export default function TrainerSubjectRow({ subject, icons, replace }: TrainerSubjectRowProps) {
  const router = useRouter();
  const { colors, fontSize } = useTheme();
  const icon = subject.kind === "class" ? classIcon(subject.id) : icons ? professionIcon(subject.id, icons) : null;
  const screen = `${TRAINERS_PATH}/${subject.id}` as Href;
  return (
    <LinkRow
      label={subject.label}
      leading={<GameIcon icon={icon} kind={subject.kind === "class" ? "spell" : "profession"} size={TRAINER_SUBJECT_ICON_SIZE} />}
      onPress={() => (replace ? router.replace(screen) : router.push(screen))}
    >
      <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{subject.label}</Text>
    </LinkRow>
  );
}
