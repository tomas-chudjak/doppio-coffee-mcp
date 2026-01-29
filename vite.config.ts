import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";
import { resolve } from "path";

// Get the app name from environment
const appName = process.env.APP_NAME || "catalog";

export default defineConfig({
  root: resolve(__dirname, `apps/${appName}`),
  plugins: [viteSingleFile()],
  build: {
    outDir: resolve(__dirname, "dist/apps"),
    emptyDirOnly: false,
    rollupOptions: {
      input: resolve(__dirname, `apps/${appName}/index.html`),
    },
  },
});
