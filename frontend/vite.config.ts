import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    // The Go server embeds this directory. public/.gitkeep is copied along, so
    // emptying the directory does not remove the tracked placeholder.
    outDir: "../internal/web/dist",
    emptyOutDir: true,
    // The server's Content-Security-Policy blocks fonts embedded as data URLs.
    assetsInlineLimit: (file) => (file.endsWith(".woff2") ? false : undefined),
  },
  server: {
    proxy: { "/api": "http://localhost:8080" },
  },
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.{ts,tsx}"],
    setupFiles: "./src/test-setup.ts",
  },
});
