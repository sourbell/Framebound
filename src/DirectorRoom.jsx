import { useText } from "./Language.jsx";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowLeft,
  ArrowUpRight,
  CaretRight,
  CheckCircle,
  FilmSlate,
  MagnifyingGlass,
  X,
} from "@phosphor-icons/react";
import { filmKey, label, normalize, stamp } from "./collection.js";
import { filmLocations } from "./polls.js";
import { backdrop } from "./artwork.js";
import { Artwork } from "./Artwork.jsx";
import { Thumbnail } from "./Thumbnail.jsx";
import { CrossRanks } from "./Intersection.jsx";
import "./director-room.css";

export function DirectorLink({ people, open }) {
  const tr = useText();
  const name = people.map((d) => d.name).join(" / ");
  return (
    <button
      className="director-link"
      onClick={open}
      aria-haspopup="dialog"
      title={tr("导演放映室 · ") + name}
      aria-label={name + tr("，进入导演放映室")}
    >
      <span>{name}</span>
      <ArrowUpRight size={14} />
    </button>
  );
}

function alternateName(group) {
  return group.aliases.find(
    (s) => s !== group.name && !/\p{Script=Han}/u.test(s),
  );
}

function catalogue(groups, collection) {
  const history = new Map([...collection.history, ...collection.memberHistory]);
  const wishes = new Set(collection.wishes);
  return groups
    .map((group) => {
      const works = group.films.map((film) => {
        const key = filmKey(film);
        return {
          film,
          key,
          entries: history.get(key) ?? [],
          wished: wishes.has(key),
        };
      });
      const watched = works.filter((w) => w.entries.length);
      return {
        ...group,
        works,
        watched: watched.length,
        latest:
          watched
            .map((w) => w.entries[0].date)
            .sort()
            .at(-1) ?? "",
        wanted: works.filter((w) => w.wished).length,
      };
    })
    .sort(
      (a, b) =>
        b.latest.localeCompare(a.latest) ||
        b.watched - a.watched ||
        b.wanted - a.wanted ||
        b.works.length - a.works.length ||
        a.name.localeCompare(b.name, "zh-CN"),
    );
}

function RoomSearch({ rooms, credits, select, current }) {
  const tr = useText();
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(24);
  const term = normalize(query);
  const results = term
    ? rooms.filter(
        (room) =>
          room.aliases.some((s) => normalize(s).includes(term)) ||
          room.films.some((f) =>
            [f.zh, f.title].some((s) => normalize(s).includes(term)),
          ),
      )
    : rooms;
  return (
    <div className="room-search">
      <label>
        <MagnifyingGlass size={21} />
        <input
          type="search"
          autoFocus
          aria-label={tr("搜索导演或片名")}
          placeholder={tr("输入导演名或片名")}
          value={query}
          onInput={(e) => {
            setQuery(e.currentTarget.value);
            setLimit(24);
            e.currentTarget.closest(".room-search").scrollTop = 0;
          }}
          onKeyDown={(e) => {
            if (
              !e.nativeEvent.isComposing &&
              e.key === "Enter" &&
              results.length === 1
            )
              select(results[0]);
          }}
        />
      </label>
      {!term && credits.length > 1 && (
        <div className="room-credits">
          {tr("本片导演")}
          {credits.map((d) => (
            <button key={d.id} onClick={() => select(d)}>
              {d.name}
            </button>
          ))}
        </div>
      )}
      <div className="room-search-count" role="status">
        {term
          ? results.length
            ? tr("找到 ") + results.length + tr(" 位导演")
            : tr("没有匹配的导演，试试其他名字或片名。")
          : tr("全部导演 · ") +
            rooms.length +
            tr(" 位") +
            (rooms[0]?.watched ? tr("　最近看过的排在前面") : "")}
      </div>
      <div className="room-choices">
        {results.slice(0, limit).map((room) => (
          <button
            className="room-choice"
            key={room.id}
            onClick={() => select(room)}
            aria-current={room.id === current?.id || undefined}
          >
            <span>
              {room.name}
              <small lang="en">{alternateName(room)}</small>
            </span>
            <small>
              {room.watched ? tr("已看 ") + room.watched + " / " : ""}
              {room.works.length} {tr("部")}
            </small>
            <CaretRight size={15} />
          </button>
        ))}
      </div>
      {results.length > limit && (
        <button className="room-more" onClick={() => setLimit(limit + 36)}>
          {tr("查看更多导演")}
        </button>
      )}
    </div>
  );
}

