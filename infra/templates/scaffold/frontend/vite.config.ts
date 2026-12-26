import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
import { vendorChunkGroups } from "../../../packages/shared-frontend/src/vite/vendorChunkGroups";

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
      output: { codeSplitting: { groups: vendorChunkGroups } },
    },
  },
  server: {
    port: __FRONTEND_DEV_PORT__,
    proxy: {
      "/api": {
        target: process.env.VITE_API_TARGET || "http://localhost:__API_PORT__",
        changeOrigin: true,
      },
    },
  },
});
