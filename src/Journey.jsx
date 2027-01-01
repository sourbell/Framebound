import { useText } from "./Language.jsx";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  ArrowCounterClockwise,
  BookmarkSimple,
  CalendarBlank,
  CaretDown,
  CaretRight,
  PencilSimple,
} from "@phosphor-icons/react";
import { Artwork } from "./Artwork.jsx";
import { Thumbnail } from "./Thumbnail.jsx";
import { categories } from "./Film.jsx";
import {
  editionLabel,
  filmFor,
  filmKey,
  label,
  pad,
  rankNumber,
  stamp,
} from "./collection.js";
import { backdrop } from "./artwork.js";
import { edition } from "./editions.js";
import { buildJourney } from "./journey.js";

const filters = [
  ["all", "全部"],
  ["rewatch", "重看"],
  ["notes", "有札记"],
  ["slips", "重看夹笺"],
];
const yearName = (year) => (year === "unknown" ? "日期未知" : year);

function Still({
  row: { entry, ordinal, slip },
  film,
  edit,
  choose,
  showingSlips,
  startSlip,
}) {
  const tr = useText();
  const { color, ink } = edition(film);
  const image = film.poll?.still ?? backdrop(film);
  const Icon = categories[entry.type] || categories.一句话;
  return (
    <aside
      className="still"
      aria-label={showingSlips ? tr("重看夹笺") : tr("这次观看")}
    >
      <div
        className="still-frame"
        key={filmKey(film)}
        aria-hidden="true"
        style={{ "--paper-tone": color, "--print": ink }}
      >
        <span>
          {film.poll
            ? rankNumber(film.poll)
            : pad(film.spine ?? film.parentSpine)}
        </span>
        {image && <Artwork kind="backdrop" src={image} />}
      </div>
      <div className="still-caption" key={entry.key}>
        <div className="eyebrow">{tr(editionLabel(film))}</div>
        <h2 lang="en" title={film.title}>
          {film.title}
        </h2>
        <div className="still-credits">
          {film.zh && <strong>{film.zh}</strong>}
          <span>
            {[film.director, film.poll?.year ?? film.year]
              .filter(Boolean)
              .join("　/　")}
          </span>
        </div>
        <div className="still-diary">
          <span>
            {showingSlips && tr("最近观看")}
            <time dateTime={entry.date || undefined}>
              {tr(stamp(entry.date))}
            </time>
            {ordinal &&
              (ordinal > 1 ? tr("第 {0} 次观看", ordinal) : tr("初看"))}
            {!showingSlips && (entry.source || entry.fromReview) && (
              <span>
                {tr("来自")}
                {entry.fromReview ? tr("豆瓣短评") : tr(entry.source)}
              </span>
            )}
          </span>
          {slip && (
            <p className="still-slip">
              <BookmarkSimple size={22} weight="fill" />
              <span>{slip}</span>
            </p>
          )}
          {!showingSlips && entry.note && (
            <p>
              <Icon size={24} />
              <span>{entry.note}</span>
            </p>
          )}
        </div>
        <div className="still-actions">
          {showingSlips ? (
            <button onClick={() => (slip ? choose(film) : startSlip(film))}>
              {slip ? tr("查看与编辑夹笺") : tr("给这部电影写夹笺")}{" "}
              <ArrowRight />
            </button>
          ) : (
            <>
              <button onClick={() => edit(entry)}>
                <PencilSimple />
                {entry.note ? tr("编辑札记") : tr("写一则札记")}
              </button>
              <button onClick={() => choose(film, entry)}>
                {tr("查看影片记录")} <ArrowRight />
              </button>
            </>
          )}
        </div>
      </div>
    </aside>
  );
}

