import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  ArrowsClockwise,
  CaretDown,
  CaretLeft,
  CaretRight,
  Check,
  MagnifyingGlass,
  MoonStars,
  X,
} from "@phosphor-icons/react";
import { CollectionPicker } from "./CollectionPicker.jsx";
import { Panel } from "./Diary.jsx";
import { stamp } from "./collection.js";
import { external } from "./Film.jsx";
import { SeriesCover, SeriesDetail } from "./SeriesDetail.jsx";
import { SeasonDiary } from "./SeasonDiary.jsx";
import { SeasonMatch } from "./SeasonMatch.jsx";
import { EpisodeProgress } from "./EpisodeProgress.jsx";
import { Player } from "./Player.jsx";
import { settings } from "./runtime.js";
import { seriesEdition, seriesPlayerTarget } from "./players.js";
import {
  entriesFor,
  episodeInfo,
  filterHistory,
  filterSeries,
  lists,
  nextSeason,
  regionName,
  regions,
  regionsFor,
  rowKey,
  scopeName,
  scopeOf,
  seasonName,
  seasonRecord,
  seriesLibrary,
  shows,
  sourceForSeason,
  sourceTitle,
  tonight,
} from "./series.js";

const tabs = { shelf: "剧集书架", plan: "补完计划", journal: "追剧历程" };
const filters = {
  "": "全部进度",
  unseen: "未看",
  watching: "在追",
  seen: "看过",
  done: "已看齐",
  wish: "想看",
  review: "有匹配建议",
  unresolved: "缺少关联",
  multi: "多榜收录",
};
const initial = {
  region: "",
  list: "",
  status: "",
  query: "",
  sort: "",
  winnersOnly: false,
};
const defaultShelf = { ...initial, list: "bbc" };
const listPreference = "afterimage.v1.seriesList";
const labels = {
  all: "全部收录",
  ...Object.fromEntries(
    Object.entries(lists).map(([id, item]) => [id, item.tab]),
  ),
};
function preferredShelf() {
  try {
    const list = JSON.parse(settings.getItem(listPreference));
    if (typeof list === "string" && Object.hasOwn(labels, list))
      return { ...initial, list };
  } catch {
    // Browsing still works when local preferences are unavailable.
  }
  return defaultShelf;
}
const orderOptions = {
  "": "原榜顺序",
  recent: "最近观看",
  newest: "新剧在前",
  oldest: "早剧在前",
};
const mixedOrder = { ...orderOptions, "": "混合浏览", sources: "多榜优先" };
const searchOrder = { "": "新剧在前", recent: "最近观看", oldest: "早剧在前" };
const planOrder = {
  recent: "最近观看",
  fewest: "剩余最少",
  newest: "新剧在前",
};
const pageSize = 24;
const top = () =>
  window.scrollTo({
    top: 0,
    behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "instant"
      : "smooth",
  });

