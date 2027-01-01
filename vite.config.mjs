import { defineConfig } from "vite";
import { resolve } from "node:path";
import react from "@vitejs/plugin-react";
import { doubanContent } from "./tools/build-douban.mjs";
import { personalArchive } from "./tools/letterboxd-local.mjs";

export default defineConfig(({ mode }) => {
  const archive = personalArchive(mode);
  const personalIndexes =
    mode === "personal" && process.env.FRAMEBOUND_INDEX_DIR;
  return {
    resolve: personalIndexes
      ? {
          alias: [
            {
              find: /^\.\/(imdb-ratings|douban-ratings|bfi-ratings|tspdt-ratings|member-thumbnails)\.json$/,
              replacement: resolve(personalIndexes, "$1.json"),
            },
          ],
        }
      : undefined,
    build: {
      outDir: "dist/client",
    },
    optimizeDeps: {
      include: ["react", "react-dom/client"],
    },
    server: {
      host: "127.0.0.1",
      warmup: {
        clientFiles: ["./src/main.jsx"],
      },
    },
    plugins: [react(), doubanContent(), archive.name && archive],
  };
});
