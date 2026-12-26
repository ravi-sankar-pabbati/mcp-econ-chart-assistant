import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  root: "src/web",
  // Only VITE_* variables from the root .env reach the browser; the API key never does.
  envDir: "../../../..",
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    // The trailing slash matters: "/api" would also capture the source file /apiModel.ts.
    proxy: { "/api/": "http://127.0.0.1:3002" },
  },
  build: { outDir: "../../dist/web", emptyOutDir: true },
});
