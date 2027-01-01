/**
 * Rolldown `codeSplitting.groups` that split framework code out of an app's
 * entry chunk. It changes far less often than app code, so a deploy that only
 * touches the app leaves these chunks cached, and no single chunk crosses
 * Vite's 500 kB warning.
 *
 *   build: { rolldownOptions: { output: { codeSplitting: { groups: vendorChunkGroups } } } }
 */
export const vendorChunkGroups = [
  { name: "react-vendor", test: /node_modules[\\/](?:react|react-dom|scheduler)[\\/]/, priority: 30 },
  { name: "router-vendor", test: /node_modules[\\/](?:react-router|react-router-dom|@remix-run)[\\/]/, priority: 20 },
  { name: "state-vendor", test: /node_modules[\\/](?:@reduxjs|redux|react-redux|reselect|immer|axios)[\\/]/, priority: 10 },
];
