import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import {
  languageKey,
  preference,
  resolveLanguage,
  watchExtensionLanguage,
} from "../src/language.js";
import { createTranslator } from "../src/translations.js";
import english from "../src/locales/en.json" with { type: "json" };
import traditional from "../src/locales/zh-TW.json" with { type: "json" };
import manifest from "../public/manifest.json" with { type: "json" };

test("automatic selection respects Chinese scripts, regional tags, and manual overrides", () => {
  for (const match of ["zh", "zh-Hans", "zh_CN", "zh-SG", "zh-Hans-TW"])
    assert.equal(resolveLanguage("auto", match), "zh-CN");
  for (const match of ["zh-Hant", "zh-TW", "zh-hk", "zh_MO", "zh-Hant-CN"])
    assert.equal(resolveLanguage("auto", match), "zh-TW");
  for (const match of ["en-US", "en", "fr", "ja-JP"])
    assert.equal(resolveLanguage("auto", match), "en");
  assert.equal(preference("invalid"), "auto");
  assert.equal(resolveLanguage(null, "zh-HK"), "zh-TW");
  assert.equal(resolveLanguage("en", "zh-CN"), "en");
  assert.equal(resolveLanguage("zh-TW", "en-US"), "zh-TW");
  assert.equal(resolveLanguage("zh-CN", "zh-HK"), "zh-CN");
});

test("both bundled translations have the same complete placeholders and manifest keys", async () => {
  assert.deepEqual(
    Object.keys(english).sort(),
    Object.keys(traditional).sort(),
  );
  const slots = (s) => s.match(/\{\d+\}/g)?.sort() ?? [];
  for (const [key, value] of Object.entries(english)) {
    assert.deepEqual(slots(value), slots(key), key);
    assert.deepEqual(slots(traditional[key]), slots(key), key);
    assert.doesNotMatch(value, /\p{Script=Han}/u, key);
  }
  for (const [locale, folder] of [
    ["zh-CN", "zh_CN"],
    ["zh-TW", "zh_TW"],
    ["en", "en"],
  ]) {
    const path = new URL(
      "../public/_locales/" + folder + "/messages.json",
      import.meta.url,
    );
    const messages = JSON.parse(await readFile(path, "utf8"));
    for (const field of [manifest.action.default_title, manifest.description]) {
      const key = field.match(/^__MSG_(.+)__$/)[1];
      assert.ok(messages[key].message);
    }
    assert.equal(
      messages.openFramebound.message,
      createTranslator(locale)("打开帧藏 · Framebound"),
    );
  }
});

test("translated labels retain ranks, dates and episode progress without interpreting film titles", () => {
  const en = createTranslator("en"),
    tw = createTranslator("zh-TW"),
    cn = createTranslator("zh-CN");
  assert.equal(en("并列第 129 名"), "Tied #129");
  assert.equal(en("BFI 影评人 #5"), "BFI Critics #5");
  assert.equal(tw("套内单片 · SPINE #0147"), "套內單片 · SPINE #0147");
  assert.equal(
    en("学院赏 第 22 届 获奖 S03"),
    "Drama Academy Edition 22 · Winner S03",
  );
  assert.equal(en("1 部"), "1 film");
  assert.equal(en("11 月"), "Nov");
  assert.equal(en("1990 年代"), "1990s");
  assert.equal(tw("补完计划"), "補完計畫");
  assert.equal(cn("第 {0} 次观看", 11), "第 11 次观看");
  assert.equal(
    en("用 {0} 打开《{1}》", "Rex", "看过 {0} · 我的收藏"),
    "Open “看过 {0} · 我的收藏” in Rex",
  );
  assert.equal(
    en("豆瓣暂时无法读取（403），请稍后再试。"),
    "Douban is unavailable (403). Please try again later.",
  );
  assert.equal(
    en("「看过」剧集 · 第 2 / 9 页，已读 30 / 123 条"),
    "Watched · Series · Page 2 / 9 · 30 / 123 read",
  );
  assert.equal(
    tw("「想看」电影 · 第 1 页，已读 0 条"),
    "想看 · 電影 · 第 1 頁，已讀 0 條",
  );
});

test("only the language key is read; a slow storage read cannot undo a live change", async () => {
  const pending = Promise.withResolvers();
  const events = [];
  let listener;
  const stop = watchExtensionLanguage((value) => events.push(value), {
    local: {
      get(key) {
        assert.equal(key, languageKey);
        return pending.promise;
      },
    },
    onChanged: {
      addListener(fn) {
        listener = fn;
      },
      removeListener(fn) {
        assert.equal(fn, listener);
        listener = null;
      },
    },
  });
  listener({ other: { newValue: "en" } }, "local");
  listener({ [languageKey]: { newValue: "en" } }, "sync");
  listener({ [languageKey]: { newValue: "zh-TW" } }, "local");
  pending.resolve({ [languageKey]: "zh-CN" });
  await pending.promise;
  assert.deepEqual(events, ["zh-TW"]);
  listener({ [languageKey]: {} }, "local");
  assert.deepEqual(events, ["zh-TW", "auto"]);
  stop();
  assert.equal(listener, null);
});
