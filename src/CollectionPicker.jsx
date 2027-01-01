import { useText } from "./Language.jsx";
import { useId, useRef, useState } from "react";
import { CaretDown, Check } from "@phosphor-icons/react";
import { polls } from "./polls.js";

const sources = [
  ["criterion", "CRITERION", "标准收藏 · 收藏图谱"],
  ...Object.entries(polls).map(([value, p]) => [
    value,
    p.label,
    (p.edition ??
      (p.brand === "BFI" ? "视与听" : p.year ? p.year + " 版" : "影史佳片")) +
      " · " +
      p.rows.length.toLocaleString("en-US") +
      " 部",
    p.name,
  ]),
  ["series", "SERIES", "BBC · WGA · 日剧学院赏 · 百想等", "剧集书架"],
];

export function CollectionPicker({ source, change }) {
  const tr = useText();
  const id = useId(),
    menu = useRef(null),
    trigger = useRef(null);
  const [expanded, setExpanded] = useState(false);
  const current = sources.find(([value]) => value === source);
  function focusItem(offset) {
    const items = [...menu.current.querySelectorAll("button")];
    const active = items.indexOf(document.activeElement);
    items[(active + offset + items.length) % items.length].focus();
  }
  return (
    <div
      className="collection-picker"
      onKeyDown={(e) => {
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          if (!expanded) menu.current.showPopover({ source: trigger.current });
          else focusItem(e.key === "ArrowDown" ? 1 : -1);
        }
      }}
    >
      <button
        className="collection-trigger"
        ref={trigger}
        aria-label={
          tr("切换片单，当前 ") +
          [tr(current[1]), tr(current[3])].filter(Boolean).join(" ")
        }
        aria-expanded={expanded}
        popoverTarget={id}
      >
        <span className="collection-label">{current[1]}</span>
        <CaretDown size={15} weight="bold" />
      </button>
      <div
        ref={menu}
        id={id}
        popover="auto"
        role="group"
        aria-label={tr("选择片单")}
        className="collection-menu"
        onToggle={(e) => {
          const shown = e.newState === "open";
          setExpanded(shown);
          if (shown)
            menu.current
              .querySelector('[aria-pressed="true"]')
              .focus({ preventScroll: true });
        }}
        onBlur={(e) => {
          if (
            e.relatedTarget &&
            e.relatedTarget !== trigger.current &&
            !e.currentTarget.contains(e.relatedTarget)
          )
            menu.current.hidePopover();
        }}
      >
        {sources.map(([value, name, subtitle, pollName]) => (
          <button
            key={value}
            aria-pressed={source === value}
            onClick={() => {
              menu.current.hidePopover();
              trigger.current.focus({ preventScroll: true });
              if (source !== value) change(value);
            }}
          >
            <span>
              {name}
              {pollName && <b>{tr(pollName)}</b>}
              <small>{tr(subtitle)}</small>
            </span>
            {value === source && <Check weight="bold" size={18} />}
          </button>
        ))}
      </div>
    </div>
  );
}