const picture = (film) => film.poll?.still ?? backdrop(film);

export function DirectorRoom({ directors, film, collection, choose, close }) {
  const tr = useText();
  const ref = useRef(null);
  const switcher = useRef(null);
  const credits = directors.byFilm.get(filmKey(film)) ?? [];
  const rooms = useMemo(
    () => catalogue(directors.groups, collection),
    [directors, collection],
  );
  const [id, setId] = useState(credits.length === 1 ? credits[0].id : null);
  const [picking, setPicking] = useState(!id);
  const current = rooms.find((r) => r.id === id);
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  useLayoutEffect(() => {
    if (picking) ref.current.querySelector("input")?.focus();
    else switcher.current?.focus({ preventScroll: true });
  }, [picking]);
  function back() {
    if (picking && current) setPicking(false);
    else close();
  }
  return (
    <dialog
      className="director-room"
      aria-label={tr("导演放映室")}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        back();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="room-wrap">
        <div className="room-top">
          <FilmSlate size={23} />
          <strong>{tr("导演放映室")}</strong>
          {current && !picking && (
            <span className="room-running">{current.name}</span>
          )}
          {current && (
            <button
              ref={switcher}
              className="room-switch"
              onClick={() => setPicking(!picking)}
            >
              {picking ? (
                <>
                  <ArrowLeft size={17} /> {tr("返回作品")}
                </>
              ) : (
                <>
                  <MagnifyingGlass size={17} /> {tr("换位导演")}
                </>
              )}
            </button>
          )}
          <button
            className="room-close"
            onClick={close}
            aria-label={tr("关闭导演放映室")}
          >
            <X size={23} />
          </button>
        </div>
        {picking && (
          <RoomSearch
            rooms={rooms}
            credits={credits}
            current={current}
            select={(room) => {
              setId(room.id);
              setPicking(false);
            }}
          />
        )}
        {current && (
          <div
            className="room-content"
            hidden={picking}
            key={current.id}
            onScroll={(e) =>
              e.currentTarget.toggleAttribute(
                "data-scrolled",
                e.currentTarget.scrollTop > 150,
              )
            }
          >
            <Programme room={current} start={filmKey(film)} choose={choose} />
          </div>
        )}
      </div>
    </dialog>
  );
}

