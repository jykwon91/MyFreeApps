import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";
import { useImageFailed } from "@mygamingassistant/api-client/wow/hooks/useImageFailed";
import { characterFullName } from "@mygamingassistant/api-client/wow/lib/character/characterFullName";
import type { CharacterResponse } from "@mygamingassistant/api-client/wow/types/character/characterResponse";
import { useTheme } from "@platform/mobile";
import { Image } from "expo-image";
import UserRound from "lucide-react-native/icons/user-round";
import { Text, View } from "react-native";
import {
  CHARACTER_MESSAGES,
  CHARACTER_RENDER_BACKGROUND,
  CHARACTER_RENDER_FOREGROUND,
  CHARACTER_RENDER_HEIGHT,
  CHARACTER_RENDER_ICON_SIZE,
  CHARACTER_TEST_IDS,
} from "../../../constants/wowCharacter";
import { characterRenderCacheKey } from "../../../utils/characterRenderCacheKey";
import { characterRenderUri } from "../../../utils/characterRenderUri";

interface CharacterRenderProps {
  character: CharacterResponse;
  answeredAt: number;
}

/** Blizzard's picture of the character in their gear on a dark backdrop, or why there is none. */
export default function CharacterRender({ character, answeredAt }: CharacterRenderProps) {
  const { spacing, radius, fontSize } = useTheme();
  const uri = characterRenderUri(character.slug);
  const { failed, onError } = useImageFailed(`${uri} ${answeredAt}`);
  const missing = !character.has_render ? CHARACTER_COPY.noRender : CHARACTER_MESSAGES.pictureFailed;
  return (
    <View
      style={{ height: CHARACTER_RENDER_HEIGHT, alignItems: "center", justifyContent: "center", padding: spacing.md, borderRadius: radius.md, backgroundColor: CHARACTER_RENDER_BACKGROUND }}
      testID={CHARACTER_TEST_IDS.render}
    >
      {character.has_render && !failed ? (
        <Image
          accessibilityLabel={CHARACTER_COPY.renderAlt(characterFullName(character))}
          accessible
          cachePolicy="memory-disk"
          contentFit="contain"
          onError={onError}
          source={{ uri, cacheKey: characterRenderCacheKey(character, answeredAt) }}
          style={{ width: "100%", height: "100%" }}
        />
      ) : (
        <View style={{ alignItems: "center", gap: spacing.sm }}>
          <UserRound color={CHARACTER_RENDER_FOREGROUND} size={CHARACTER_RENDER_ICON_SIZE} />
          <Text style={{ fontSize: fontSize.sm, textAlign: "center", color: CHARACTER_RENDER_FOREGROUND }}>{missing}</Text>
        </View>
      )}
    </View>
  );
}
