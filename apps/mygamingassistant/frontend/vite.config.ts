import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
import { linkPreviewPlugin } from "../../../packages/shared-frontend/src/vite/linkPreview/linkPreviewPlugin";
import { vendorChunkGroups } from "../../../packages/shared-frontend/src/vite/vendorChunkGroups";
import { MGA_LINK_PREVIEW } from "./src/constants/linkPreview";

const sharedFrontend = path.resolve(
  __dirname,
  "../../../packages/shared-frontend/src"
);

export default defineConfig({
  plugins: [react(), linkPreviewPlugin(MGA_LINK_PREVIEW)],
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
    port: 5176,
    proxy: {
      "/api": {
        target: process.env.VITE_API_TARGET || "http://localhost:8004",
        changeOrigin: true,
      },
    },
  },
});
