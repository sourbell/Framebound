import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  publicDir: false,
  build: { outDir: "dist/family", target: "es2022" },
  resolve: {
    alias: [
      {
        find: /^\.\/runtime\.js$/,
        replacement: fileURLToPath(
          new URL("../src/family/runtime.js", import.meta.url),
        ),
      },
    ],
  },
  plugins: [
    react(),
    {
      name: "framebound-family",
      transformIndexHtml: {
        order: "pre",
        handler: (html) =>
          html
            .replace("/src/main.jsx", "/src/family/main.jsx")
            .replace("帧藏 · Framebound", "帧藏 · 家庭版"),
      },
      buildStart() {
        for (const fileName of ["art/icon.png", "catalog.json"]) {
          this.emitFile({
            type: "asset",
            fileName,
            source: readFileSync(
              new URL("../public/" + fileName, import.meta.url),
            ),
          });
        }
      },
    },
  ],
});
