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
  const count = calendar.days.get(calendar.today)?.length;
  return (
    <button
      className="anniversary-trigger"
      aria-label="那年的今天"
      aria-haspopup="dialog"
      onClick={open}
      title={
        count
          ? "那年的今天 · 往年同日有 " + count + " 次观看"
          : "那年的今天 · 翻看往年观影日"
      }
    >
      <CalendarDots size={23} />
      <span>那年的今天</span>
      {count && <i aria-hidden="true" />}
    </button>
  );
}

function Viewing({ row: { entry, ordinal }, film, choose }) {
  const viewing = ordinal > 1 ? "第 " + ordinal + " 次观看" : "初看";
  return (
    <li>
      <button
        className="anniversary-viewing"
        data-anniversary-entry={entry.key}
        onClick={() => choose(film, entry)}
        aria-label={[
          stamp(entry.date),
          label(film),
          viewing,
          entry.note,
          "查看这次观影记录",
        ]
          .filter(Boolean)
          .join("，")}
      >
        <time dateTime={entry.date}>{entry.date.slice(0, 4)}</time>
        <Thumbnail film={film} />
        <span className="anniversary-work">
          <strong>{label(film)}</strong>
          <small>
            {film.program && "整套 · "}
            {viewing}
            {entry.fromReview
              ? " · 豆瓣短评"
              : entry.source && " · " + entry.source}
          </small>
          {entry.note?.trim() && <span>「{entry.note.trim()}」</span>}
        </span>
        <span className="anniversary-enter">查看记录</span>
        <CaretRight size={18} />
      </button>
    </li>
  );
}

export function Anniversary({ calendar, index, demo, choose, close, sync }) {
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
      aria-label="那年的今天"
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
        <h2>那年的今天</h2>
        <span title="Criterion、BFI 影评人榜、BFI 导演榜与 TSPDT">
          {demo && "示例 · "}全部片单
        </span>
        <button aria-label="关闭那年的今天" onClick={close}>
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
            <span>{current === today ? "今天" : "往年观影日"}</span>
            <strong aria-label={monthDay(current)}>
              {current.slice(0, 2)}
              <i>/</i>
              {current.slice(3)}
            </strong>
            <p>
              {rows.length
                ? "往年同日 · " + rows.length + " 次观看"
                : "往年的这一天还没有观影记录"}
            </p>
          </div>
          {film && (
            <span className="anniversary-credit">
              {label(film)} · {stamp(preview.entry.date)}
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
            aria-label="查看最近的观影日"
            onClick={() => turnTo(nearest)}
          >
            <Thumbnail film={film} />
            <span>
              <small>最近的往年观影日 · {monthDay(nearest)}</small>
              <strong>{label(film)}</strong>
            </span>
            <span className="anniversary-enter">去看看</span>
            <ArrowRight size={20} />
          </button>
        ) : (
          <div className="anniversary-empty">
            <p>同步豆瓣「看过」或补记往年的观看日期，就能在这里重温。</p>
            <button className="outline" onClick={sync}>
              我的数据 <ArrowRight size={16} />
            </button>
          </div>
        )}
      </div>
      {canStep && (
        <div className="anniversary-nav">
          <button
            aria-label="上一个观影日"
            title="上一个观影日（←）"
            onClick={() => step(-1)}
          >
            <ArrowLeft />
          </button>
          <label>
            选择日期 <CaretDown size={16} />
            <select
              aria-label="选择观影月日"
              value={current}
              onChange={(e) =>
                setPicked(e.target.value === today ? null : e.target.value)
              }
            >
              {datesWithToday.map((md) => (
                <option key={md} value={md}>
                  {monthDay(md)}
                  {md === today && " · 今天"}
                </option>
              ))}
            </select>
          </label>
          <button
            aria-label="下一个观影日"
            title="下一个观影日（→）"
            onClick={() => step(1)}
          >
            <ArrowRight />
          </button>
          <button
            aria-label="回到今天"
            disabled={current === today}
            onClick={() => turnTo(today)}
          >
            回到今天
          </button>
        </div>
      )}
    </dialog>
  );
}
