import { redirectSystemPath } from "../app/+native-intent";
import { routeForSystemPath } from "../src/utils/routeForSystemPath";

describe("routeForSystemPath", () => {
  it.each([
    ["myquicklist://capture", "/?focus=1"],
    ["myquicklist://capture/", "/?focus=1"],
    ["MyQuickList://Capture", "/?focus=1"],
    ["myquicklist:///capture", "/?focus=1"],
    ["myquicklist://capture?focus=0&text=hello", "/?focus=1"],
    ["myquicklist://lists", "/lists"],
    ["myquicklist://lists/", "/lists"],
    ["myquicklist://lists?list=3f2c9a10-aaaa-4bbb-8ccc-0123456789ab", "/lists?list=3f2c9a10-aaaa-4bbb-8ccc-0123456789ab"],
    ["myquicklist://lists?search=1", "/lists?focus=search"],
    ["myquicklist://lists?search=1&list=abc", "/lists?focus=search"],
    ["myquicklist://lists?name=Groceries", "/lists?name=Groceries"],
    ["myquicklist://lists?name=Gift%20ideas%20%26%20more", "/lists?name=Gift%20ideas%20%26%20more"],
    ["myquicklist://lists?name=Gift+ideas", "/lists?name=Gift%20ideas"],
    ["myquicklist://lists?list=abc&name=Groceries", "/lists?list=abc"],
    ["myquicklist://lists#top", "/lists"],
  ])("%s lands on %s", (link, route) => {
    expect(routeForSystemPath(link)).toBe(route);
  });

  it.each([
    "myquicklist://delete-account",
    "myquicklist://delete-account?confirm=1",
    "myquicklist:///delete-account",
    "myquicklist://more",
    "myquicklist://sign-in",
    "myquicklist://capture/extra",
    "myquicklist://lists/delete-account",
    "myquicklist://",
    "myquicklist:",
    "/delete-account",
    "/lists",
    "/",
    "",
    "https://myquicklist.myfreeapps.org/lists",
    "https://example.com/capture",
    "exp+myquicklist://expo-development-client/?url=http%3A%2F%2Flocalhost%3A8081",
    "javascript:alert(1)",
    "myquicklist-evil://capture",
    "not a url at all",
  ])("lands %p on Capture, nothing from it kept", (link) => {
    expect(routeForSystemPath(link)).toBe("/");
  });

  it("drops a list id that is not an id, a malformed escape and control characters, and still opens Lists", () => {
    expect(routeForSystemPath("myquicklist://lists?list=../delete-account")).toBe("/lists");
    expect(routeForSystemPath("myquicklist://lists?list=a%20b")).toBe("/lists");
    expect(routeForSystemPath("myquicklist://lists?name=%E0%A4%A")).toBe("/lists");
    expect(routeForSystemPath("myquicklist://lists?name=%00%0A")).toBe("/lists");
    expect(routeForSystemPath("myquicklist://lists?name=Groc%0Aeries")).toBe("/lists?name=Groceries");
    expect(routeForSystemPath("myquicklist://lists?name=%20%20")).toBe("/lists");
    expect(routeForSystemPath("myquicklist://lists?&&=&name")).toBe("/lists");
  });

  it("cuts a name too long to be a list's", () => {
    const route = routeForSystemPath(`myquicklist://lists?name=${"a".repeat(500)}`);
    expect(route).toBe(`/lists?name=${"a".repeat(100)}`);
  });

  it("uses the first of a repeated key, so a link can't smuggle a second route param", () => {
    expect(routeForSystemPath("myquicklist://lists?name=Groceries&name=Other")).toBe("/lists?name=Groceries");
  });

  it("is the router's redirect", () => {
    expect(redirectSystemPath({ path: "myquicklist://delete-account", initial: true })).toBe("/");
    expect(redirectSystemPath({ path: "myquicklist://lists?search=1", initial: false })).toBe("/lists?focus=search");
  });
});
