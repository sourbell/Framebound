import { execFile } from "node:child_process";

// Measure the letters at display size, not the much larger source resolution.
// Contrast is against the shaded side of the hero, including alpha blending.
const linear = Array.from({ length: 256 }, (_, n) => {
  const s = n / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
});
const reject = (reason) => ({ ok: false, score: 0, reason });

export function inspectPixels(rgba, width, height) {
  const area = width * height;
  if (!area || rgba.length !== 4 * area) return reject("decode");
  let clear = 0,
    ink = 0,
    visible = 0,
    contrast = 0;
  let left = width,
    right = -1,
    top = height,
    bottom = -1;
  for (let i = 0; i < area; i++) {
    const alpha = rgba[4 * i + 3] / 255;
    if (alpha < 0.12) {
      clear++;
      continue;
    }
    ink += alpha;
    const bg = (1 - alpha) * 20;
    const r = Math.round(rgba[4 * i] * alpha + bg);
    const g = Math.round(rgba[4 * i + 1] * alpha + bg);
    const b = Math.round(rgba[4 * i + 2] * alpha + bg);
    const light = 0.2126 * linear[r] + 0.7152 * linear[g] + 0.0722 * linear[b];
    // Strong reds read better than their luminance alone would suggest.
    if (light < 0.125 && !(r > 180 && light > 0.1)) continue;
    visible += alpha;
    contrast += alpha * Math.min(1, light / 0.52);
    const x = i % width,
      y = Math.floor(i / width);
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }
  if (!ink) return reject("blank");
  if (clear / area < 0.08) return reject("opaque");
  if (visible / ink < 0.31) return reject("dark");
  const w = (right - left + 1) / width,
    h = (bottom - top + 1) / height;
  if (w < 0.62 || h < 0.48) return reject("padding");
  const density = visible / area;
  if (density < 0.022) return reject("thin");
  const score = Math.round(
    35 * (contrast / ink) +
      25 * Math.min(1, density / 0.19) +
      20 * w * h +
      20 * Math.min(1, width / height / 2.4, (5 * height) / width),
  );
  return { ok: true, score, reason: "ok" };
}

export async function inspectLogo(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length > 8 * 1024 * 1024)
    return reject("decode");
  const format =
    bytes.toString("hex", 0, 8) === "89504e470d0a1a0a"
      ? "png"
      : bytes.toString("ascii", 0, 4) === "RIFF" &&
          bytes.toString("ascii", 8, 12) === "WEBP"
        ? "webp"
        : null;
  if (!format) return reject("decode");

  // Fixed coders, stdin/stdout only. The two header lines give source and
  // sample dimensions; the remaining bytes are straight-alpha sRGB.
  const dimensions = ["-format", "%w %h\n", "-write", "info:-"];
  const sample = await new Promise((resolve, fail) => {
    const proc = execFile(
      "magick",
      [
        "-limit",
        "thread",
        "1",
        "-limit",
        "memory",
        "96MiB",
        "-limit",
        "disk",
        "0",
        format + ":-[0]",
        ...dimensions,
        "-colorspace",
        "sRGB",
        "-resize",
        "280x92>",
        ...dimensions,
        "-depth",
        "8",
        "rgba:-",
      ],
      { encoding: "buffer", timeout: 5000, maxBuffer: 128 * 1024 },
      (error, data) => {
        if (error?.code === "ENOENT") return fail(error);
        resolve(error ? null : data);
      },
    );
    // An invalid or oversized image can make the decoder close stdin early.
    proc.stdin.on("error", () => resolve(null));
    proc.stdin.end(bytes);
  });
  const header = sample
    ?.toString("ascii", 0, 48)
    .match(/^(\d+) (\d+)\n(\d+) (\d+)\n/);
  if (!header) return reject("decode");
  const [width, height, w, h] = header.slice(1).map(Number);
  if (width < 300 || width / height < 0.95 || width / height > 9)
    return reject("dimensions");
  return inspectPixels(sample.subarray(header[0].length), w, h);
}
