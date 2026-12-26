import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

export default defineConfig({
  root: "src/sandbox",
  plugins: [viteSingleFile()],
  build: {
    outDir: "../../dist/sandbox",
    emptyOutDir: true,
    rolldownOptions: { input: fileURLToPath(new URL("src/sandbox/sandbox.html", import.meta.url)) },
  },
});