function Programme({ room, start, choose }) {
  const tr = useText();
  const programme = useRef(null);
  const timer = useRef();
  useEffect(() => () => clearTimeout(timer.current), []);
  function previewFilm(film) {
    clearTimeout(timer.current);
    // Scrubbing past a row should not start downloading a full-size still.
    if (film && programme.current.parentElement.scrollTop < 150)
      timer.current = setTimeout(() => setPreview(film), 160);
    else setPreview(null);
  }
  const [filter, setFilter] = useState("全部");
  const [reverse, setReverse] = useState(false);
  const [preview, setPreview] = useState(null);
  // A new query starts at the first result, while closing a detail keeps
  // the exact scroll position (including after editing a viewing).
  useLayoutEffect(() => {
    programme.current.parentElement.scrollTop = 0;
    clearTimeout(timer.current);
    setPreview(null);
  }, [filter, reverse]);
  const { works, watched, wanted } = room;
  const dates = works.map(({ film }) => film.year).filter(Boolean);
  const first = dates[0],
    last = dates.at(-1);
  const total = works.length;
  const times = works.reduce((n, w) => n + w.entries.length, 0);
  const alt = alternateName(room);
  const current = works.find((w) => w.key === start);
  const lead =
    (current && picture(current.film) && current) ||
    works.find((w) => w.entries[0]?.date === room.latest && picture(w.film)) ||
    works.find((w) => w.wished && picture(w.film)) ||
    works.find((w) => picture(w.film));
  const scene = (preview && picture(preview) && preview) || lead?.film;
  const src = scene && picture(scene);
  const counts = {
    全部: total,
    已看: watched,
    未看: total - watched,
    想看: wanted,
  };
  const visible = works.filter(
    ({ entries, wished }) =>
      filter === "全部" ||
      (filter === "想看" ? wished : !!entries.length === (filter === "已看")),
  );
  if (reverse) visible.reverse();
  return (
    <div className="room-programme" ref={programme}>
      <div className="room-screen">
        {src && (
          <div className="room-still" aria-hidden="true">
            <Artwork key={src} src={src} kind="backdrop" />
          </div>
        )}
        <div className="room-span">
          {first && (
            <span>
              {first}
              {last !== first && " — " + last}
            </span>
          )}
          <span
            className="room-scope"
            title={tr("CC、BFI 双榜与 TSPDT 合并去重，不是导演的完整作品年表")}
          >
            {tr("四榜合计收录")} {total} {tr("部")}
          </span>
        </div>
        <h2
          className="room-name"
          lang={/\p{Script=Han}/u.test(room.name) ? "zh" : "en"}
        >
          {room.name}
        </h2>
        {alt && (
          <div className="room-alias" lang="en">
            {alt}
          </div>
        )}
        <div className="room-stats">
          {tr("已看")} <b>{watched}</b> / {total} {tr("部")}
          {times > watched && (
            <span>
              {" "}
              {tr("· 共看")} {times} {tr("次")}
            </span>
          )}
        </div>
        <div className="room-strip" aria-hidden="true">
          {works.map((work) => (
            <i
              key={work.key}
              data-seen={!!work.entries.length}
              data-active={work.key === (scene && filmKey(scene)) || undefined}
            />
          ))}
        </div>
        {src && <span className="room-caption">《{label(scene)}》</span>}
      </div>
      <div className="room-bar">
        <div className="room-filter" role="group" aria-label={tr("观看状态")}>
          {Object.entries(counts).map(([name, count]) => (
            <button
              key={name}
              data-state={name}
              aria-pressed={filter === name}
              onClick={() => setFilter(name)}
            >
              {tr(name)} <span>{count}</span>
            </button>
          ))}
        </div>
        {total > 1 && (
          <button
            className="room-sort"
            onClick={() => setReverse(!reverse)}
            aria-label={
              reverse
                ? tr("上映年份降序，切换为升序")
                : tr("上映年份升序，切换为降序")
            }
          >
            <span>{tr("上映")}</span>
            {tr("年份")}
            {reverse ? <ArrowDown size={17} /> : <ArrowUp size={17} />}
          </button>
        )}
      </div>
      <div
        className="room-reel"
        onMouseLeave={() => previewFilm(null)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) previewFilm(null);
        }}
      >
        {visible.map(({ film, key, entries, wished }) => {
          const locations = filmLocations(film).filter((l) => l.target != null);
          const entry = entries[0];
          return (
            <button
              key={key}
              className="room-work"
              data-key={key}
              data-seen={!!entry}
              aria-haspopup="dialog"
              onMouseEnter={() => previewFilm(film)}
              onFocus={() => previewFilm(film)}
              onClick={() => choose(film)}
            >
              <span className="room-year">
                {film.poll?.yearLabel ?? film.year ?? "—"}
              </span>
              <Thumbnail film={film} />
              <span className="room-title">
                <strong>{label(film)}</strong>
                {film.zh && <span lang="en">{film.title}</span>}
                <CrossRanks film={film} locations={locations} showAll />
              </span>
              <span className="room-history">
                {entry ? (
                  <>
                    <span>
                      <CheckCircle size={15} weight="fill" /> {tr("已看")}
                      {entries.length > 1 && " " + entries.length + tr(" 次")}
                    </span>
                    {entry.date && (
                      <time dateTime={entry.date}>{tr(stamp(entry.date))}</time>
                    )}
                  </>
                ) : wished ? (
                  <span className="room-wanted">{tr("想看")}</span>
                ) : (
                  tr("未看")
                )}
              </span>
              <CaretRight size={16} />
            </button>
          );
        })}
        {!visible.length && (
          <div className="room-empty">
            {filter === "想看"
              ? tr("还没有标记想看的作品。")
              : filter === "未看"
                ? tr("收录的作品都看过了。")
                : tr("这里还没有你的观看记录。")}
            <button onClick={() => setFilter("全部")}>
              {tr("查看全部作品")}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
