import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 4501,
    proxy: {
      "/api": "http://127.0.0.1:4500",
    },
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./test/ui/preparacion.js"],
    include: ["test/ui/**/*.test.jsx"],
    coverage: {
      include: ["src/**", "compartido/**"],
      reporter: ["text", "html"],
    },
  },
});
