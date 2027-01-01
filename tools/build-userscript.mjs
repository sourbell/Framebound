import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import react from "@vitejs/plugin-react";
import { defaults } from "./prepare-local.mjs";
import { bundleScript } from "./build-douban.mjs";

const path = (name) => fileURLToPath(new URL("../" + name, import.meta.url));
const read = (name) => readFile(path(name), "utf8");
const manifest = JSON.parse(await read("public/manifest.json"));
const messages = JSON.parse(await read("public/_locales/zh_CN/messages.json"));
const repo = "https://github.com/sourbell/Framebound";
const raw =
  "https://raw.githubusercontent.com/sourbell/Framebound/main/userscript";
const meta = [
  "// ==UserScript==",
  "// @name         " + manifest.name,
  "// @namespace    " + repo,
  "// @version      " + manifest.version,
  "// @description  " + messages.description.message,
  "// @author       sourbell",
  "// @homepageURL  " + repo,
  "// @supportURL   " + repo + "/issues",
  "// @updateURL    " + raw + "/Framebound.meta.js",
  "// @downloadURL  " + raw + "/Framebound.user.js",
  "// @match        https://movie.douban.com/*",
  "// @run-at       document-start",
  "// @noframes",
  "// @sandbox      DOM",
  "// @grant        GM_getValue",
  "// @grant        GM_setValue",
  "// @grant        GM_addValueChangeListener",
  "// @grant        GM_removeValueChangeListener",
  "// ==/UserScript==",
  "",
].join("\n");

// A userscript is a portable distribution. Never inline a developer's private
// ratings or cached image references, even when building in a populated tree.
const [ui] = await build({
  configFile: false,
  publicDir: false,
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
  resolve: {
    alias: [
      {
        find: /^\.\/runtime\.js$/,
        replacement: path("src/userscript-runtime.js"),
      },
    ],
  },
  plugins: [
    react(),
    {
      name: "framebound-public-indexes",
      enforce: "pre",
      load(id) {
        for (const [name, data] of Object.entries(defaults)) {
          if (id === path("src/" + name + ".json")) return JSON.stringify(data);
        }
      },
    },
  ],
  build: {
    write: false,
    target: "es2022",
    lib: {
      entry: path("src/render.jsx"),
      name: "Framebound",
      formats: ["iife"],
    },
  },
});
const code = ui.output.find((item) => item.type === "chunk")?.code;
const css = ui.output.find((item) => item.fileName.endsWith(".css"))?.source;
if (!code || !css || ui.output.length !== 2)
  throw Error("Expected one UI bundle with fully inlined styles and fonts");
const icon = await readFile(path("public/art/icon.png"), "base64");
const licenses = await Promise.all([
  read("public/LICENSE-React.txt"),
  read("public/fonts/LICENSE-Phosphor.txt"),
  read("public/fonts/OFL-InstrumentSerif.txt"),
]);
const script = [
  meta,
  '(() => { "use strict";',
  await bundleScript("userscript.js"),
  "function renderFramebound(frameboundClient) {",
  'const style = document.createElement("style");',
  "style.textContent = " +
    JSON.stringify(css + "\n" + (await read("src/userscript.css"))) +
    ";",
  'const icon = document.createElement("link");',
  'icon.rel = "icon";',
  'icon.href = "data:image/png;base64,' + icon + '";',
  "document.head.append(style, icon);",
  code,
  "}",
  "})();",
  "/*\n" + licenses.join("\n\n") + "\n*/",
  "",
].join("\n");
const dir = path("dist/userscript");
await mkdir(dir, { recursive: true });
await writeFile(dir + "/Framebound.meta.js", meta);
await writeFile(dir + "/Framebound.user.js", script);
console.log(
  "Framebound.user.js",
  manifest.version,
  Buffer.byteLength(script),
  "bytes",
);
