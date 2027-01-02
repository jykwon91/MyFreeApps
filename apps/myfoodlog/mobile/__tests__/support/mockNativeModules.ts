// Native modules the app's screens import but Jest has no binary for: the map and local notifications. Tests that
// look at what they were asked (the nudge's, the map's) look at these mocks.
jest.mock("react-native-maps", () => {
  const React = jest.requireActual("react");
  const { Pressable, View } = jest.requireActual("react-native");
  const { animateToRegion } = jest.requireActual("./mapMocks");
  const MapView = React.forwardRef(({ children, testID, accessibilityLabel }: { children?: unknown; testID?: string; accessibilityLabel?: string }, ref: unknown) => {
    React.useImperativeHandle(ref, () => ({ animateToRegion }), []);
    return React.createElement(View, { testID, accessibilityLabel }, children);
  });
  // A pin is a button here: its color and name are what a test reads, its press is what opens the place.
  function Marker({ testID, title, pinColor, onPress }: { testID?: string; title?: string; pinColor?: string; onPress?: () => void }) {
    return React.createElement(Pressable, { testID, accessibilityLabel: title, accessibilityHint: pinColor, onPress });
  }
  return { __esModule: true, default: MapView, Marker };
});

jest.mock("expo-notifications", () => ({
  setNotificationHandler: jest.fn(),
  useLastNotificationResponse: () => undefined,
  SchedulableTriggerInputTypes: { DATE: "date" },
  AndroidImportance: { DEFAULT: 3 },
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  scheduleNotificationAsync: jest.fn(),
  cancelScheduledNotificationAsync: jest.fn(),
  dismissNotificationAsync: jest.fn(),
  setNotificationChannelAsync: jest.fn(),
}));
