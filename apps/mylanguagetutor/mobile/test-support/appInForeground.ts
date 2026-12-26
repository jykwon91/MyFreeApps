import { setAppState } from "./appForeground";

// Every test starts with the app in the foreground, as a learner using it is.
beforeEach(() => setAppState("active"));
