// Check actual display-size transparencies before accepting a catalogue entry.
import { execFile } from "node:child_process";
import assert from "node:assert/strict";
import { promisify } from "node:util";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { inspectLogo } from "./logo-quality.mjs";
import reviewed from "../src/title-art.json" with { type: "json" };
import catalog from "../public/catalog.json" with { type: "json" };
import { titleKey } from "../src/artwork.js";

const cache = process.argv[2];
if (!cache) throw new Error("Specify the directory containing catalog/");
const chinese = process.argv.includes("--chinese");
const checked = join(cache, "checked");
await mkdir(checked, { recursive: true });
const curl = promisify(execFile);
const scores = new Map();
const known = new Set(catalog.map(titleKey).filter(Boolean));
const pages = new Map();
const failures = new Set();
let stopped = false;
// Exact files rejected at contact-sheet review: indistinct small text,
// low contrast against the still, or visible rectangular mattes.
const rejected = new Set([
  "fRu0U9O39ZEF4g541SSFP8DKykv", // Election: English is the dominant line
  "iCk356yNZqnMc0u7TQESYCfUcXh", // Gate of Flesh: Japanese, not Chinese
  "c3UAPLWU8ekqzCqRTIKY9Y6sEUf", // #37 时光大盗 — low contrast or English-dominant
  "sbNYhhuxkqWcQa10JBVbJC3ADCB", // #514 与魔鬼共骑 — low contrast or English-dominant
  "mRk2e0WTLsYPMUyZVMuL58SDpNQ", // #666 鬼童院 — low contrast or English-dominant
  "nyE3ArCw1UPomxdNl7fvNW1hz5K", // #904 呢个校园选乜鬼 — low contrast or English-dominant
  "xhrU50Fka3RKvACNhiNdB70bbYr", // Taipei Story: keep the reviewed English-led layout in the main index
  "8qfKzpzJIBSjVM2oQq4n5xZwO1A", // Colonel Blimp
  "3QTov60s4IkdG8OOPXbx5Ibdb9G",
  "iFEXhsVI7jrpGKtoHfDMgNiTZp2",
  "6MAc6BHqygEplOo6PO1WBf6vy6A",
  "z1jpkReD3giGB3rrgKVuBhEg7es", // Kanal
  "f58UqIR6XDZ18jbBgwMIinqy8IK", // The Exterminating Angel
  "qakEX9LxneVfDTzWSvmx9wHGNQU", // Merry Christmas Mr. Lawrence
  "2L2PUltoOMKKwYgVjst1WFs38jC", // Identification of a Woman
  "sxmgl8anhmucFzaPaBlOI0PmNxq", // Barcelona
  "ePIrZjkMbC8WsgTrcptJvSA3bRT", // Mysterious Object at Noon
  "8BJPm5AwS0LpBNJgRjhHrFXpfm7", // Graduation
  "2FF48vuLrcor6of0x6thANsNKvx", // Police Story II: prefer Chinese first
  "9u2PDSoda13jnoRfm3DcCwmt64d",
  "kPCQBHExm9jWKwvIZZWrYXfdcem", // Shampoo: clearer lettering without the illustration
  "4yj4R3f175BgFY93CQIRepd2dHO", // All About Eve
  "7GBnDKJSJfn4fmsIcUd2XdLPvlc",
  "iXT6XBS0OR7o9HClQCKs1l79AB4",
  "xSb1MHw8IJ4HJyOfit8rxtN14EU",
  "wjmFNZznQqSTrqMjytXA7oV3evb", // Beasts of No Nation: streaming service lockup
  "rsfh6jc8Lb1tz6REM762ttTrWuv", // Alternate Chinese release titles
  "bW1L0LALnESVyH6CHw8ZoQsnfaE",
  "9EXLSzG09lr9hfPVcGksrQMrdf8", // Graduation: very thin strokes
  "ZUhNf1DO7KqF8q41bwMMawu59L", // Dekalog: credits and festival text
  "yc0uMzwhJWKIaQQr6c4QzGmFnwg", // Invention for Destruction
  "rUj9RAZgwW03F9jGu2kQn394OdF",
]);
const preferred = new Set([
  "n7Y8W4xuBCjV9MsIieoSLWo36Ts", // #13 沉默的羔羊
  "fXSDFoBrxtsSxh39rgCLdKt9l1f", // #51 妙想天开
  "wRrDG4I6SAsOwzBuHN5vXE23kzO", // #779 穆赫兰大道
  "PBX69AnIaweA4zYqCJILnxqYPb", // #839 少年时代
  "155AVxjlEjtaZgg3aBahW2iAWnj", // #857 爱在黎明破晓前
  "9Na2VSSq9Wk9K8mMYD232GKln1S", // #858 爱在日落黄昏时
  "1psSGPdBh7mMjyANxsgFlkDed5n", // #859 爱在午夜希腊时
  "5CA0EhhKa3Dyr8JGUZBJAi0K0sh", // #1101 原钻
  "av4Ra1Y39CXaTF2menrqNhmqfFF", // #1136 驾驶我的车
  "8y1Nrac76WzHLInXjRUMhBrm6u5", // #1171 殉情记
  "5Ejy2UAhh69y8VEqVWq33nsGhor", // #1195 不速之吓
  "9cPgl5zORzlNiFIY4dvDmp8XBeE", // #1242 水形物语
  "mfSF5y5n8CG0Kpr76dlfrti9xaM", // #1259 阿诺拉
  "upwWqqarj9xh9ricsIfjBUgF6Tm", // #1332 科学怪人
  "i6gFr7gamvjm7WjVdoE91A1Nhha", // #1334 我心狂野
  "ccCametwxk0gHrGcB45fY4Wgcu4", // The Others
  "iOtp8eYJG3e18rqLEaUF8Hnf741", // Guillermo del Toro’s Pinocchio
]);

