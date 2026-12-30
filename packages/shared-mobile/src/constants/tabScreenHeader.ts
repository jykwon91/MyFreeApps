import { Platform } from "react-native";

/** Height of a Tabs header below the status bar at the default text size: the platforms' own (44 on iOS, 64 on Android). */
export const TAB_HEADER_MIN_HEIGHT = Platform.select({ ios: 44, default: 64 });

/** The title's size at the default text size (17 on iOS, 20 on Android), as the stock header draws it. */
export const TAB_HEADER_TITLE_SIZE = Platform.select({ ios: 17, default: 20 });
