import { createContext, useContext, useId, useRef, useState } from "react";
import { Check, Translate } from "@phosphor-icons/react";
import { formatMessage, languages } from "./language.js";

export const Language = createContext(null);
export const useText = () => useContext(Language)?.translate ?? formatMessage;
export const useLocale = () => useContext(Language)?.locale ?? "zh-CN";

const names = { "zh-CN": "简体中文", "zh-TW": "繁體中文", en: "English" };

export function LanguageMenu() {
  const language = useContext(Language);
  const id = useId();
  const panel = useRef(null);
  const button = useRef(null);
  const [open, setOpen] = useState(false);
  if (!language) return null;
  const { choice, locale, setChoice, translate: tr, error } = language;
  const title = tr("界面语言") + " · " + names[locale];
  const close = () => {
    panel.current.hidePopover();
    button.current.focus({ preventScroll: true });
  };
  return (
    <div
      className="language-switch"
      onKeyDown={(e) => {
        const visible = panel.current.matches(":popover-open");
        if (e.key === "Escape" && visible) {
          e.preventDefault();
          e.stopPropagation();
          close();
        }
        if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
        e.preventDefault();
        e.stopPropagation();
        if (!visible)
          return panel.current.showPopover({ source: button.current });
        const items = [...panel.current.querySelectorAll("button")];
        const i =
          items.indexOf(document.activeElement) < 0
            ? languages.indexOf(choice)
            : items.indexOf(document.activeElement);
        const next =
          e.key === "Home"
            ? 0
            : e.key === "End"
              ? items.length - 1
              : (i + (e.key === "ArrowDown" ? 1 : -1) + items.length) %
                items.length;
        items[next].focus();
      }}
    >
      <button
        ref={button}
        type="button"
        className="language-trigger"
        popoverTarget={id}
        aria-expanded={open}
        aria-controls={id}
        aria-label={title}
        title={title}
      >
        <Translate size={23} aria-hidden="true" />
      </button>
      <div
        ref={panel}
        id={id}
        className="language-menu"
        role="group"
        popover="auto"
        aria-label={tr("界面语言")}
        onBeforeToggle={(e) => {
          if (e.newState === "open") {
            const r = button.current.getBoundingClientRect();
            e.currentTarget.style.top = r.bottom + 5 + "px";
            e.currentTarget.style.right =
              Math.max(12, window.innerWidth - r.right) + "px";
          }
        }}
        onToggle={(e) => {
          const visible = e.newState === "open";
          setOpen(visible);
          if (visible && !panel.current.contains(document.activeElement))
            panel.current
              .querySelector('[aria-pressed="true"]')
              ?.focus({ preventScroll: true });
        }}
        onBlur={(e) => {
          if (
            e.relatedTarget &&
            e.relatedTarget !== button.current &&
            !e.currentTarget.contains(e.relatedTarget)
          )
            e.currentTarget.hidePopover();
        }}
      >
        <strong>{tr("界面语言")}</strong>
        {languages.map((id) => (
          <button
            key={id}
            type="button"
            data-language={id}
            aria-pressed={choice === id}
            onClick={() => {
              setChoice(id);
              close();
            }}
          >
            <span lang={id === "auto" ? locale : id}>
              {id === "auto" ? tr("跟随浏览器") : names[id]}
            </span>
            {id === "auto" && (
              <small lang={language.browser}>{names[language.browser]}</small>
            )}
            {choice === id && (
              <Check size={16} weight="bold" aria-hidden="true" />
            )}
          </button>
        ))}
      </div>
      {error && (
        <span role="status" className="language-error">
          {tr("此设置仅在当前标签页生效。")}
        </span>
      )}
    </div>
  );
}