// Chinese artwork may use a different release title. Keep the catalogue
// name visible in that case, tied to the actual file, not the film ID.
const alternateTitles = new Set([
  "qtrFhzizFgAZe0p2X87KXW45PuB", // 世界末日
  "xqNQEtu2ECSSFnqA6RpqySZRzGU", // 谜中谜
  "7kp95WfBY2rLqR0Mq4CXmCPhquh", // 偷窥狂
  "vVzjKBC2KGVIFghDPI0dVKpOBWU", // 蝴蝶梦
  "wyoluxR7VFOvH63UXTRqz7zdx2p", // 朱尔与吉姆
  "9F3P4OhJ0cQrfatH75icpJVAXEd", // 魔影袭人来
  "brT8xgl25I1mZzNjmqtzIve7wO", // 冒一切风险的阶级
  "iNE6QBscjL6PHvjZAyLaikjquIg", // 返老还童
  "vOMMtT4Ws2LUb4ZCdLvi4mJAsbG", // 忠魂鹃血
  "fGH8WjqHgYD9UkQvmIZS4rpfcpH", // 巴黎，德州
  "sOxcwwbEKsH5YvI1kIVILUOhib7", // 穿越大吉岭
  "nvypTrjQ2glznKxRMY3AOtkLK7K", // 死吻
  "dQaGxiFlLQ9EUbMLMB2UyRdPSHe", // 三色之蓝
  "44sBifIWFgGD7BlBKBux8Yw7HIp", // 三色之白
  "hhzNLCIyQE2BpUT8nzYBFaXY9IJ", // 三色之红
  "wxBQcugoat1Ge2XZQibZ6WYp0FK", // 青楼怨妇
  "i1Drtcj08pe28VSTkoEqU2oXOT4", // 哥吉拉
  "xf4XSAAt9OfVyPuasNreImqRMA1", // 魔鬼一族
  "lLhiJcrV2fkb02MzoJ2pvaMChWg", // 温心港湾
  "xZ1b3C4NbFXAFT38EbtGgEApe7p", // 致命游戏
  "gzh93VQ1e59K0te6DTp3hGtCdJi", // 魔鬼怪婴
  "7f0oSdrt1g750rJhhs9buQI4oPn", // 了不起的狐狸爸爸
  "3yCmYlNRY3zzqNuVFIcx7y9MdKQ", // 橡皮头
  "zYYdzvulNpWwFKNf0clmuKbEFEz", // 剃刀边缘
  "tu5PC9u7yddrqu9NjyBhApBzHxu", // 月升王国
  "oUm2fjoR4VBy9pFLrVFGMImf2Kt", // 潘神的迷宫
  "1XdIypyjrMUxdCg6xYM5PRjGbgS", // 鱿鱼和鲸
  "cqxRnblpO7rWT2xAtVeVvF3mwqG", // 平步青云
  "4dNdNOkhBopKcMqyks6XZYvQFui", // 恋人絮语
  "pTOXOxrCQ6yXCKg4erGpVMtnTOY", // 蓝丝绒
  "nWOE9BLTBbHoAGyiFiYEPXR079A", // 龙虎榜
  "46mOSZzhXvMCrU1fbsunXKp2hZS", // 燃烧女子的肖像
  "o0dSZEuC83OaoHsLyDkPqcwyDAc", // 见证
  "uyZxqX2cGGmdgCIRE4uFX4xPXKv", // 公民凯恩
  "r0cNRYm6JRGTK4ChWnzOQeQqWPG", // 奥客嘉
  "e3LB3DNe41pENBA1tU9m3yR38gF", // 愤怒的公牛
  "5ZM4x4ZmUX80gTfMi2LnpMuyvap", // 金属之声
  "verHmgb0Jdvl2vEMMGYi4oYZ63x", // 犬之力
  "dQjbpgAmOobTUYeoS0XFrTOkZYE", // 机器人瓦力
  "8y1Nrac76WzHLInXjRUMhBrm6u5", // 殉情记
  "vPU1DTWFDCc6K2EqSZmM8R2U4RV", // 塞尔玛与路易丝
  "5Ejy2UAhh69y8VEqVWq33nsGhor", // 不速之吓
  "73mkypfvQGXKYJTKOGkzEEIqXuk", // 木偶奇遇记
  "aikJaaC88jIikL0kI1CfPdCNfsh", // 坠落的审判
  "hnzczYG2D0McKADDmXAt7qFpUOi", // 都是陌生人
  "8OLXC4ciK9NyS0Nx0wRfRpyePAI", // 重生
  "bs3jXSuzrPLZzRpt2YtuPYCvteh", // 情感的价值
  "hYKhF1MWmbhpwC8pNdjIOkIh2rd", // 普通事故 → 只是一場意外
  "i6gFr7gamvjm7WjVdoE91A1Nhha", // 我心狂野
  "8NxtbmbL38NquFNVZXM1y0npusm", // 迈克尔·克莱顿
]);

