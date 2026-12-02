import { useEventListener } from "expo";
import { useVideoPlayer, VideoView } from "expo-video";
import { StyleSheet } from "react-native";

interface LineupClipProps {
  url: string;
  /** Called when the clip can't be loaded, so the pane can fall back to its still. */
  onFail: () => void;
}

/** A muted clip that loops on its own, like a gif, filling its pane. */
export default function LineupClip({ url, onFail }: LineupClipProps) {
  const player = useVideoPlayer(url, (each) => {
    each.loop = true;
    each.muted = true;
    each.play();
  });
  useEventListener(player, "statusChange", ({ status }) => {
    if (status === "error") onFail();
  });
  return <VideoView contentFit="cover" nativeControls={false} player={player} pointerEvents="none" style={StyleSheet.absoluteFill} />;
}
