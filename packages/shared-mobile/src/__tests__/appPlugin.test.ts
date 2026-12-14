import { AndroidConfig } from "expo/config-plugins";
import { addHandledConfigChanges } from "../../app.plugin";

const EXPO_TEMPLATE_CHANGES = "keyboard|keyboardHidden|orientation|screenSize|screenLayout|uiMode|smallestScreenSize|assetsPaths";

function manifestWith(configChanges?: string): AndroidConfig.Manifest.AndroidManifest {
  const activityAttributes: Record<string, string> = { "android:name": ".MainActivity" };
  if (configChanges !== undefined) activityAttributes["android:configChanges"] = configChanges;
  return {
    manifest: {
      $: { "xmlns:android": "http://schemas.android.com/apk/res/android" },
      application: [
        {
          $: { "android:name": ".MainApplication" },
          activity: [
            {
              $: activityAttributes,
              "intent-filter": [
                {
                  action: [{ $: { "android:name": "android.intent.action.MAIN" } }],
                  category: [{ $: { "android:name": "android.intent.category.LAUNCHER" } }],
                },
              ],
            },
          ],
        },
      ],
    },
  } as AndroidConfig.Manifest.AndroidManifest;
}

function configChangesOf(manifest: AndroidConfig.Manifest.AndroidManifest): string[] {
  const activity = AndroidConfig.Manifest.getMainActivityOrThrow(manifest);
  return (activity.$["android:configChanges"] ?? "").split("|");
}

describe("@platform/mobile config plugin", () => {
  it("adds fontScale to Expo's configChanges, so a font size change doesn't recreate the activity", () => {
    const changes = configChangesOf(addHandledConfigChanges(manifestWith(EXPO_TEMPLATE_CHANGES)));

    expect(changes).toEqual([...EXPO_TEMPLATE_CHANGES.split("|"), "fontScale"]);
  });

  it("adds fontScale when the activity lists no configChanges", () => {
    expect(configChangesOf(addHandledConfigChanges(manifestWith()))).toEqual(["fontScale"]);
  });

  it("doesn't list fontScale twice when the plugin runs again", () => {
    const once = addHandledConfigChanges(manifestWith(EXPO_TEMPLATE_CHANGES));
    const twice = configChangesOf(addHandledConfigChanges(once));

    expect(twice.filter((change) => change === "fontScale")).toHaveLength(1);
  });
});
