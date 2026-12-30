// Build a clean, disposable Vercel project outside the worktree. No git,
// cache, personal ratings, local-only source modules or dotenv files.
import { build } from "esbuild";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readFile, mkdir, mkdtemp, writeFile, readdir } from "node:fs/promises";
import { defaults } from "./prepare-local.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
for (const [name, value] of Object.entries(defaults)) {
  const json = await readFile(join(root, "src", name + ".json"), "utf8");
  if (JSON.stringify(JSON.parse(json)) !== JSON.stringify(value))
    throw Error("Personal data present: " + name);
}
const target = await mkdtemp(join(tmpdir(), "framebound-web-"));
const dir = join(root, "dist", "family");
const manifest = [];
async function emit(file, content) {
  if (
    /\beyJhbGci[A-Za-z0-9_-]+\.|-----BEGIN .*PRIVATE KEY|\/Users\/|\.codex\/|\.pbxproj|framebound\.family\.v1:[^"' +:]+:afterimage/.test(
      content.toString(),
    )
  )
    throw Error("Private content in " + file);
  const path = join(target, file);
  await mkdir(join(path, ".."), { recursive: true });
  await writeFile(path, content, { flag: "wx" });
  manifest.push(file);
}
for (const file of await readdir(dir, {
  recursive: true,
  withFileTypes: true,
})) {
  if (file.isDirectory()) continue;
  const name = join(file.parentPath, file.name).slice(dir.length + 1);
  if (
    !file.isFile() ||
    !/^(?:index\.html|catalog\.json|art\/icon\.png|assets\/[\w.-]+\.(?:js|woff2?|css|png))$/.test(
      name,
    )
  )
    throw Error("Unexpected output " + name);
  const content = await readFile(join(dir, name));
  if (
    /TMDB_READ_ACCESS_TOKEN|SUPABASE_(?:PUBLISHABLE_KEY|SECRET_KEY|URL)|sb_secret_|sb_publishable_/.test(
      content.toString(),
    )
  )
    throw Error("Server setting present in client");
  await emit("public/" + name, content);
}
const js = await build({
  absWorkingDir: root,
  stdin: {
    contents:
      'import {hostedHandler} from "./family/hosted-api.mjs";module.exports=hostedHandler();',
    resolveDir: root,
    loader: "js",
  },
  platform: "node",
  format: "cjs",
  target: "node22",
  bundle: true,
  write: false,
  external: ["canvas"],
  metafile: true,
});
const inputs = Object.keys(js.metafile.inputs);
if (
  inputs.some(
    (s) =>
      s.includes("local-posters") ||
      s.includes("/cache/") ||
      s.includes("/private/"),
  )
)
  throw Error("Unexpected server dependency");
await emit("lib/family.cjs", js.outputFiles[0].text);
for (const [file, depth] of [
  ["page", 1],
  ["auth", 1],
  ["library", 1],
  ["posters", 1],
  ["art/[file]", 2],
]) {
  await emit(
    "api/" + file + ".js",
    'module.exports = require("' + "../".repeat(depth) + 'lib/family.cjs");\n',
  );
}

const vercel = {
  framework: null,
  installCommand: "",
  buildCommand: "",
  outputDirectory: "public",
  regions: ["hnd1"],
  functions: { "api/**/*.js": { maxDuration: 60 } },
  headers: [
    {
      source: "/(.*)",
      headers: Object.entries({
        "X-Robots-Tag": "noindex, nofollow, noarchive",
        "X-Frame-Options": "DENY",
        "Referrer-Policy": "no-referrer",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy":
          "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; script-src 'self'; connect-src 'self'; font-src 'self' data:; style-src 'self' 'unsafe-inline'; img-src 'self' https: data:;",
      }).map(([key, value]) => ({ key, value })),
    },
  ],
};
await emit("vercel.json", JSON.stringify(vercel, null, 2));
await emit(
  "package.json",
  JSON.stringify({
    name: "framebound-family",
    private: true,
    engines: { node: "22.x" },
  }),
);
console.log(
  JSON.stringify({
    target,
    files: manifest.length,
    serverFiles: manifest.filter((p) => !p.startsWith("public/")),
  }),
);
