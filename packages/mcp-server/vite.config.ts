import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

export default defineConfig({
  root: "src/app",
  plugins: [react(), viteSingleFile()],
  build: { outDir: "../../dist", emptyOutDir: false },
});
