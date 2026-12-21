import { TURNSTILE_LOAD_TIMEOUT_MS, TURNSTILE_OFFLINE_ERROR_CODE, TURNSTILE_PAGE_CSP, TURNSTILE_SCRIPT_URL, TURNSTILE_TIMEOUT_ERROR_CODE } from "../constants/turnstile";
import { scriptLiteral } from "./scriptLiteral";

/**
 * The page the captcha WebView shows: Cloudflare's script, rendered explicitly into one element, reporting back with
 * `window.ReactNativeWebView.postMessage`. The site key and theme go in as one script literal, never as markup.
 *
 * The widget's frame can fail to load (the phone is offline, with Cloudflare's script already cached) and Cloudflare
 * then reports nothing, leaving the check blank. So the page says so itself: at once when the phone is offline, and
 * when nothing has come back in time. Any sign the widget is up (a token, or its checkbox showing, which a person
 * may take as long as they like over) ends the wait.
 */
export function turnstileHtml(siteKey: string, isDark: boolean): string {
  const config = scriptLiteral({ sitekey: siteKey, theme: isDark ? "dark" : "light", scriptUrl: TURNSTILE_SCRIPT_URL,
    loadTimeoutMs: TURNSTILE_LOAD_TIMEOUT_MS, offlineCode: TURNSTILE_OFFLINE_ERROR_CODE, timeoutCode: TURNSTILE_TIMEOUT_ERROR_CODE });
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
  var watchdog;
  function settle() {
    settled = true;
    clearTimeout(watchdog);
  }
  function fail(code) {
    if (settled) return;
    settled = true;
    clearTimeout(watchdog);
    send({ type: "error", code: code });
  }
  function render() {
    window.turnstile.render("#challenge", {
      sitekey: config.sitekey,
      theme: config.theme,
      callback: function (token) { settle(); send({ type: "token", token: token }); },
      "expired-callback": function () { send({ type: "expired" }); },
      "timeout-callback": function () { send({ type: "expired" }); },
      "before-interactive-callback": settle,
      "error-callback": function (code) { settle(); send({ type: "error", code: String(code) }); }
    });
    send({ type: "ready" });
    if (navigator.onLine === false) fail(config.offlineCode);
    window.addEventListener("offline", function () { fail(config.offlineCode); });
    watchdog = setTimeout(function () { fail(config.timeoutCode); }, config.loadTimeoutMs);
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
