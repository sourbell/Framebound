import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Language } from "./Language.jsx";
import { settings, onChange } from "./runtime.js";
import { createTranslator } from "./translations.js";
import {
  brandNames,
  browserLanguage,
  languageKey,
  preference,
  resolveLanguage,
  watchExtensionLanguage,
} from "./language.js";
import "./language.css";

function read() {
  try {
    return preference(settings.getItem(languageKey));
  } catch {
    return "auto";
  }
}

const extensionStorage =
  globalThis.location?.protocol === "chrome-extension:"
    ? globalThis.chrome?.storage
    : null;

// Keep all component instances alive when switching. In particular, a
// language change must never restart sync or replace an open diary draft.
export function LanguageProvider({ children }) {
  const [choice, choose] = useState(read);
  const manual = useRef(false);
  const [error, failed] = useState(false);
  const [browser, setBrowser] = useState(() =>
    resolveLanguage("auto", browserLanguage()),
  );
  const locale = resolveLanguage(choice, browser);
  const translate = useMemo(() => createTranslator(locale), [locale]);
  useLayoutEffect(() => {
    document.documentElement.lang = locale;
    document.title = brandNames[locale];
  }, [locale]);
  useEffect(() => {
    const change = () => setBrowser(resolveLanguage("auto", browserLanguage()));
    window.addEventListener("languagechange", change);
    const stop =
      watchExtensionLanguage((value, initial) => {
        if (initial && manual.current) return;
        choose(value);
        failed(false);
        try {
          settings.setItem(languageKey, value);
        } catch {
          /* mirrored for first paint only */
        }
      }, extensionStorage) ?? onChange(languageKey, () => choose(read()));
    return () => {
      stop?.();
      window.removeEventListener("languagechange", change);
    };
  }, []);
  const setChoice = (value) => {
    const selected = preference(value);
    manual.current = true;
    choose(selected);
    failed(false);
    const area = extensionStorage?.local;
    try {
      settings.setItem(languageKey, selected);
    } catch {
      if (!area) failed(true);
    }
    if (area) area.set({ [languageKey]: selected }).catch(() => failed(true));
  };
  return (
    <Language.Provider
      value={{ choice, setChoice, locale, browser, translate, error }}
    >
      {children}
    </Language.Provider>
  );
}
