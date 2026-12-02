/** expo-video is native, so tests get a stand-in: a clip is a plain view named after its address, and a test can make one report a status. */
jest.mock("expo-video", () => {
  const { createElement } = jest.requireActual<typeof import("react")>("react");
  const listeners = new Map<string, Array<(payload: { status: string }) => void>>();
  const players = new Map<string, { source: string; play: jest.Mock; pause: jest.Mock; replay: jest.Mock; currentTime: number; status: string }>();
  return {
    useVideoPlayer: (source: string, setup?: (player: object) => void) => {
      // The real hook gives the same player on every render; so does this. Unlike the real one, it keys players by address, so a test that changes a clip's address gets a new player.
      const known = players.get(source);
      if (known) return known;
      const player = {
        source,
        loop: false,
        muted: false,
        status: "idle",
        currentTime: 0,
        play: jest.fn(),
        pause: jest.fn(),
        replay: jest.fn(),
        addListener: (_event: string, listener: (payload: { status: string }) => void) => {
          listeners.set(source, [...(listeners.get(source) ?? []), listener]);
          return { remove: () => listeners.set(source, (listeners.get(source) ?? []).filter((each) => each !== listener)) };
        },
      };
      setup?.(player);
      players.set(source, player);
      return player;
    },
    VideoView: ({ player, style }: { player: { source: string }; style?: object }) => createElement("View", { testID: `clip:${player.source}`, style }),
    clipPlayer: (source: string) => players.get(source),
    emitClipStatus: (source: string, status: string) => (listeners.get(source) ?? []).forEach((listener) => listener({ status })),
  };
});
