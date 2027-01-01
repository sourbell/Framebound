import { useText } from "./Language.jsx";
import {
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { ArrowRight, CaretDown, CheckCircle } from "@phosphor-icons/react";
import { filmKey, label, pad, rankLabel, stamp } from "./collection.js";
import { Thumbnail } from "./Thumbnail.jsx";

const kinds = { director: "导演", set: "套装", milestone: "里程碑" };

export function slipText({ items, groups }, tr) {
  const target =
    items.length === 1
      ? "《" + label(items[0].film) + "》"
      : tr("套内 {0} 部可选", items.length);
  return tr(
    "补完计划：{0} · {1}",
    target,
    groups
      .map((g) => tr("{0} 已看 {1}/{2}", g.label, g.watched, g.total))
      .join(" · "),
  );
}

export function LastFilmMenu({ groups, pick, catalog, ref }) {
  const tr = useText();
  const id = useId();
  const poll = catalog[0]?.poll;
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
    return items.map((item) => {
      const { film, seen, entry, boxEntry } = item;
      const date = entry?.date ?? boxEntry?.date;
      const action = boxEntry
        ? "查看整套记录"
        : seen
          ? "查看我的观影记录"
          : "查看影片详情";
      return (
        <button
          className="last-film"
          key={filmKey(film)}
          data-seen={seen}
          title={tr(action)}
          onClick={() => choose(item)}
        >
          <Thumbnail film={film} />
          <span className="last-copy">
            <strong>{label(film)}</strong>
            <small>
              {film.poll
                ? tr(rankLabel(film.poll))
                : (film.memberKey ? tr("套内 ") : "") + "#" + pad(item.spine)}
              {film.year &&
                " · " + (film.poll?.yearLabel ?? film.poll?.year ?? film.year)}
            </small>
          </span>
          <span className="last-status">
            {seen ? (
              <>
                <span>
                  <CheckCircle weight="fill" size={14} aria-hidden="true" />
                  {boxEntry ? tr("整套已看") : tr("已看")}
                </span>
                <time dateTime={date || undefined}>{tr(stamp(date))}</time>
              </>
            ) : (
              <>
                <span>
                  <i className="slip-paper" aria-hidden="true" />
                  {tr("未看")}
                </span>
                {item.upcoming && <small>{tr("CC 待发行")}</small>}
              </>
            )}
          </span>
          <ArrowRight size={15} aria-hidden="true" />
        </button>
      );
    });
  }
  return (
    <>
      <button
        className="last-trigger"
        ref={trigger}
        aria-expanded={expanded}
        popoverTarget={id}
        aria-label={tr("补完计划，{0} 组已看过半", groups.length)}
        title={
          poll
            ? tr("查看本榜已看过半的导演作品和 Top 里程碑")
            : tr("查看 CC 中已看过半的套装和导演作品")
        }
      >
        <i className="slip-paper" aria-hidden="true" />
        {tr("补完计划")}
        <CaretDown size={13} />
      </button>
      <div
        id={id}
        ref={menu}
        className="last-menu"
        popover="auto"
        role="group"
        aria-label={tr("补完计划")}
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
            {box
              ? label(box.film)
              : tr("补完计划 · ") + groups.length + tr(" 组")}
          </strong>
          <span>
            {box
              ? box.items.length + tr(" 部可选")
              : poll
                ? poll.label
                : tr("已看过半 · 按进度排列")}
          </span>
        </div>
        {!groups.length && (
          <p className="last-empty">
            {tr(
              "暂无待补完的片单。本榜的导演作品或 Top 片单看过半、还没看完时，就会出现在这里。",
            )}
          </p>
        )}
        {expanded &&
          (box
            ? films(box.items)
            : groups.map((group, i) => {
                const { kind, total, watched, remaining, items } = group;
                const key = kind + ":" + (group.spine ?? group.label);
                const first = remaining[0];
                const active = opened === key;
                const listId = id + "-films-" + i;
                const cover =
                  kind === "set"
                    ? catalog.find((edition) => edition.spine === group.spine)
                    : first.film;
                return (
                  <div className="last-group" key={key}>
                    <button
                      aria-expanded={active}
                      aria-controls={active ? listId : undefined}
                      onClick={(e) => {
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
                          <small>{tr(kinds[kind])}</small>
                          {group.label}
                          {kind === "milestone" && total > group.limit && (
                            <small className="last-ties">{tr("含并列")}</small>
                          )}
                        </strong>
                        <small>
                          {active
                            ? tr("还剩 ") +
                              remaining.length +
                              tr(" 部 · 收起片目")
                            : remaining.length === 1
                              ? tr("还差《") +
                                label(first.film) +
                                "》" +
                                (first.upcoming ? tr(" · CC 待发行") : "")
                              : tr("还剩 ") +
                                remaining.length +
                                tr(" 部 · 展开片目")}
                        </small>
                      </span>
                      <span
                        className="last-progress"
                        aria-label={tr(
                          "已看 {0} 部，共 {1} 部",
                          watched,
                          total,
                        )}
                      >
                        <span>
                          <b>{watched}</b> / {total}
                        </span>
                        <i
                          style={{ "--watched": (watched / total) * 100 + "%" }}
                        />
                      </span>
                      <CaretDown size={16} aria-hidden="true" />
                    </button>
                    {active && (
                      <div
                        id={listId}
                        className="last-program"
                        role="group"
                        aria-label={group.label + tr(" · 全部片目")}
                      >
                        {films(items)}
                      </div>
                    )}
                  </div>
                );
              }))}
      </div>
    </>
  );
}
