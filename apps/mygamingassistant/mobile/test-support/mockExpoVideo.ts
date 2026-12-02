/** expo-video is native, so tests get a stand-in: a clip is a plain view named after its address, and a test can make one report a status. */
jest.mock("expo-video", () => {
  const { createElement } = jest.requireActual<typeof import("react")>("react");
  const listeners = new Map<string, Array<(payload: { status: string }) => void>>();
  return {
    useVideoPlayer: (source: string, setup?: (player: object) => void) => {
      const player = {
        source,
        loop: false,
        muted: false,
        play: jest.fn(),
        addListener: (_event: string, listener: (payload: { status: string }) => void) => {
          listeners.set(source, [...(listeners.get(source) ?? []), listener]);
          return { remove: () => listeners.set(source, (listeners.get(source) ?? []).filter((each) => each !== listener)) };
        },
      };
      setup?.(player);
      return player;
    },
    VideoView: ({ player, style }: { player: { source: string }; style?: object }) => createElement("View", { testID: `clip:${player.source}`, style }),
    emitClipStatus: (source: string, status: string) => (listeners.get(source) ?? []).forEach((listener) => listener({ status })),
  };
});
