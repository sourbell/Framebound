import {
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { ArrowRight, CaretDown } from "@phosphor-icons/react";
import { filmKey, label, pad } from "./collection.js";
import { Thumbnail } from "./Thumbnail.jsx";

const kinds = { director: "导演", set: "套装", range: "编号" };

export function slipText({ items, groups }) {
  const target =
    items.length === 1
      ? "《" + label(items[0].film) + "》"
      : "套内 " + items.length + " 部可选";
  return (
    "补完计划：" +
    target +
    " · " +
    groups
      .map((g) => g.label + " 已看 " + g.watched + "/" + g.total)
      .join(" · ")
  );
}

export function LastFilmMenu({ groups, pick, catalog, ref }) {
  const id = useId();
  const trigger = useRef(null);
  const menu = useRef(null);
  const [expanded, setExpanded] = useState(false);
  const [opened, setOpened] = useState(null);
  const [box, setBox] = useState(null);
  useImperativeHandle(ref, () => ({
    showBox(film, items, button) {
      setBox({ film, items, button });
      menu.current.showPopover({ source: button });
    },
  }));
  useLayoutEffect(() => {
    if (!expanded) return;
    const list = menu.current;
    const anchor = (box?.button ?? trigger.current).getBoundingClientRect();
    const above = anchor.top > innerHeight - anchor.bottom;
    list.style.maxHeight =
      Math.max(100, (above ? anchor.top : innerHeight - anchor.bottom) - 20) +
      "px";
    list.style.left =
      Math.max(
        12,
        Math.min(
          anchor.right - list.offsetWidth,
          innerWidth - list.offsetWidth - 12,
        ),
      ) + "px";
    list.style.top = above ? "auto" : anchor.bottom + 6 + "px";
    list.style.bottom = above ? innerHeight - anchor.top + 6 + "px" : "auto";
    list.scrollTop = 0;
    list.querySelector("button")?.focus({ preventScroll: true });
    const close = () => list.hidePopover();
    window.addEventListener("resize", close);
    window.addEventListener("scroll", close);
    return () => {
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", close);
    };
  }, [expanded, groups, box]);
  function choose(item) {
    menu.current.hidePopover();
    (box?.button ?? trigger.current).focus({ preventScroll: true });
    pick(item);
  }
  function films(items) {
    return items.map((item) => (
      <button
        className="last-film"
        key={filmKey(item.film)}
        onClick={() => choose(item)}
      >
        <Thumbnail film={item.film} />
        <span className="last-copy">
          <strong>{label(item.film)}</strong>
          <small>
            {item.film.memberKey && "套内 "}#{pad(item.spine)}
            {item.film.year && "　·　" + item.film.year}
            {item.upcoming && "　·　CC 待发行"}
          </small>
        </span>
        <ArrowRight size={16} />
      </button>
    ));
  }
  return (
    <>
      <button
        className="last-trigger"
        ref={trigger}
        aria-expanded={expanded}
        popoverTarget={id}
        aria-label={"补完计划，" + groups.length + " 组已看过半"}
        title="查看 CC 中已看过半的套装、导演作品和编号区段"
      >
        <i className="slip-paper" aria-hidden="true" />
        补完计划
        <CaretDown size={13} />
      </button>
      <div
        id={id}
        ref={menu}
        className="last-menu"
        popover="auto"
        role="group"
        aria-label="补完计划"
        onToggle={(e) => {
          const show = e.newState === "open";
          setExpanded(show);
          if (!show) {
            setOpened(null);
            setBox(null);
          }
        }}
        onBlur={(e) => {
          if (
            e.relatedTarget &&
            !e.currentTarget.contains(e.relatedTarget) &&
            e.relatedTarget !== trigger.current
          )
            menu.current.hidePopover();
        }}
        onKeyDown={(e) => {
          if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
          e.preventDefault();
          const buttons = [...menu.current.querySelectorAll("button")];
          const next =
            buttons.indexOf(e.target) + (e.key === "ArrowDown" ? 1 : -1);
          buttons[(next + buttons.length) % buttons.length].focus();
        }}
      >
        <div className="last-heading">
          <strong>
            {box ? label(box.film) : "补完计划 · " + groups.length + " 组"}
          </strong>
          <span>
            {box ? box.items.length + " 部可选" : "已看过半 · 按进度排列"}
          </span>
        </div>
        {expanded &&
          (box
            ? films(box.items)
            : groups.map((group) => {
                const { kind, total, watched, remaining } = group;
                const key = kind + ":" + (group.spine ?? group.label);
                const first = remaining[0];
                const multiple = remaining.length > 1;
                const active = multiple && opened === key;
                const cover =
                  kind === "set" && multiple
                    ? catalog.find((edition) => edition.spine === group.spine)
                    : first.film;
                return (
                  <div className="last-group" key={key}>
                    <button
                      aria-expanded={multiple ? active : undefined}
                      onClick={(e) => {
                        if (!multiple) return choose(first);
                        setOpened(active ? null : key);
                        const row = e.currentTarget;
                        requestAnimationFrame(() => {
                          if (!row.isConnected) return;
                          const list = menu.current;
                          const top =
                            row.offsetTop - list.firstElementChild.offsetHeight;
                          if (!active || top < list.scrollTop)
                            list.scrollTop = top;
                        });
                      }}
                    >
                      <Thumbnail film={cover ?? first.film} />
                      <span className="last-copy">
                        <strong>
                          <small>{kinds[kind]}</small>
                          {group.label}
                        </strong>
                        <small>
                          {multiple
                            ? "还剩 " +
                              remaining.length +
                              " 部 · " +
                              (active ? "收起" : "展开片目")
                            : "《" +
                              label(first.film) +
                              "》" +
                              (first.upcoming ? " · CC 待发行" : "")}
                        </small>
                      </span>
                      <span
                        className="last-progress"
                        aria-label={
                          "已看 " + watched + " 部，共 " + total + " 部"
                        }
                      >
                        <span>
                          <b>{watched}</b> / {total}
                        </span>
                        <i
                          style={{ "--watched": (watched / total) * 100 + "%" }}
                        />
                      </span>
                      {multiple ? (
                        <CaretDown size={16} />
                      ) : (
                        <ArrowRight size={16} />
                      )}
                    </button>
                    {active && (
                      <div className="last-remaining">{films(remaining)}</div>
                    )}
                  </div>
                );
              }))}
      </div>
    </>
  );
}
