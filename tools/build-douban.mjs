import { fileURLToPath } from "node:url";
import { build } from "vite";
import catalog from "../public/catalog.json" with { type: "json" };
import { buildImprints } from "./build-imprints.mjs";

// Ship only exact subject IDs and shelf coordinates in the content script.
// Leave the index as text until a real movie detail page needs it.
const imprints = JSON.stringify(buildImprints(catalog));

// MV3 content scripts must be classic scripts. Bundle the same ES modules
// the userscript uses, keeping all form and account helpers in a closure.
export async function bundleScript(entry, index = imprints) {
  const [bundle] = await build({
    configFile: false,
    publicDir: false,
    define: { __FRAMEBOUND_IMPRINTS__: JSON.stringify(index) },
    logLevel: "silent",
    build: {
      write: false,
      minify: false,
      lib: {
        entry: fileURLToPath(new URL("../src/" + entry, import.meta.url)),
        name: "Framebound",
        formats: ["iife"],
      },
    },
  });
  return bundle.output[0].code;
}

export function doubanContent() {
  return {
    name: "framebound-content-script",
    apply: "build",
    async buildStart() {
      this.emitFile({
        type: "asset",
        fileName: "douban.js",
        source: await bundleScript("extension-content.js"),
      });
    },
  };
}
