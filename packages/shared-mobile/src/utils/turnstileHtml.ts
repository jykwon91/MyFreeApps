import { TURNSTILE_ACTION_PATTERN, TURNSTILE_LOAD_TIMEOUT_MS, TURNSTILE_OFFLINE_ERROR_CODE, TURNSTILE_PAGE_CSP, TURNSTILE_SCRIPT_URL, TURNSTILE_SELF_RETRYING_ERROR_CODES, TURNSTILE_SELF_RETRYING_ERROR_PREFIXES, TURNSTILE_TIMEOUT_ERROR_CODE } from "../constants/turnstile";
import { scriptLiteral } from "./scriptLiteral";

/** The action to ask for, or none: a name Cloudflare would refuse stops a development build, and in a release is left off (the backend then refuses the token visibly). */
export function validAction(action: string | undefined, isDevBuild: boolean = __DEV__): string | undefined {
  if (action === undefined || TURNSTILE_ACTION_PATTERN.test(action)) return action;
  if (isDevBuild) throw new Error(`Turnstile action ${JSON.stringify(action)} must match ${TURNSTILE_ACTION_PATTERN}`);
  return undefined;
}

/**
 * The page the captcha WebView shows: Cloudflare's script, rendered explicitly into one element, reporting back with
 * `window.ReactNativeWebView.postMessage`. The site key, theme and action go in as one script literal, never as markup.
 * `action` names the form the token is for, which a backend can require it to carry; left out, Cloudflare reports none.
 *
 * The widget's frame can fail to load (the phone is offline, with Cloudflare's script already cached) and Cloudflare
 * then reports nothing, leaving the check blank. So the page says so itself: at once when the phone is offline, and
 * when nothing has come back in time. Any sign the widget is up (a token, or its checkbox showing, which a person
 * may take as long as they like over) ends the wait. If the checkbox shows after the page has already said it failed
 * (a slow load, a brief drop in the connection), or the connection returns while it says offline, the page says
 * "ready" again so the app takes its message and retry button away.
 */
export function turnstileHtml(siteKey: string, isDark: boolean, action?: string): string {
  const config = scriptLiteral({ sitekey: siteKey, theme: isDark ? "dark" : "light", action: validAction(action), scriptUrl: TURNSTILE_SCRIPT_URL,
    loadTimeoutMs: TURNSTILE_LOAD_TIMEOUT_MS, offlineCode: TURNSTILE_OFFLINE_ERROR_CODE, timeoutCode: TURNSTILE_TIMEOUT_ERROR_CODE,
    selfRetryingCodes: TURNSTILE_SELF_RETRYING_ERROR_CODES, selfRetryingPrefixes: TURNSTILE_SELF_RETRYING_ERROR_PREFIXES });
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
<meta http-equiv="Content-Security-Policy" content="${TURNSTILE_PAGE_CSP}">
<style>html,body{margin:0;padding:0;background:transparent;}body{display:flex;justify-content:center;}</style>
</head>
<body>
<div id="challenge"></div>
<script>
(function () {
  var config = ${config};
  function send(message) {
    window.ReactNativeWebView.postMessage(JSON.stringify(message));
  }
  var settled = false;
  var failedWith = "";
  var watchdog;
  function settle() {
    settled = true;
    clearTimeout(watchdog);
  }
  function arm() {
    clearTimeout(watchdog);
    watchdog = setTimeout(function () { fail(config.timeoutCode); }, config.loadTimeoutMs);
  }
  function fail(code) {
    if (settled) return;
    settle();
    failedWith = code;
    send({ type: "error", code: code });
  }
  // The widget turned out to be up after all (its checkbox showed), so the app drops what it said about it.
  function recover() {
    if (!failedWith) return;
    failedWith = "";
    send({ type: "ready" });
  }
  function selfRetrying(code) {
    return config.selfRetryingCodes.indexOf(code) !== -1 ||
      (/^[0-9]{6}$/.test(code) && config.selfRetryingPrefixes.some(function (prefix) { return code.indexOf(prefix) === 0; }));
  }
  function render() {
    var options = {
      sitekey: config.sitekey,
      theme: config.theme,
      callback: function (token) { settle(); failedWith = ""; send({ type: "token", token: token }); },
      "expired-callback": function () { send({ type: "expired" }); },
      "timeout-callback": function () { send({ type: "expired" }); },
      "before-interactive-callback": function () { settle(); recover(); },
      // A code the widget gets past on its own leaves it waiting to load or retry, so the wait goes on.
      "error-callback": function (code) {
        code = String(code);
        if (!selfRetrying(code)) settle();
        send({ type: "error", code: code });
      }
    };
    if (config.action) options.action = config.action;
    window.turnstile.render("#challenge", options);
    send({ type: "ready" });
    if (navigator.onLine === false) fail(config.offlineCode);
    window.addEventListener("offline", function () { fail(config.offlineCode); });
    window.addEventListener("online", function () {
      if (failedWith !== config.offlineCode) return;
      settled = false;
      recover();
      arm();
    });
    if (!settled) arm();
  }
  var script = document.createElement("script");
  script.src = config.scriptUrl;
  script.onload = render;
  script.onerror = function () { send({ type: "error", code: "script_load_failed" }); };
  document.head.appendChild(script);
})();
</script>
</body>
</html>`;
}
