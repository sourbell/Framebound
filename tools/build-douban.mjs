import { fileURLToPath } from "node:url";
import { build } from "vite";

// MV3 content scripts must be classic scripts. Bundle the same ES modules
// the userscript uses, keeping all form and account helpers in a closure.
export async function bundleScript(entry) {
  const [bundle] = await build({
    configFile: false,
    publicDir: false,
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
