import { render } from "@testing-library/react-native";
import LineupClip from "../src/features/lineups/LineupClip";

type Player = { replay: jest.Mock; pause: jest.Mock };
const { clipPlayer } = jest.requireMock<{ clipPlayer: (source: string) => Player }>("expo-video");

describe("a lineup clip", () => {
  it("plays only while it is being looked at, and starts over when it returns", async () => {
    const url = "https://clips.example/visibility.mp4";
    const view = await render(<LineupClip isPlaying={false} onFail={jest.fn()} url={url} />);
    const player = clipPlayer(url);
    expect(player.replay).not.toHaveBeenCalled();
    expect(player.pause).toHaveBeenCalledTimes(1);

    await view.rerender(<LineupClip isPlaying onFail={jest.fn()} url={url} />);
    expect(player.replay).toHaveBeenCalledTimes(1);

    await view.rerender(<LineupClip isPlaying={false} onFail={jest.fn()} url={url} />);
    expect(player.pause).toHaveBeenCalledTimes(2);
  });

  it("reports a clip that had already failed when it mounted", async () => {
    const url = "https://clips.example/already-failed.mp4";
    const onFail = jest.fn();
    const { useVideoPlayer } = jest.requireMock<{ useVideoPlayer: (source: string) => { status: string } }>("expo-video");
    useVideoPlayer(url).status = "error";
    await render(<LineupClip isPlaying onFail={onFail} url={url} />);
    expect(onFail).toHaveBeenCalled();
  });
});