async function inspect(path) {
  if (scores.has(path)) return scores.get(path);
  if (failures.has(path) || stopped) return;
  try {
    const url = "https://image.tmdb.org/t/p/w500/" + path + ".png";
    const { stdout } = await curl("curl", ["-fsS", "--max-time", "15", url], {
      encoding: "buffer",
      maxBuffer: 8 * 1024 * 1024,
    });
    const result = await inspectLogo(stdout);
    if (result.reason === "decode") throw new Error("Invalid image");
    scores.set(path, result);
    await writeFile(
      join(checked, path + ".json"),
      JSON.stringify({ path, ...result }),
    );
    return result;
  } catch (error) {
    if (error.code === "ENOENT") throw error;
    if (/\b(403|429)\b/.test(error.message)) stopped = true;
    failures.add(path);
    if (failures.size <= 4 || stopped) console.warn(error.message.slice(-160));
  }
}

async function loadFiles(folder, accept) {
  for (const file of await readdir(folder)) {
    if (!file.endsWith(".json")) continue;
    accept(JSON.parse(await readFile(join(folder, file), "utf8")));
  }
}
await loadFiles(checked, (item) => scores.set(item.path, item));
await loadFiles(join(cache, "catalog"), (page) => {
  if (!known.has(page.id)) return;
  if (chinese ? reviewed[page.id]?.[0] === "zh" : reviewed[page.id]) return;
  if (chinese && page.lang !== "zh") return;
  if (!pages.has(page.id)) pages.set(page.id, []);
  pages.get(page.id).push(page);
});
const jobs = Array.from(pages.entries());
const proposals = {};
let done = 0;
async function work() {
  while (!stopped && jobs.length) {
    const [id, group] = jobs.shift();
    const allowed = new Set(["en", "zh", ...group.map((p) => p.lang)]);
    const preference = (l) => (l === "zh" ? 3 : l === "en" ? 1 : 2);
    const paths = new Set();
    const options = group
      .flatMap((p) => p.logos)
      .filter((item) => {
        const { width, height, path, language } = item;
        if (
          rejected.has(path) ||
          (chinese && language !== "zh") ||
          width < 300 ||
          width / height < 0.95 ||
          width / height > 9 ||
          !allowed.has(language) ||
          !/^[a-z]{2}$/.test(language) ||
          !/^[A-Za-z0-9]+$/.test(path) ||
          paths.has(path)
        )
          return false;
        paths.add(path);
        return true;
      })
      .sort(
        (a, b) =>
          Number(b.language === "zh") - Number(a.language === "zh") ||
          Number(preferred.has(b.path)) - Number(preferred.has(a.path)) ||
          Number(b.locale === "zh-CN") - Number(a.locale === "zh-CN") ||
          Number(a.width / a.height < 1.35) -
            Number(b.width / b.height < 1.35) ||
          preference(b.language) - preference(a.language),
      );
    let best;
    for (const item of options) {
      if (best?.language === "zh" && item.language !== "zh") break;
      if (best && item.language !== "zh" && item.width / item.height < 1.35)
        break;
      const result = await inspect(item.path);
      if (!result?.ok || result.score < 56) continue;
      const rank =
        result.score +
        15 * preference(item.language) +
        (item.locale === "zh-CN" ? 12 : 0);
      if (!best || rank > best.rank)
        best = { ...item, rank, score: result.score };
      if (result.score >= 80 || preferred.has(item.path)) break;
    }
    if (best) proposals[id] = best;
    if (++done % 100 === 0)
      console.log({
        done,
        selected: Object.keys(proposals).length,
        failures: failures.size,
      });
  }
}
await Promise.all(Array.from({ length: 7 }, work));
console.log({
  done,
  selected: Object.keys(proposals).length,
  failures: failures.size,
});
if (stopped) throw new Error("Image checks paused");
await writeFile(
  join(cache, chinese ? "chinese-proposals.json" : "proposals.json"),
  JSON.stringify(proposals, null, 2),
);
// This merge deliberately requires a separate, explicit approval step.
// Updating a reviewed non-Chinese logo requires a Chinese-only review.
if (process.argv.includes("--merge")) {
  assert.equal(failures.size, 0, "Recheck failed image requests first");
  const merged = { ...reviewed };
  for (const id of known) {
    if (!chinese) {
      if (merged[id]) continue;
      assert(pages.has(id), "Missing title-art lookup: " + id);
    }
    const choice = proposals[id];
    if (!choice || (chinese && choice.language !== "zh")) continue;
    merged[id] = [choice.language, choice.path];
    if (alternateTitles.has(choice.path)) merged[id].push("alias");
  }
  const keys = Object.keys(merged);
  assert.equal(
    new Set(Object.values(merged).map(([, path]) => path)).size,
    keys.length,
    "Repeated artwork",
  );
  const rows = keys.map(
    (key) =>
      "  " +
      JSON.stringify(key) +
      ": " +
      JSON.stringify(merged[key]).replaceAll(",", ", "),
  );
  await writeFile(
    new URL("../src/title-art.json", import.meta.url),
    "{\n" + rows.join(",\n") + "\n}\n",
  );
  console.log({ total: keys.length, fallback: catalog.length - keys.length });
}
