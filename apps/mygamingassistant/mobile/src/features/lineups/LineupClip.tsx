import { useEventListener } from "expo";
import { useVideoPlayer, VideoView } from "expo-video";
import { useEffect } from "react";
import { StyleSheet } from "react-native";

interface LineupClipProps {
  url: string;
  /** Whether the clip should be playing: its pane is on screen and so is the screen. */
  isPlaying: boolean;
  /** Called when the clip can't be loaded, so the pane can fall back to its still. */
  onFail: () => void;
}

/** A muted clip that loops like a gif, filling its pane, and plays only while it is being looked at. */
export default function LineupClip({ url, isPlaying, onFail }: LineupClipProps) {
  const player = useVideoPlayer(url, (each) => {
    each.loop = true;
    each.muted = true;
  });
  useEventListener(player, "statusChange", ({ status }) => {
    if (status === "error") onFail();
  });
  // The player may already have failed before the listener was attached.
  useEffect(() => {
    if (player.status === "error") onFail();
  }, [player]); // eslint-disable-line react-hooks/exhaustive-deps -- onFail is a fresh closure each render; only a new player needs a fresh check
  useEffect(() => {
    // replay() starts it over, so a clip that left the screen begins again from the top, like a gif.
    if (isPlaying) player.replay();
    else player.pause();
  }, [isPlaying, player]);
  // textureView, because Android's default surface ignores the aim zoom's transform and the pane's rounded corners.
  return <VideoView contentFit="cover" nativeControls={false} player={player} pointerEvents="none" style={StyleSheet.absoluteFill} surfaceType="textureView" />;
}
