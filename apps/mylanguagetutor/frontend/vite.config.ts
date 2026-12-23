import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";

const sharedFrontend = path.resolve(
  __dirname,
  "../../../packages/shared-frontend/src"
);

export default defineConfig({
  plugins: [react()],
  resolve: {
    // Force a single React instance across the workspace.
    // Mirrors apps/myjobhunter/frontend/vite.config.ts.
    dedupe: ["react", "react-dom"],
    alias: [
      {
        find: "@/shared",
        replacement: sharedFrontend,
      },
      {
        find: "@platform/ui",
        replacement: sharedFrontend,
      },
      {
        find: "@",
        replacement: path.resolve(__dirname, "./src"),
      },
    ],
  },
  build: {
    rolldownOptions: {
      output: {
        // Framework code changes far less often than app code, so split it out:
        // a deploy that only touches the app leaves these chunks cached, and no
        // single chunk crosses Vite's 500 kB warning.
        codeSplitting: {
          groups: [
            { name: "react-vendor", test: /node_modules[\\/](?:react|react-dom|scheduler)[\\/]/, priority: 30 },
            { name: "router-vendor", test: /node_modules[\\/](?:react-router|react-router-dom|@remix-run)[\\/]/, priority: 20 },
            { name: "state-vendor", test: /node_modules[\\/](?:@reduxjs|redux|react-redux|reselect|immer|axios)[\\/]/, priority: 10 },
          ],
        },
      },
    },
  },
  server: {
    port: 5182,
    proxy: {
      "/api": {
        target: process.env.VITE_API_TARGET || "http://localhost:8010",
        changeOrigin: true,
      },
    },
  },
});
