import { useText } from "./Language.jsx";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDots,
  CaretDown,
  CaretRight,
  X,
} from "@phosphor-icons/react";
import { Artwork } from "./Artwork.jsx";
import { Thumbnail } from "./Thumbnail.jsx";
import { backdrop } from "./artwork.js";
import { day, filmFor, label, stamp } from "./collection.js";
import { buildAnniversaries } from "./journey.js";
import "./anniversary.css";

export function useAnniversaries(records) {
  const [date, setDate] = useState(() => day());
  useEffect(() => {
    let timer;
    const refresh = () => {
      clearTimeout(timer);
      const now = new Date();
      setDate(day(now));
      const midnight = new Date(now);
      midnight.setHours(24, 0, 0, 0);
      timer = setTimeout(refresh, midnight - now + 100);
    };
    refresh();
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  return useMemo(() => buildAnniversaries(records, date), [records, date]);
}

const monthDay = (md) =>
  Number(md.slice(0, 2)) + " 月 " + Number(md.slice(3)) + " 日";

export function AnniversaryTrigger({ calendar, open }) {
  const tr = useText();
  const count = calendar.days.get(calendar.today)?.length;
  return (
    <button
      className="anniversary-trigger"
      aria-label={tr("那年的今天")}
      aria-haspopup="dialog"
      onClick={open}
      title={
        count
          ? tr("那年的今天 · 往年同日有 ") + count + tr(" 次观看")
          : tr("那年的今天 · 翻看往年观影日")
      }
    >
      <CalendarDots size={23} />
      <span>{tr("那年的今天")}</span>
      {count && <i aria-hidden="true" />}
    </button>
  );
}

function Viewing({ row: { entry, ordinal }, film, choose }) {
  const tr = useText();
  const viewing = ordinal > 1 ? tr("第 {0} 次观看", ordinal) : tr("初看");
  return (
    <li>
      <button
        className="anniversary-viewing"
        data-anniversary-entry={entry.key}
        onClick={() => choose(film, entry)}
        aria-label={[
          tr(stamp(entry.date)),
          label(film),
          viewing,
          entry.note,
          tr("查看这次观影记录"),
        ]
          .filter(Boolean)
          .join(tr("，"))}
      >
        <time dateTime={entry.date}>{entry.date.slice(0, 4)}</time>
        <Thumbnail film={film} />
        <span className="anniversary-work">
          <strong>{label(film)}</strong>
          <small>
            {film.program && tr("整套 · ")}
            {viewing}
            {entry.fromReview
              ? tr(" · 豆瓣短评")
              : entry.source && " · " + tr(entry.source)}
          </small>
          {entry.note?.trim() && <span>「{entry.note.trim()}」</span>}
        </span>
        <span className="anniversary-enter">{tr("查看记录")}</span>
        <CaretRight size={18} />
      </button>
    </li>
  );
}

export function Anniversary({ calendar, index, demo, choose, close, sync }) {
  const tr = useText();
  const { today, days, dates, nearest } = calendar;
  const [picked, setPicked] = useState(null);
  const current = days.has(picked) ? picked : today;
  const rows = days.get(current) ?? [];
  const datesWithToday = days.has(today) ? dates : [...dates, today].sort();
  const pos = datesWithToday.indexOf(current);
  const step = (offset) => {
    const length = datesWithToday.length;
    const next = datesWithToday[(pos + offset + length) % length];
    turnTo(next);
  };
  const ref = useRef(null);
  const body = useRef(null);
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  function turnTo(date) {
    // The previous date's viewing buttons unmount. Keep key events in this
    // dialog even when focus was on one of those buttons or on "today".
    if (body.current.contains(document.activeElement) || date === today)
      ref.current.focus({ preventScroll: true });
    setPicked(date === today ? null : date);
  }
  useLayoutEffect(() => {
    body.current.scrollTop = 0;
  }, [current]);
  const preview = rows[0] ?? days.get(nearest)?.[0];
  const film = preview && filmFor(index, preview.entry);
  const image = film && (film.poll?.still ?? backdrop(film));
  const canStep = datesWithToday.length > 1;
  return (
    <dialog
      ref={ref}
      className="anniversary"
      aria-label={tr("那年的今天")}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
      onKeyDown={(e) => {
        if (
          !canStep ||
          e.target.tagName === "SELECT" ||
          e.metaKey ||
          e.ctrlKey ||
          e.altKey
        )
          return;
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.preventDefault();
          step(e.key === "ArrowLeft" ? -1 : 1);
        }
      }}
    >
      <div className="anniversary-top">
        <CalendarDots size={23} />
        <h2>{tr("那年的今天")}</h2>
        <span title={tr("Criterion、BFI 影评人榜、BFI 导演榜与 TSPDT")}>
          {demo && tr("示例 · ")}
          {tr("全部片单")}
        </span>
        <button aria-label={tr("关闭那年的今天")} onClick={close}>
          <X size={23} />
        </button>
      </div>
      <div className="anniversary-body" ref={body}>
        <div className="anniversary-frame">
          {image && <Artwork src={image} kind="backdrop" key={image} />}
          <div
            className="anniversary-date"
            aria-live="polite"
            aria-atomic="true"
          >
            <span>{current === today ? tr("今天") : tr("往年观影日")}</span>
            <strong aria-label={tr(monthDay(current))}>
              {current.slice(0, 2)}
              <i>/</i>
              {current.slice(3)}
            </strong>
            <p>
              {rows.length
                ? tr("往年同日 · ") + rows.length + tr(" 次观看")
                : tr("往年的这一天还没有观影记录")}
            </p>
          </div>
          {film && (
            <span className="anniversary-credit">
              {label(film)} · {tr(stamp(preview.entry.date))}
            </span>
          )}
        </div>
        {rows.length ? (
          <ol>
            {rows.map((row) => (
              <Viewing
                key={row.entry.key}
                row={row}
                film={filmFor(index, row.entry)}
                choose={choose}
              />
            ))}
          </ol>
        ) : nearest ? (
          <button
            className="anniversary-nearest"
            aria-label={tr("查看最近的观影日")}
            onClick={() => turnTo(nearest)}
          >
            <Thumbnail film={film} />
            <span>
              <small>
                {tr("最近的往年观影日 ·")} {tr(monthDay(nearest))}
              </small>
              <strong>{label(film)}</strong>
            </span>
            <span className="anniversary-enter">{tr("去看看")}</span>
            <ArrowRight size={20} />
          </button>
        ) : (
          <div className="anniversary-empty">
            <p>
              {tr("同步豆瓣「看过」或补记往年的观看日期，就能在这里重温。")}
            </p>
            <button className="outline" onClick={sync}>
              {tr("我的数据")} <ArrowRight size={16} />
            </button>
          </div>
        )}
      </div>
      {canStep && (
        <div className="anniversary-nav">
          <button
            aria-label={tr("上一个观影日")}
            title={tr("上一个观影日（←）")}
            onClick={() => step(-1)}
          >
            <ArrowLeft />
          </button>
          <label>
            {tr("选择日期")} <CaretDown size={16} />
            <select
              aria-label={tr("选择观影月日")}
              value={current}
              onChange={(e) =>
                setPicked(e.target.value === today ? null : e.target.value)
              }
            >
              {datesWithToday.map((md) => (
                <option key={md} value={md}>
                  {tr(monthDay(md))}
                  {md === today && tr(" · 今天")}
                </option>
              ))}
            </select>
          </label>
          <button
            aria-label={tr("下一个观影日")}
            title={tr("下一个观影日（→）")}
            onClick={() => step(1)}
          >
            <ArrowRight />
          </button>
          <button
            aria-label={tr("回到今天")}
            disabled={current === today}
            onClick={() => turnTo(today)}
          >
            {tr("回到今天")}
          </button>
        </div>
      )}
    </dialog>
  );
}