export function Journey({
  records,
  index,
  demo,
  choose,
  edit,
  sync,
  browse,
  rewatchSlips,
  startSlip,
}) {
  const tr = useText();
  const [filter, setFilter] = useState("all");
  const showingSlips = filter === "slips";
  const [year, setYear] = useState("");
  const [preview, setPreview] = useState(null);
  const cardTimer = useRef(null);
  const bar = useRef(null);
  const list = useRef(null);
  const view = useMemo(
    () => buildJourney(records, filter, year, rewatchSlips),
    [records, filter, year, rewatchSlips],
  );
  // Editing a viewing can remove the selected year from the current filter.
  const { groups, years, total, films, slipCount } = view;
  useEffect(() => {
    if (year && !years.includes(year)) setYear("");
  }, [year, years]);
  const rows = useMemo(() => groups.flatMap((g) => g.rows), [groups]);
  const active = rows.find((row) => row.entry.key === preview) || rows[0];
  const still =
    active || (records.length && buildJourney(records).groups[0].rows[0]);

  function show(key) {
    clearTimeout(cardTimer.current);
    setPreview(key);
  }
  function change(nextFilter, nextYear) {
    show(null);
    setFilter(nextFilter);
    setYear(nextYear);
    window.scrollTo(0, 0);
  }
  useEffect(() => {
    // Keep the still with the visible page, even when scrolling on a trackpad
    // with the pointer outside the list. Don't download passing frames.
    let timer;
    function scroll() {
      clearTimeout(cardTimer.current);
      clearTimeout(timer);
      timer = setTimeout(() => {
        const current = list.current?.querySelector('[aria-current="true"]');
        if (
          !current ||
          !matchMedia("(min-width: 821px) and (min-height: 511px)").matches ||
          document.querySelector("dialog[open]")
        )
          return;
        const hovered = list.current.querySelector("[data-record]:hover");
        if (hovered && !current.matches(":focus-visible"))
          return setPreview(hovered.dataset.record);
        const top =
          bar.current.getBoundingClientRect().bottom +
          list.current.querySelector("h2").offsetHeight;
        const rect = current.getBoundingClientRect();
        if (rect.bottom > top && rect.top < innerHeight) return;
        const first = [...list.current.querySelectorAll("[data-record]")].find(
          (node) => node.getBoundingClientRect().bottom > top + 20,
        );
        if (first) setPreview(first.dataset.record);
      }, 130);
    }
    window.addEventListener("scroll", scroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", scroll);
      clearTimeout(timer);
      clearTimeout(cardTimer.current);
    };
  }, []);

  if (!records.length)
    return (
      <section className="journey-empty">
        <div className="eyebrow">VIEWING DIARY</div>
        <h1>{tr("观影历程")}</h1>
        <p>
          {tr(
            "从第一部看过的电影开始。同步豆瓣的「看过」，或在片目中手动记录。",
          )}
        </p>
        <button className="outline" onClick={sync}>
          {tr("同步豆瓣")}
        </button>
        <button onClick={browse}>
          {tr("浏览全部片目")} <ArrowRight />
        </button>
      </section>
    );
  return (
    <section className="journey" aria-label={tr("观影历程")}>
      <Still
        row={still}
        showingSlips={showingSlips}
        startSlip={startSlip}
        film={filmFor(index, still.entry)}
        edit={edit}
        choose={choose}
      />
      <div className="chronicle">
        <div className="journey-head">
          <h1>{tr("观影历程")}</h1>
          <span role="status">
            {demo && tr("示例 · ")}
            {showingSlips
              ? total + tr(" 张夹笺 · 按最近观看")
              : tr("{0} 部电影 / {1} 次观看", films, total)}
          </span>
        </div>
        <div className="journey-bar" ref={bar}>
          {filters.map(([id, name]) => (
            <button
              key={id}
              className={id === "slips" ? "tab journey-slip-tab" : "tab"}
              aria-pressed={filter === id}
              onClick={() => change(id, id === filter ? year : "")}
            >
              {id === "slips" && (
                <BookmarkSimple
                  size={16}
                  weight={showingSlips ? "fill" : "regular"}
                />
              )}
              {tr(name)}
              {id === "slips" && slipCount > 0 && <small>{slipCount}</small>}
            </button>
          ))}
          <label className={year ? "month accent" : "month"}>
            <CalendarBlank size={19} />
            {year ? yearName(year) : tr("全部年份")}
            <CaretDown size={16} />
            <select
              aria-label={showingSlips ? tr("最近观看年份") : tr("观看年份")}
              value={year}
              onChange={(e) => change(filter, e.target.value)}
            >
              <option value="">{tr("全部年份")}</option>
              {years.map((y) => (
                <option value={y} key={y}>
                  {tr(yearName(y))}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="years" ref={list}>
          {groups.map((group) => (
            <section className="journey-year" key={group.year}>
              <h2>
                <span className={group.year === "unknown" ? "undated" : ""}>
                  {tr(yearName(group.year))}
                </span>
                <small>
                  {group.rows.length}{" "}
                  {showingSlips ? tr("张夹笺") : tr("次观看")}
                </small>
              </h2>
              <ol>
                {group.rows.map((row) => {
                  const { entry, ordinal, slip } = row;
                  const film = filmFor(index, entry);
                  const Icon = categories[entry.type] || categories.一句话;
                  return (
                    <li key={entry.key}>
                      <button
                        className="watch-entry"
                        data-record={entry.key}
                        aria-label={[
                          (slip ? tr("最近观看 ") : "") + tr(stamp(entry.date)),
                          label(film),
                          ordinal > 1 && tr("第 {0} 次观看", ordinal),
                          slip || entry.note,
                          slip ? tr("查看与编辑夹笺") : tr("查看影片记录"),
                        ]
                          .filter(Boolean)
                          .join(tr("，"))}
                        aria-current={active?.entry === entry || undefined}
                        onPointerEnter={(e) => {
                          if (e.pointerType !== "mouse") return;
                          clearTimeout(cardTimer.current);
                          cardTimer.current = setTimeout(
                            () => show(entry.key),
                            120,
                          );
                        }}
                        onPointerLeave={() => clearTimeout(cardTimer.current)}
                        onFocus={() => show(entry.key)}
                        onClick={() =>
                          slip ? choose(film) : choose(film, entry)
                        }
                      >
                        <time dateTime={entry.date || undefined}>
                          {entry.date ? stamp(entry.date).slice(5) : "—"}
                        </time>
                        <Thumbnail film={film} />
                        <span className="watch-name">
                          <strong>{label(film)}</strong>
                          {slip ? (
                            <span className="excerpt journey-slip-excerpt">
                              <BookmarkSimple size={15} weight="fill" />
                              {slip}
                            </span>
                          ) : entry.note ? (
                            <span className="excerpt">
                              <Icon size={17} />
                              {entry.note}
                            </span>
                          ) : (
                            film.zh && <span lang="en">{film.title}</span>
                          )}
                        </span>
                        {ordinal > 1 ? (
                          <span className="rewatched">
                            <ArrowCounterClockwise size={16} />
                            {tr("第 {0} 次", ordinal)}
                          </span>
                        ) : (
                          <span className="watch-spine">
                            {film.poll
                              ? (film.poll.tied ? "=" : "") +
                                film.poll.rank +
                                tr(" 名")
                              : entry.memberKey
                                ? tr("套内")
                                : "#" + pad(entry.spine)}
                          </span>
                        )}
                        <CaretRight size={19} />
                      </button>
                    </li>
                  );
                })}
              </ol>
            </section>
          ))}
        </div>
        {!total && (
          <div className="empty">
            {showingSlips ? (
              <>
                {tr("这个片单里还没有重看夹笺。")}
                <p>{tr("打开一部看过的电影，给下次重看的自己留句话。")}</p>
                <button onClick={() => startSlip(filmFor(index, still.entry))}>
                  {tr("给《")}
                  {label(filmFor(index, still.entry))}
                  {tr("》写夹笺")} <BookmarkSimple />
                </button>
              </>
            ) : filter === "notes" ? (
              <>
                {tr("还没有写下札记。")}
                <button onClick={() => edit(still.entry)}>
                  {tr("给最近看过的《")}
                  {label(filmFor(index, still.entry))}
                  {tr("》写札记")} <PencilSimple />
                </button>
              </>
            ) : (
              <>
                {tr("还没有重看记录。")}
                <p>
                  {tr("可以在影片记录里点「记重看」，保留每次观看的感受。")}
                </p>
              </>
            )}
            <button onClick={() => change("all", "")}>
              {tr("查看全部观看")} <ArrowRight />
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
