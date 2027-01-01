// Shared by the extension iframe and the isolated content script. Never read
// Douban page storage or a library to determine a display preference.
export const languageKey = "framebound.ui.language";
export const languages = ["auto", "zh-CN", "zh-TW", "en"];
export const brandNames = {
  "zh-CN": "帧藏 · Framebound",
  "zh-TW": "幀藏 · Framebound",
  en: "Framebound",
};
export const preference = (value) =>
  languages.includes(value) ? value : "auto";

// Keep placeholders positional so every language can choose its word order.
// Substituted values (including titles and notes) are never looked up again.
export const formatMessage = (message, ...args) =>
  args.length && typeof message === "string"
    ? message.replace(/\{(\d+)\}/g, (token, i) => args[i] ?? token)
    : message;

export function resolveLanguage(choice, browser) {
  if (preference(choice) !== "auto") return choice;
  if (!browser) return "zh-CN";
  const [language, ...tags] = browser
    .toLowerCase()
    .replaceAll("_", "-")
    .split("-");
  if (language !== "zh") return "en";
  if (tags.includes("hans")) return "zh-CN";
  return tags.some((part) => ["hant", "tw", "hk", "mo"].includes(part))
    ? "zh-TW"
    : "zh-CN";
}

export function browserLanguage() {
  return (
    globalThis.chrome?.i18n?.getUILanguage?.() ||
    globalThis.navigator?.language ||
    globalThis.navigator?.languages?.[0]
  );
}

export function watchExtensionLanguage(
  update,
  api = globalThis.chrome?.storage,
) {
  if (!api?.local) return;
  let live = true;
  let changed = false;
  const listener = (changes, area) => {
    if (area !== "local" || !changes[languageKey]) return;
    changed = true;
    update(preference(changes[languageKey].newValue));
  };
  api.onChanged.addListener(listener);
  api.local
    .get(languageKey)
    .then((data) => {
      if (live && !changed) update(preference(data[languageKey]), true);
    })
    .catch(() => {
      // The extension may have just reloaded. Keep the current UI language.
    });
  return () => {
    live = false;
    api.onChanged.removeListener(listener);
  };
}