function Menu({ label, value, options, change }) {
  return (
    <label className="tv-select">
      <span>{options[value]}</span>
      <CaretDown size={14} weight="bold" />
      <select
        value={value}
        aria-label={label}
        onChange={(e) => change(e.target.value)}
      >
        {Object.entries(options).map(([id, name]) => (
          <option value={id} key={id}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}

function ListNav({ list, chooseList, searching }) {
  const strip = useRef();
  useLayoutEffect(() => {
    const node = strip.current;
    const current = node.querySelector('[aria-pressed="true"]');
    if (!current) return;
    const center = () => {
      node.scrollLeft =
        current.offsetLeft - (node.clientWidth - current.clientWidth) / 2;
    };
    center();
    const observer = new ResizeObserver(center);
    observer.observe(node);
    return () => observer.disconnect();
  }, [list]);
  return (
    <div className="tv-source-nav">
      <div
        ref={strip}
        className="tv-tabs tv-lists"
        role="group"
        aria-label="剧集榜单"
      >
        {Object.entries(labels).map(([id, name]) => (
          <button
            key={id}
            aria-pressed={list === id}
            title={
              id === "all"
                ? "从各榜轮流选剧，同一部剧只展示一次"
                : lists[id].name + " · " + lists[id].detail
            }
            onClick={() => chooseList(id)}
          >
            {name}
          </button>
        ))}
      </div>
      <Menu
        label="选择剧单"
        value={list}
        options={
          list ? labels : { "": searching ? "跨榜搜索" : "跨榜收录", ...labels }
        }
        change={chooseList}
      />
    </div>
  );
}

function Card({
  row,
  library,
  selected,
  choose,
  plan,
  mixed,
  status,
  query,
  activeSeason,
}) {
  const { show, source } = row;
  const state = scopeOf(row, library.progress.get(show.id));
  const caption = source?.year
    ? "第 " +
      source.rank +
      " 届" +
      (source.list === "kr" ? (source.nominee ? " · 提名" : " · 获奖") : "")
    : source
      ? "#" + source.rank
      : regionName(show);
  const scope = scopeName(show, source);
  const focus =
    plan &&
    state.seasons.find((s) => s.n === nextSeason(row, state, status, query));
  const next = focus?.n;
  const production =
    show.editions &&
    (activeSeason || (query && nextSeason(row, state, status, query)));
  const coverSeason = next || production || source?.season;
  const edition = seriesEdition(show, coverSeason);
  const resume = next && episodeInfo(show, focus).next;
  return (
    <button
      className={
        "tv-card" +
        (state.seen || state.legacy || state.inProgress ? " watched" : "")
      }
      aria-pressed={selected}
      onClick={choose}
    >
      <span className="tv-print">
        <SeriesCover
          show={show}
          season={coverSeason}
          syncedPoster={
            coverSeason
              ? state.seasons.find((s) => s.n === coverSeason)?.poster
              : state.seasons[0]?.poster
          }
        />
        <b title={sourceTitle(show, source)}>
          {caption}
          {mixed && show.listCount > 1 && " · " + show.listCount + " 榜"}
        </b>
        {state.suggested && status === "review" ? (
          <span className="tv-pin">
            {state.seasons.filter((s) => s.suggested).length} 季待核对
          </span>
        ) : state.inProgress ? (
          <span className="tv-pin">在追 · E{state.inProgress.episode}</span>
        ) : state.seen ? (
          <span className="tv-pin">
            <Check size={14} weight="bold" />
            {state.seasons.length > 1
              ? state.seen + "/" + state.seasons.length
              : source?.episode
                ? show.whole
                  ? "整剧记录"
                  : "看过本季"
                : "看过"}
          </span>
        ) : state.legacy ? (
          <span className="tv-pin">分季补记</span>
        ) : state.wish ? (
          <span className="tv-pin wish">想看</span>
        ) : (
          state.unresolved > 0 && <span className="tv-pin wish">待核对</span>
        )}
      </span>
      <strong title={show.cn}>{edition.cn}</strong>
      {next && focus.episode ? (
        <small className="tv-plan-line">
          <em>
            {seasonName(show, next)} ·{" "}
            {resume
              ? "第 " + resume + " 集接着看"
              : "已至第 " + focus.episode + " 集"}
          </em>
        </small>
      ) : next ? (
        <small className="tv-plan-line">
          <em>
            {state.gap && state.firstMissing?.n === next ? "漏看 " : "接续 "}
            {seasonName(show, next)}
          </em>
          {state.unresolved
            ? " · 待核对 " + state.unresolved
            : " · 还差 " + state.remaining + " 季"}
        </small>
      ) : source?.year ? (
        <small>
          {source.year} 年获{source.nominee ? "提名" : "奖"}
          <i>·</i>
          {scope || (show.whole ? "整剧" : show.ids.length + " 季")}
        </small>
      ) : (
        <small>
          {scope || (source ? regionName(show) : edition.year)}
          <i>·</i>
          {scope && !source.episode
            ? show.volumes?.[source.season]?.[0] || show.year
            : show.whole
              ? "整剧"
              : show.editions && coverSeason
                ? seasonName(show, coverSeason)
                : show.ids.length + " 季"}
        </small>
      )}
    </button>
  );
}

function PickEpisode({
  row,
  library,
  reroll,
  locate,
  close,
  familiarOnly,
  setFamiliarOnly,
}) {
  const { show, source } = row;
  const familiar =
    !show.whole && scopeOf(row, library.progress.get(show.id)).done;
  const seenCount = entriesFor("rs").filter(
    (r) => !r.show.whole && scopeOf(r, library.progress.get(r.show.id)).done,
  ).length;
  return (
    <Panel title="今晚看一集" close={close}>
      <div className="tv-pick">
        <div className="eyebrow">
          <MoonStars size={20} /> 今晚看一集
        </div>
        <div className="tv-pair" aria-live="polite">
          <SeriesCover
            show={show}
            season={show.whole ? 1 : source.season}
            syncedPoster={
              scopeOf(row, library.progress.get(show.id)).seasons[0]?.poster
            }
          />
          <div>
            <small>《滚石》百佳单集　#{source.rank}</small>
            <h2>{show.cn}</h2>
            <strong>{scopeName(show, source)}</strong>
          </div>
        </div>
        <p>
          {familiar
            ? "你看过这一季。今晚，重温其中一集。"
            : "这一季还没有独立的观看记录。建议按顺序看，以免剧透。"}
        </p>
        {!!seenCount && (
          <label className="tv-safe">
            <input
              type="checkbox"
              checked={familiarOnly}
              onChange={(e) => setFamiliarOnly(e.target.checked)}
            />
            只抽看过的季 · 可选 {seenCount} 集
          </label>
        )}
        {familiarOnly && seenCount === 1 && (
          <small>取消勾选后，可从全部百佳单集中抽取。</small>
        )}
        <div className="tv-pick-tools">
          <Player
            key={row.key}
            film={seriesPlayerTarget(
              show,
              source.season,
              familiar ? source.episode : null,
            )}
          />
          <button onClick={reroll} disabled={familiarOnly && seenCount < 2}>
            <ArrowsClockwise />
            换一集
          </button>
        </div>
        <div className="footer">
          <button className="primary" onClick={() => locate(show, source)}>
            在书架查看 <ArrowRight />
          </button>
        </div>
      </div>
    </Panel>
  );
}

function Journal({ history, go, openData, edit, view, updateView, cloud }) {
  const { limit, filter } = view;
  const rows = useMemo(
    () => filterHistory(history, { ...filter, year: filter.year?.slice(1) }),
    [history, filter],
  );
  const years = Array.from(
    new Set(history.map((row) => row.date?.slice(0, 4) || "unknown")),
  );
  function update(patch) {
    updateView({ limit: 36, filter: { ...filter, ...patch } });
  }
  return (
    <section className="tv-journal">
      <div className="tv-kicker">SERIES　 /　 WATCH HISTORY</div>
      <h1>追剧历程</h1>
      {history.length ? (
        <>
          <p role="status">
            {new Set(rows.map((r) => r.show.id)).size} 部剧 · {rows.length}{" "}
            条记录 · 按观看日期从近到远
          </p>
          <div className="tv-history-bar">
            <label className="tv-find">
              <MagnifyingGlass size={18} />
              <input
                type="search"
                placeholder="搜索剧名、季或札记"
                aria-label="搜索我的追剧记录"
                value={filter.query || ""}
                onChange={(e) => update({ query: e.target.value })}
              />
            </label>
            <Menu
              label="观看年份"
              value={filter.year || ""}
              options={{
                "": "全部年份",
                ...Object.fromEntries(
                  years.map((y) => [
                    "y" + y,
                    y === "unknown" ? "日期未知" : y + " 年",
                  ]),
                ),
              }}
              change={(year) => update({ year })}
            />
            <Menu
              label="观看地区"
              value={filter.region || ""}
              options={{ "": "全部地区", ...regions }}
              change={(region) => update({ region })}
            />
            <Menu
              label="记录类型"
              value={filter.type || ""}
              options={{
                "": "全部记录",
                first: "初看",
                repeat: "重看",
                notes: "有札记",
              }}
              change={(type) => update({ type })}
            />
          </div>
          {!rows.length && (
            <div className="tv-blank">
              <p>没有符合条件的记录。</p>
              <button
                className="primary"
                onClick={() => updateView({ filter: {}, limit: 36 })}
              >
                清除筛选
              </button>
            </div>
          )}
        </>
      ) : (
        <p>
          还没有匹配到剧集。
          <button className="underline" onClick={openData}>
            同步豆瓣 <ArrowRight />
          </button>
        </p>
      )}
      {rows.slice(0, limit).map((row) => {
        const { show, date, n, note, repeat } = row;
        return (
          <div
            key={[show.id, n, row.key].join(":")}
            className="tv-history-line"
          >
            <button className="tv-entry" onClick={() => go(show, n)}>
              <time>{stamp(date)}</time>
              <SeriesCover show={show} season={n} syncedPoster={row.poster} />
              <span className="tv-entry-info">
                <strong>
                  {show.cn}　<em>{seasonName(show, n)}</em>
                </strong>
                <small>
                  {note ||
                    [
                      regionName(show),
                      show.volumes?.[n]?.[0] || (n === 1 ? show.year : null),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                </small>
              </span>
              <small>
                {repeat
                  ? "重看"
                  : row.local
                    ? cloud
                      ? "帧藏"
                      : "本机"
                    : "豆瓣"}
              </small>
              <ArrowRight />
            </button>
            <button
              className="tv-read-entry"
              aria-label={
                "查看" +
                show.cn +
                " " +
                seasonName(show, n) +
                " " +
                stamp(date) +
                "的札记"
              }
              onClick={() => edit(row)}
            >
              札记
            </button>
          </div>
        );
      })}
      {limit < rows.length && (
        <button
          className="tv-more"
          onClick={() => updateView({ filter, limit: limit + 36 })}
        >
          更早的记录 <CaretDown />
        </button>
      )}
    </section>
  );
}

export function SeriesShelf({
  family,
  brand,
  change,
  data,
  openData,
  openArchive,
  initialView,
  save,
  reviewApi,
  blocked,
}) {
  const [tab, setTab] = useState(initialView?.tab ?? "shelf");
  const [journal, setJournal] = useState(
    initialView?.journal ?? { filter: {}, limit: 36 },
  );
  const views = useRef(initialView?.views ?? {});
  const [filter, setFilter] = useState(() => ({
    ...preferredShelf(),
    ...initialView?.filter,
  }));
  const [selection, setSelection] = useState(initialView?.selection ?? {});
  const [editing, setEditing] = useState(null);
  const [matching, setMatching] = useState(null);
  const [tracking, setTracking] = useState(null);
  const [pick, setPick] = useState(null);
  const [familiarOnly, setFamiliarOnly] = useState(false);
  const drawn = useRef([]);
  const [searching, setSearching] = useState(!!initialView?.searching);
  const [raised, setRaised] = useState(false);
  const search = useRef(),
    results = useRef();
  const plan = tab === "plan";
  const filteredPlan =
    plan && !!(filter.region || filter.query || filter.status);
  const library = useMemo(() => seriesLibrary(data), [data]);
  const standalone = !!filter.onlyShow;
  const rows = useMemo(
    () =>
      filter.onlyShow
        ? entriesFor().filter((r) => r.show.id === filter.onlyShow)
        : filterSeries(library, { ...filter, plan }),
    [library, filter, plan],
  );
  const index = Math.max(
    0,
    rows.findIndex((r) => r.key === selection.key),
  );
  const row = rows[index],
    state = row && library.progress.get(row.show.id);
  const season =
    row &&
    ((selection.key === row.key && selection.season) ||
      nextSeason(row, state, filter.status, filter.query));
  const page = Math.floor(index / pageSize);
  // Filtering can remove or re-insert the entire featured show above a
  // focused field. Focus alone doesn't keep it visible once it moves.
  useLayoutEffect(() => {
    const field = search.current;
    if (!field || document.activeElement !== field) return;
    const rect = field.getBoundingClientRect();
    const header = document.querySelector(".series-page header");
    if (
      rect.top < (header?.offsetHeight ?? 0) ||
      rect.bottom > window.innerHeight - 18
    )
      field.scrollIntoView({ block: "center", behavior: "instant" });
  }, [row?.key, filter.query, searching]);
  const reviewing = filter.status === "review";
  const suggestions =
    reviewing && row
      ? scopeOf(row, state).seasons.filter((s) => s.suggested)
      : [];
  function openMatch(n) {
    choose(row, n);
    setMatching({
      show: row.show,
      record: state.seasons[n - 1],
      original: data,
    });
  }
  const active = lists[filter.list];
  const mixed = filter.list === "all";
  const unit = mixed ? " 部" : " 项";
  useEffect(() => {
    if (tab !== "shelf" || !filter.list) return;
    try {
      settings.setItem(listPreference, JSON.stringify(filter.list));
    } catch {
      // The current list still works for this session.
    }
  }, [filter.list, tab]);
  const total = entriesFor(filter.list).length;
  const progress = useMemo(() => {
    if (mixed) return library.count;
    if (active)
      return filterSeries(library, { list: filter.list, status: "seen" })
        .length;
    return rows.filter((r) => {
      const p = library.progress.get(r.show.id);
      return p.seen || p.legacy;
    }).length;
  }, [mixed, active, rows, filter.list, library]);
  const statusOptions = plan
    ? {
        "": "全部进度",
        watching: "在追",
        one: "只差一季",
        gap: "中间漏看",
        wish: "想看",
        multi: "多榜收录",
      }
    : filters;
  const regionOptions = useMemo(() => regionsFor(filter.list), [filter.list]);
  function choose(r, n) {
    setSelection({ key: r.key, season: n });
  }
  function draw(safe = familiarOnly) {
    const options = { exclude: drawn.current, familiarOnly: safe };
    const row =
      tonight(library, pick?.show.id, Math.random, options) ??
      tonight(library, null, Math.random, options);
    if (!row) return;
    if (drawn.current.includes(row.show.id)) drawn.current = [];
    drawn.current.push(row.show.id);
    setPick(row);
  }
  function rememberView() {
    views.current[tab] = {
      filter,
      selection,
      searching,
      y: window.scrollY || 0,
    };
  }
  function rememberMixed() {
    if (mixed && row) views.current.mixed = { filter, selection, searching };
  }
  function visit(view) {
    if (view === tab) return top();
    rememberView();
    const saved = views.current[view];
    setTab(view);
    setFilter(
      saved?.filter ??
        (view === "plan" ? { ...initial, sort: "recent" } : preferredShelf()),
    );
    setSelection(saved?.selection ?? {});
    setSearching(saved?.searching ?? false);
    requestAnimationFrame(() =>
      window.scrollTo({ top: saved?.y || 0, behavior: "instant" }),
    );
  }
  function clear(view = "shelf") {
    if (tab !== view) rememberView();
    setTab(view);
    setFilter(
      view === "plan" ? { ...initial, sort: "recent" } : preferredShelf(),
    );
    setSelection({});
    setSearching(false);
    top();
  }
  function locate(show, source, n) {
    source ??= sourceForSeason(
      show,
      n,
      views.current.shelf?.filter.list ?? preferredShelf().list,
    );
    if (tab !== "shelf") rememberView();
    else rememberMixed();
    setTab("shelf");
    setPick(null);
    setSearching(false);
    setFilter(
      source
        ? { ...initial, list: source.list }
        : { ...initial, onlyShow: show.id },
    );
    setSelection({ key: rowKey(show, source), season: n });
    top();
  }
  function apply(patch) {
    setSelection({});
    setFilter({ ...filter, ...patch });
  }
  function chooseList(list) {
    rememberMixed();
    const saved = !mixed && list === "all" && views.current.mixed;
    setSearching(saved?.searching ?? false);
    setSelection(saved?.selection ?? {});
    setFilter(saved?.filter ?? { ...initial, list });
  }
  function reviewQueue() {
    if (reviewing) {
      const saved = !filter.list && views.current.beforeReview;
      if (saved) {
        setFilter(saved.filter);
        setSelection(saved.selection);
        setSearching(saved.searching);
      } else clear();
    } else {
      views.current.beforeReview = { filter, selection, searching };
      setSearching(false);
      setSelection({});
      setFilter({ ...initial, status: "review" });
    }
    top();
  }
  function step(offset) {
    const target = rows[index + offset];
    if (target) choose(target);
  }
  function beginSearch(across = true) {
    if (tab === "journal") {
      document.querySelector(".tv-journal input")?.focus();
      return;
    }
    if (mixed) {
      if (!searching) views.current.beforeMixedSearch = { filter, selection };
      if (across && (filter.region || filter.status)) {
        setFilter({ ...filter, region: "", status: "" });
        setSelection({});
      }
    } else if (across && !plan && (filter.list || standalone || reviewing)) {
      views.current.beforeSearch = {
        filter: { ...filter, query: "" },
        selection,
      };
      setFilter({ ...initial, query: searching ? filter.query : "" });
      setSelection({});
    }
    setSearching(true);
    requestAnimationFrame(() => {
      search.current?.focus();
      search.current?.select?.();
    });
  }
  function closeSearch() {
    setSearching(false);
    const saved = mixed
      ? views.current.beforeMixedSearch
      : views.current.beforeSearch;
    if (!plan && (!filter.list || mixed) && saved) {
      setFilter(saved.filter);
      setSelection(saved.selection);
    } else if (filter.query) apply({ query: "" });
  }
  useEffect(() => {
    const onScroll = () => setRaised(window.scrollY > 18);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  useEffect(() => {
    if (blocked || editing || matching || tracking || pick) return;
    function onKey(e) {
      if (
        e.defaultPrevented ||
        e.isComposing ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        document.querySelector("[popover]:popover-open")
      )
        return;
      if (e.key === "Escape" && searching) {
        closeSearch();
        return;
      }
      if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
      if (e.key === "/") {
        e.preventDefault();
        beginSearch();
        return;
      }
      if (
        tab !== "journal" &&
        (e.key === "ArrowLeft" || e.key === "ArrowRight")
      ) {
        e.preventDefault();
        step(e.key === "ArrowLeft" ? -1 : 1);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  function turn(offset) {
    choose(rows[(page + offset) * pageSize]);
    results.current?.scrollIntoView({ block: "start", behavior: "instant" });
  }

  return (
    <>
      <header className={raised || !row || tab === "journal" ? "solid" : ""}>
        <div className="brand">
          <button onClick={() => clear()} aria-label="帧藏 · 剧集首页">
            {brand}
          </button>
          <CollectionPicker source="series" change={change} />
        </div>
        <nav aria-label="剧集导航">
          {Object.entries(tabs).map(([key, label]) => (
            <button
              className="tab"
              key={key}
              aria-pressed={tab === key}
              onClick={() => visit(key)}
            >
              {label}
            </button>
          ))}
          <button
            className="tab archive-trigger"
            onClick={() =>
              openArchive({
                tab,
                journal,
                views: views.current,
                filter,
                selection,
                searching,
              })
            }
          >
            我的收藏
          </button>
        </nav>
        <div className="tools">
          <button
            aria-label="搜索剧集"
            title={tab === "shelf" ? "跨榜搜索剧集  /" : "搜索剧集  /"}
            onClick={() => beginSearch()}
          >
            <MagnifyingGlass size={23} />
          </button>
          <button
            className="tonight-trigger"
            aria-haspopup="dialog"
            aria-label="今晚看一集"
            onClick={() => {
              const safe = !!tonight(library, null, () => 0, {
                familiarOnly: true,
              });
              setFamiliarOnly(safe);
              draw(safe);
            }}
          >
            <MoonStars size={22} />
            <span>今晚看一集</span>
          </button>
          {family ? (
            family.trigger(openData)
          ) : (
            <>
              <button
                aria-label="同步豆瓣"
                aria-haspopup="dialog"
                onClick={openData}
              >
                <ArrowsClockwise size={22} />
                <span>同步豆瓣</span>
              </button>
              <a
                href="https://movie.douban.com/"
                {...external}
                aria-label="返回豆瓣"
              >
                <span>返回豆瓣</span>
                <ArrowUpRight size={17} />
              </a>
            </>
          )}
        </div>
      </header>
      {tab === "journal" ? (
        <Journal
          cloud={family?.cloud}
          history={library.history}
          view={journal}
          updateView={setJournal}
          go={(show, n) => locate(show, null, show.legacy ? 1 : n)}
          edit={({ show, n, key }) =>
            setEditing({
              show,
              record: seasonRecord(data, show, n),
              entryKey: key,
              original: data,
            })
          }
          openData={openData}
        />
      ) : (
        <>
          {row && (
            <SeriesDetail
              cloud={family?.cloud}
              row={row}
              state={state}
              season={season}
              select={(n) =>
                standalone ? locate(row.show, null, n) : choose(row, n)
              }
              edit={(edit) => {
                choose(row, season);
                setEditing({ ...edit, original: data });
              }}
              track={() => {
                choose(row, season);
                setTracking({
                  show: row.show,
                  record: state.seasons[season - 1],
                  original: data,
                });
              }}
              match={() => openMatch(season)}
              locate={locate}
              step={step}
              index={index}
              total={rows.length}
            />
          )}
          {suggestions.length > 0 && (
            <div
              className="tv-review-seasons"
              role="group"
              aria-label="本剧待核对的季"
            >
              <span>本剧待核对</span>
              {suggestions.map((s) => (
                <button
                  key={s.n}
                  aria-current={season === s.n}
                  onClick={() => openMatch(s.n)}
                >
                  {seasonName(row.show, s.n)} <ArrowRight size={14} />
                </button>
              ))}
              <small>确认前不计入豆瓣匹配</small>
            </div>
          )}
          <section className="tv-archive" ref={results} aria-label="剧集目录">
            <div className="tv-bar">
              {plan ? (
                <div className="tv-tabs" role="group" aria-label="地区">
                  {Object.entries({ "": "全部", ...regions }).map(
                    ([ct, name]) => (
                      <button
                        key={ct}
                        aria-pressed={filter.region === ct}
                        onClick={() => apply({ region: ct })}
                      >
                        {name}
                      </button>
                    ),
                  )}
                </div>
              ) : (
                <ListNav
                  list={filter.list}
                  chooseList={chooseList}
                  searching={searching}
                />
              )}
              {standalone ? (
                <button className="tv-return-list" onClick={() => clear()}>
                  返回榜单 <ArrowRight size={16} />
                </button>
              ) : (
                <div className="tv-menus">
                  {filter.list === "kr" && (
                    <button
                      className="tv-tab-result"
                      aria-pressed={filter.winnersOnly}
                      onClick={() =>
                        apply({ winnersOnly: !filter.winnersOnly })
                      }
                    >
                      只看获奖
                    </button>
                  )}
                  {!plan && !active?.award && (
                    <Menu
                      label="制片地区"
                      options={{ "": "全部地区", ...regionOptions }}
                      value={filter.region}
                      change={(region) => apply({ region })}
                    />
                  )}
                  <Menu
                    label="观看进度"
                    options={statusOptions}
                    value={filter.status}
                    change={(status) => apply({ status })}
                  />
                  <Menu
                    label="排列顺序"
                    options={
                      plan
                        ? planOrder
                        : mixed
                          ? mixedOrder
                          : !active
                            ? searchOrder
                            : active.award
                              ? { ...orderOptions, "": "最新届次" }
                              : orderOptions
                    }
                    value={filter.sort}
                    change={(sort) => apply({ sort })}
                  />
                  {!searching && (
                    <button
                      aria-label="在目录搜索"
                      title={
                        plan
                          ? "搜索补完计划"
                          : mixed
                            ? "搜索全部收录"
                            : "在本榜搜索"
                      }
                      onClick={() => beginSearch(false)}
                    >
                      <MagnifyingGlass />
                    </button>
                  )}
                </div>
              )}
              {searching && (
                <label className="tv-find">
                  <MagnifyingGlass />
                  <input
                    type="search"
                    ref={search}
                    aria-label={
                      active?.award
                        ? "搜索剧名、颁奖年或届次"
                        : "搜索剧名、年份或排名"
                    }
                    placeholder={
                      active?.award
                        ? "剧名、颁奖年或届次"
                        : !active && !plan
                          ? "跨榜搜索剧名或年份"
                          : "剧名、年份或 #排名"
                    }
                    value={filter.query}
                    onChange={(e) => apply({ query: e.target.value })}
                    onKeyDown={(e) => {
                      if (
                        !e.nativeEvent.isComposing &&
                        e.key === "Enter" &&
                        row
                      ) {
                        e.currentTarget.blur();
                        top();
                      }
                    }}
                  />
                  <button aria-label="关闭搜索" onClick={closeSearch}>
                    <X />
                  </button>
                </label>
              )}
            </div>
            <div className="tv-info">
              <div>
                {active ? (
                  <span className="tv-citation">
                    <a
                      href={active.url}
                      {...external}
                      title={"查看原榜 · " + active.name}
                    >
                      {active.name} · {active.detail}
                      <ArrowUpRight size={14} />
                    </a>
                    {active.reference && (
                      <a href={active.reference[1]} {...external}>
                        {active.reference[0]} <ArrowUpRight size={14} />
                      </a>
                    )}
                  </span>
                ) : mixed ? (
                  <span className="tv-mixed">
                    {Object.keys(lists).length} 份榜单 · 同剧只计一次
                  </span>
                ) : plan ? (
                  <span>正在追，或还没看齐的剧</span>
                ) : standalone ? (
                  <span>本季未入榜 · 其他季的收录可点剧名下的标记查看</span>
                ) : (
                  <span>
                    {reviewing
                      ? "跨榜核对"
                      : searching
                        ? "跨榜搜索"
                        : "跨榜收录"}{" "}
                    · {rows.length} 部
                  </span>
                )}
                {!standalone && (
                  <span
                    role="status"
                    title={
                      filter.list === "rs"
                        ? "只对照该集所在季的看过记录，不代表单集打卡。整剧条目不推算分季。"
                        : mixed
                          ? "有任一季或整剧的看过记录即计入，同剧跨榜、跨季只计一次。"
                          : "有看过记录即计入，限定季只对照入选季；不等于已看齐。"
                    }
                  >
                    {filter.list && (
                      <span className="tv-coverage" aria-hidden="true">
                        <i style={{ width: (progress / total) * 100 + "%" }} />
                      </span>
                    )}
                    {plan
                      ? rows.length + " 部待补完"
                      : filter.list
                        ? (filter.list === "rs" ? "对应季看过 " : "看过 ") +
                          progress +
                          " / " +
                          total +
                          unit
                        : "看过 " + progress + " 部"}
                    {filter.list &&
                      total !== rows.length &&
                      " · 筛出 " + rows.length + unit}
                  </span>
                )}
                {!plan && library.suggestions > 0 && (
                  <button className="tv-review-queue" onClick={reviewQueue}>
                    {filter.status === "review"
                      ? "返回书架"
                      : library.suggestions + " 季有匹配建议"}{" "}
                    <ArrowRight size={15} />
                  </button>
                )}
              </div>
              {rows.length > pageSize && (
                <div className="tv-page">
                  <button
                    aria-label="上一页"
                    onClick={() => turn(-1)}
                    disabled={!page}
                  >
                    <CaretLeft size={16} />
                  </button>
                  <span>
                    {page * pageSize + 1} —{" "}
                    {Math.min((page + 1) * pageSize, rows.length)} /{" "}
                    {rows.length}
                  </span>
                  <button
                    aria-label="下一页"
                    onClick={() => turn(1)}
                    disabled={(page + 1) * pageSize >= rows.length}
                  >
                    <CaretRight size={16} />
                  </button>
                </div>
              )}
            </div>
            {row ? (
              <>
                <div
                  className="tv-grid"
                  key={[filter.list, filter.region, filter.status, page].join(
                    "/",
                  )}
                >
                  {rows
                    .slice(page * pageSize, (page + 1) * pageSize)
                    .map((r) => (
                      <Card
                        key={r.key}
                        row={r}
                        plan={plan}
                        mixed={mixed}
                        status={filter.status}
                        query={filter.query}
                        activeSeason={r.key === row.key ? season : undefined}
                        selected={r.key === row.key}
                        library={library}
                        choose={() => {
                          choose(r);
                          top();
                        }}
                      />
                    ))}
                </div>
                {rows.length > pageSize && (
                  <div className="tv-bottom">
                    <button disabled={!page} onClick={() => turn(-1)}>
                      <CaretLeft /> 上一页
                    </button>
                    <span>
                      {page + 1} / {Math.ceil(rows.length / pageSize)}
                    </span>
                    <button
                      disabled={(page + 1) * pageSize >= rows.length}
                      onClick={() => turn(1)}
                    >
                      下一页 <CaretRight />
                    </button>
                  </div>
                )}
              </>
            ) : (
              <div className="tv-blank">
                <h2>
                  {filter.status === "review" && !library.suggestions
                    ? "已核对所有匹配建议"
                    : plan && !filter.region && !filter.query && !filter.status
                      ? "还没有待补完的剧"
                      : "没有符合条件的剧集"}
                </h2>
                <p>
                  {filter.status === "review" && !library.suggestions
                    ? family?.cloud
                      ? "手动关联已存入你的片库。"
                      : "手动关联保存在本机。"
                    : plan && !filteredPlan
                      ? "同步豆瓣，或在书架里补记看过的季。"
                      : "试试清除筛选，或搜索原名。"}
                </p>
                {active && filter.query.trim() && (
                  <button className="primary" onClick={() => beginSearch()}>
                    跨榜搜索
                  </button>
                )}
                <button
                  className="primary"
                  onClick={() =>
                    reviewing
                      ? reviewQueue()
                      : clear(filteredPlan ? "plan" : "shelf")
                  }
                >
                  {reviewing || (plan && !filteredPlan)
                    ? "返回书架"
                    : "清除筛选"}
                </button>
                {plan && !filteredPlan && (
                  <button onClick={openData}>
                    同步豆瓣 <ArrowRight />
                  </button>
                )}
              </div>
            )}
            <div className="tv-fineprint">
              各榜去重后，已看过 {library.count} / {shows.length}{" "}
              部剧，收录季看齐 {library.complete}{" "}
              部。进度按收录季或整剧条目计算，不代表单集打卡。
              <br />
              分季图片索引：
              <a href="https://www.tvmaze.com/" {...external}>
                TVmaze
              </a>
              {" · "}
              <a
                href="https://creativecommons.org/licenses/by-sa/4.0/"
                {...external}
              >
                CC BY-SA 4.0
              </a>
              {" · "}已按收录季筛选
            </div>
          </section>
        </>
      )}
      {editing && (
        <SeasonDiary
          cloud={family?.cloud}
          edit={editing}
          data={data}
          api={reviewApi}
          close={() => setEditing(null)}
          save={save}
        />
      )}
      {matching && (
        <SeasonMatch
          cloud={family?.cloud}
          {...matching}
          save={(next, original) => {
            if (!save(next, original)) return false;
            if (reviewing) setSelection(row ? { key: row.key } : {});
            return true;
          }}
          close={() => setMatching(null)}
        />
      )}
      {tracking && (
        <EpisodeProgress
          cloud={family?.cloud}
          {...tracking}
          save={save}
          close={() => setTracking(null)}
          finish={() => {
            setEditing(tracking);
            setTracking(null);
          }}
        />
      )}
      {pick && (
        <PickEpisode
          row={pick}
          library={library}
          reroll={() => draw()}
          familiarOnly={familiarOnly}
          setFamiliarOnly={(safe) => {
            setFamiliarOnly(safe);
            if (
              safe &&
              (pick.show.whole ||
                !scopeOf(pick, library.progress.get(pick.show.id)).done)
            )
              draw(true);
          }}
          locate={locate}
          close={() => setPick(null)}
        />
      )}
    </>
  );
}
