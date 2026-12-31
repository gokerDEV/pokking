import * as path from "node:path";
import react from "@vitejs/plugin-react-swc";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
      "@goker/game/puppet": path.resolve(__dirname, "vendor/game/src/puppet/index.ts"),
      "@goker/game/world": path.resolve(__dirname, "vendor/game/src/world/index.ts"),
      "@goker/game/director": path.resolve(__dirname, "vendor/game/src/director/index.ts"),
      "@goker/game/recorder": path.resolve(__dirname, "vendor/game/src/recorder/index.ts"),
      "@goker/game/mcp": path.resolve(__dirname, "vendor/game/src/mcp/server.ts"),
      "@goker/game": path.resolve(__dirname, "vendor/game/src/index.ts"),
    },
  },
  server: {
    port: 5179,
    host: true,
    fs: {
      allow: [path.resolve(__dirname, "..")],
    },
  },
});
