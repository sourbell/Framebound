import { useText, LanguageMenu } from "./Language.jsx";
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
import { ArchiveDetail, Cover } from "./MyCollection.jsx";
import { seriesJournal } from "./myCollection.js";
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
  inHistoryList,
  lists,
  localKey,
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
  const tr = useText();
  return (
    <label className="tv-select">
      <span>{tr(options[value])}</span>
      <CaretDown size={14} weight="bold" />
      <select
        value={value}
        aria-label={tr(label)}
        onChange={(e) => change(e.target.value)}
      >
        {Object.entries(options).map(([id, name]) => (
          <option value={id} key={id}>
            {tr(name)}
          </option>
        ))}
      </select>
    </label>
  );
}

function ListNav({ list, chooseList, searching }) {
  const tr = useText();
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
        aria-label={tr("剧集榜单")}
      >
        {Object.entries(labels).map(([id, name]) => (
          <button
            key={id}
            aria-pressed={list === id}
            title={
              id === "all"
                ? tr("从各榜轮流选剧，同一部剧只展示一次")
                : tr(lists[id].name) + " · " + tr(lists[id].detail)
            }
            onClick={() => chooseList(id)}
          >
            {tr(name)}
          </button>
        ))}
      </div>
      <Menu
        label={tr("选择剧单")}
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
  const tr = useText();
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
        <b title={tr(sourceTitle(show, source))}>
          {tr(caption)}
          {mixed && show.listCount > 1 && " · " + show.listCount + tr(" 榜")}
        </b>
        {state.suggested && status === "review" ? (
          <span className="tv-pin">
            {state.seasons.filter((s) => s.suggested).length} {tr("季待核对")}
          </span>
        ) : state.inProgress ? (
          <span className="tv-pin">
            {tr("在追 · E")}
            {state.inProgress.episode}
          </span>
        ) : state.seen ? (
          <span className="tv-pin">
            <Check size={14} weight="bold" />
            {state.seasons.length > 1
              ? state.seen + "/" + state.seasons.length
              : source?.episode
                ? show.whole
                  ? tr("整剧记录")
                  : tr("看过本季")
                : tr("看过")}
          </span>
        ) : state.legacy ? (
          <span className="tv-pin">{tr("分季补记")}</span>
        ) : state.wish ? (
          <span className="tv-pin wish">{tr("想看")}</span>
        ) : (
          state.unresolved > 0 && (
            <span className="tv-pin wish">{tr("待核对")}</span>
          )
        )}
      </span>
      <strong title={show.cn}>{edition.cn}</strong>
      {next && focus.episode ? (
        <small className="tv-plan-line">
          <em>
            {tr(seasonName(show, next))} ·{" "}
            {resume
              ? tr("第 {0} 集接着看", resume)
              : tr("已至第 {0} 集", focus.episode)}
          </em>
        </small>
      ) : next ? (
        <small className="tv-plan-line">
          <em>
            {state.gap && state.firstMissing?.n === next
              ? tr("漏看 ")
              : tr("接续 ")}
            {tr(seasonName(show, next))}
          </em>
          {state.unresolved
            ? tr(" · 待核对 ") + state.unresolved
            : tr(" · 还差 ") + state.remaining + tr(" 季")}
        </small>
      ) : source?.year ? (
        <small>
          {source.year} {tr("年获")}
          {source.nominee ? tr("提名") : tr("奖")}
          <i>·</i>
          {tr(scope || (show.whole ? "整剧" : show.ids.length + " 季"))}
        </small>
      ) : (
        <small>
          {tr(scope || (source ? regionName(show) : edition.year))}
          <i>·</i>
          {scope && !source.episode
            ? show.volumes?.[source.season]?.[0] || show.year
            : show.whole
              ? tr("整剧")
              : show.editions && coverSeason
                ? tr(seasonName(show, coverSeason))
                : tr(show.ids.length + " 季")}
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
  const tr = useText();
  const { show, source } = row;
  const familiar =
    !show.whole && scopeOf(row, library.progress.get(show.id)).done;
  const seenCount = entriesFor("rs").filter(
    (r) => !r.show.whole && scopeOf(r, library.progress.get(r.show.id)).done,
  ).length;
  return (
    <Panel title={tr("今晚看一集")} close={close}>
      <div className="tv-pick">
        <div className="eyebrow">
          <MoonStars size={20} /> {tr("今晚看一集")}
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
            <small>
              {tr("《滚石》百佳单集 #")}
              {source.rank}
            </small>
            <h2>{show.cn}</h2>
            <strong>{tr(scopeName(show, source))}</strong>
          </div>
        </div>
        <p>
          {familiar
            ? tr("你看过这一季。今晚，重温其中一集。")
            : tr("这一季还没有独立的观看记录。建议按顺序看，以免剧透。")}
        </p>
        {!!seenCount && (
          <label className="tv-safe">
            <input
              type="checkbox"
              checked={familiarOnly}
              onChange={(e) => setFamiliarOnly(e.target.checked)}
            />
            {tr("只抽看过的季 · 可选")} {seenCount} {tr("集")}
          </label>
        )}
        {familiarOnly && seenCount === 1 && (
          <small>{tr("取消勾选后，可从全部百佳单集中抽取。")}</small>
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
            {tr("换一集")}
          </button>
        </div>
        <div className="footer">
          <button className="primary" onClick={() => locate(show, source)}>
            {tr("在书架查看")} <ArrowRight />
          </button>
        </div>
      </div>
    </Panel>
  );
}

const membershipOptions = { "": "全部", listed: "已入榜", unlisted: "未入榜" };

function Journal({
  data,
  filmIndex,
  films,
  library,
  family,
  saveType,
  locateArchive,
  go,
  openData,
  edit,
  view,
  updateView,
}) {
  const tr = useText();
  const { limit, filter } = view;
  const { Print = Cover, cloud } = family ?? {};
  const [opened, open] = useState(null);
  const history = useMemo(
    () => seriesJournal(data, filmIndex, films, library),
    [data, filmIndex, films, library],
  );
  const current =
    opened && history.find((r) => r.item?.key === opened.subject)?.item;
  const membership = filter.membership || "";
  const scoped = useMemo(
    () =>
      filterHistory(history, {
        ...filter,
        membership: "",
        year: filter.year?.slice(1),
      }),
    [history, filter],
  );
  const rows = membership ? filterHistory(scoped, { membership }) : scoped;
  const keys = { listed: new Set(), unlisted: new Set() };
  for (const row of scoped) {
    const bucket = inHistoryList(row) ? "listed" : "unlisted";
    keys[bucket].add(row.item?.key ?? localKey(row.show, row.n));
  }
  const counts = { listed: keys.listed.size, unlisted: keys.unlisted.size };
  counts[""] = counts.listed + counts.unlisted;
  const years = Array.from(
    new Set(history.map((row) => row.date?.slice(0, 4) || "unknown")),
  );
  function update(patch) {
    updateView({ limit: 36, filter: { ...filter, ...patch } });
  }
  return (
    <section className="tv-journal">
      <div className="tv-kicker">SERIES　 /　 WATCH HISTORY</div>
      <h1>{tr("追剧历程")}</h1>
      {history.length ? (
        <>
          <div className="tv-history-summary">
            <div className="tv-tabs" role="group" aria-label={tr("榜单收录")}>
              {Object.entries(membershipOptions).map(([id, label]) => (
                <button
                  key={id}
                  aria-label={tr(label)}
                  aria-pressed={membership === id}
                  onClick={() => update({ membership: id })}
                >
                  {tr(label)} <span>{counts[id]}</span>
                </button>
              ))}
            </div>
            <p role="status">
              {tr(
                "{0} 个剧集条目 · {1} 次观看 · 从近到远",
                counts[membership],
                rows.length,
              )}
            </p>
          </div>
          <div className="tv-history-bar">
            <label className="tv-find">
              <MagnifyingGlass size={18} />
              <input
                type="search"
                placeholder={tr("搜索剧名、季或札记")}
                aria-label={tr("搜索我的追剧记录")}
                value={filter.query || ""}
                onChange={(e) => update({ query: e.target.value })}
              />
            </label>
            <Menu
              label={tr("观看年份")}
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
              label={tr("观看地区")}
              value={filter.region || ""}
              options={{
                "": "全部地区",
                ...regionsFor("all"),
                unknown: "地区未知",
              }}
              change={(region) => update({ region })}
            />
            <Menu
              label={tr("记录类型")}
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
              <p>{tr("没有符合条件的记录。")}</p>
              <button
                className="primary"
                onClick={() => updateView({ filter: {}, limit: 36 })}
              >
                {tr("清除筛选")}
              </button>
            </div>
          )}
        </>
      ) : (
        <p>
          {tr("还没有看过的剧集。")}
          <button className="underline" onClick={openData}>
            {tr("同步豆瓣")} <ArrowRight />
          </button>
        </p>
      )}
      {rows.slice(0, limit).map((row) => {
        const { show, date, n, note, repeat, item } = row;
        const title = show && show.cn + " " + tr(seasonName(show, n));
        const detail = () => open({ subject: item.key, entry: row.key });
        const meta = show
          ? [
              tr(regionName(show)),
              show.volumes?.[n]?.[0] || (n === 1 ? show.year : null),
            ]
          : [item.year, item.aliases?.find((a) => a !== item.title)];
        return (
          <div
            key={[item?.key ?? localKey(show, n), row.key].join(":")}
            className="tv-history-line"
          >
            <button
              className="tv-entry"
              aria-haspopup={show ? undefined : "dialog"}
              onClick={show ? () => go(show, n) : detail}
            >
              <time>{tr(stamp(date))}</time>
              {item ? (
                <Print item={item} />
              ) : (
                <SeriesCover show={show} season={n} />
              )}
              <span className="tv-entry-info">
                <strong>
                  {show ? (
                    <>
                      {show.cn}　<em>{tr(seasonName(show, n))}</em>
                    </>
                  ) : (
                    item.title
                  )}
                </strong>
                <small>
                  {[
                    !membership &&
                      (inHistoryList(row) ? tr("已入榜") : tr("未入榜")),
                    note ||
                      (!row.otherNote && meta.filter(Boolean).join(" · ")),
                    row.otherNote && tr("电影页札记：") + row.otherNote,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </small>
              </span>
              <small>
                {repeat
                  ? tr("重看")
                  : row.local
                    ? cloud
                      ? tr("帧藏")
                      : tr("本机")
                    : tr("豆瓣")}
              </small>
              <ArrowRight />
              {!show && <span className="tv-read-entry">{tr("详情")}</span>}
            </button>
            {show && (
              <button
                className="tv-read-entry"
                aria-label={tr("查看{0}的札记", title + " " + tr(stamp(date)))}
                onClick={() => edit(row)}
              >
                {tr("札记")}
              </button>
            )}
          </div>
        );
      })}
      {limit < rows.length && (
        <button
          className="tv-more"
          onClick={() => updateView({ filter, limit: limit + 36 })}
        >
          {tr("更早的记录")} <CaretDown />
        </button>
      )}
      {current && (
        <ArchiveDetail
          item={current}
          entryKey={opened.entry}
          cloud={cloud}
          Print={Print}
          Picker={family?.Picker}
          note={family?.note}
          close={() => open(null)}
          locate={locateArchive}
          override={data.subjectTypes?.[current.id]}
          saveType={(kind) => saveType(current.id, kind, data)}
        />
      )}
    </section>
  );
}

export function SeriesShelf({
  family,
  filmIndex,
  films,
  saveType,
  locateArchive,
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
  const tr = useText();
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
  const unit = mixed ? tr(" 部剧") : tr(" 项");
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
        document.querySelector("[popover]:popover-open, dialog[open]")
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
          <button onClick={() => clear()} aria-label={tr("帧藏 · 剧集首页")}>
            {brand}
          </button>
          <CollectionPicker source="series" change={change} />
        </div>
        <nav aria-label={tr("剧集导航")}>
          {Object.entries(tabs).map(([key, label]) => (
            <button
              className="tab"
              key={key}
              aria-pressed={tab === key}
              onClick={() => visit(key)}
            >
              {tr(label)}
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
            {tr("我的收藏")}
          </button>
        </nav>
        <div className="tools">
          <button
            aria-label={tr("搜索剧集")}
            title={tab === "shelf" ? tr("跨榜搜索剧集  /") : tr("搜索剧集  /")}
            onClick={() => beginSearch()}
          >
            <MagnifyingGlass size={23} />
          </button>
          <button
            className="tonight-trigger"
            aria-haspopup="dialog"
            aria-label={tr("今晚看一集")}
            onClick={() => {
              const safe = !!tonight(library, null, () => 0, {
                familiarOnly: true,
              });
              setFamiliarOnly(safe);
              draw(safe);
            }}
          >
            <MoonStars size={22} />
            <span>{tr("今晚看一集")}</span>
          </button>
          <LanguageMenu />
          {family ? (
            family.trigger(openData)
          ) : (
            <>
              <button
                aria-label={tr("同步豆瓣")}
                aria-haspopup="dialog"
                onClick={openData}
              >
                <ArrowsClockwise size={22} />
                <span>{tr("同步豆瓣")}</span>
              </button>
              <a
                href="https://movie.douban.com/"
                {...external}
                aria-label={tr("返回豆瓣")}
              >
                <span>{tr("返回豆瓣")}</span>
                <ArrowUpRight size={17} />
              </a>
            </>
          )}
        </div>
      </header>
      {tab === "journal" ? (
        <Journal
          family={family}
          data={data}
          filmIndex={filmIndex}
          films={films}
          library={library}
          saveType={saveType}
          locateArchive={locateArchive}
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
              aria-label={tr("本剧待核对的季")}
            >
              <span>{tr("本剧待核对")}</span>
              {suggestions.map((s) => (
                <button
                  key={s.n}
                  aria-current={season === s.n}
                  onClick={() => openMatch(s.n)}
                >
                  {tr(seasonName(row.show, s.n))} <ArrowRight size={14} />
                </button>
              ))}
              <small>{tr("确认前不计入豆瓣匹配")}</small>
            </div>
          )}
          <section
            className="tv-archive"
            ref={results}
            aria-label={tr("剧集目录")}
          >
            <div className="tv-bar">
              {plan ? (
                <div className="tv-tabs" role="group" aria-label={tr("地区")}>
                  {Object.entries({ "": "全部", ...regions }).map(
                    ([ct, name]) => (
                      <button
                        key={ct}
                        aria-pressed={filter.region === ct}
                        onClick={() => apply({ region: ct })}
                      >
                        {tr(name)}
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
                  {tr("返回榜单")} <ArrowRight size={16} />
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
                      {tr("只看获奖")}
                    </button>
                  )}
                  {!plan && !active?.award && (
                    <Menu
                      label={tr("制片地区")}
                      options={{ "": "全部地区", ...regionOptions }}
                      value={filter.region}
                      change={(region) => apply({ region })}
                    />
                  )}
                  <Menu
                    label={tr("观看进度")}
                    options={statusOptions}
                    value={filter.status}
                    change={(status) => apply({ status })}
                  />
                  <Menu
                    label={tr("排列顺序")}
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
                      aria-label={tr("在目录搜索")}
                      title={
                        plan
                          ? tr("搜索补完计划")
                          : mixed
                            ? tr("搜索全部收录")
                            : tr("在本榜搜索")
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
                        ? tr("搜索剧名、颁奖年或届次")
                        : tr("搜索剧名、年份或排名")
                    }
                    placeholder={
                      active?.award
                        ? tr("剧名、颁奖年或届次")
                        : !active && !plan
                          ? tr("跨榜搜索剧名或年份")
                          : tr("剧名、年份或 #排名")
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
                  <button aria-label={tr("关闭搜索")} onClick={closeSearch}>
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
                      title={tr("查看原榜 · ") + tr(active.name)}
                    >
                      {tr(active.name)} · {tr(active.detail)}
                      <ArrowUpRight size={14} />
                    </a>
                    {active.reference && (
                      <a href={active.reference[1]} {...external}>
                        {tr(active.reference[0])} <ArrowUpRight size={14} />
                      </a>
                    )}
                  </span>
                ) : mixed ? (
                  <span className="tv-mixed">
                    {Object.keys(lists).length} {tr("份榜单 · 同剧只计一次")}
                  </span>
                ) : plan ? (
                  <span>{tr("正在追，或还没看齐的剧")}</span>
                ) : standalone ? (
                  <span>
                    {tr("本季未入榜 · 其他季的收录可点剧名下的标记查看")}
                  </span>
                ) : (
                  <span>
                    {reviewing
                      ? tr("跨榜核对")
                      : searching
                        ? tr("跨榜搜索")
                        : tr("跨榜收录")}{" "}
                    · {rows.length} {tr("部剧")}
                  </span>
                )}
                {!standalone && (
                  <span
                    role="status"
                    title={
                      filter.list === "rs"
                        ? tr(
                            "只对照该集所在季的看过记录，不代表单集打卡。整剧条目不推算分季。",
                          )
                        : mixed
                          ? tr(
                              "有任一季或整剧的看过记录即计入，同剧跨榜、跨季只计一次。",
                            )
                          : tr(
                              "有看过记录即计入，限定季只对照入选季；不等于已看齐。",
                            )
                    }
                  >
                    {filter.list && (
                      <span className="tv-coverage" aria-hidden="true">
                        <i style={{ width: (progress / total) * 100 + "%" }} />
                      </span>
                    )}
                    {plan
                      ? tr("{0} 部待补完", rows.length)
                      : filter.list
                        ? (filter.list === "rs"
                            ? tr("对应季看过 ")
                            : tr("看过 ")) +
                          progress +
                          " / " +
                          total +
                          unit
                        : tr("看过 ") + progress + tr(" 部剧")}
                    {filter.list &&
                      total !== rows.length &&
                      tr(" · 筛出 ") + rows.length + unit}
                  </span>
                )}
                {!plan && library.suggestions > 0 && (
                  <button className="tv-review-queue" onClick={reviewQueue}>
                    {filter.status === "review"
                      ? tr("返回书架")
                      : library.suggestions + tr(" 季有匹配建议")}{" "}
                    <ArrowRight size={15} />
                  </button>
                )}
              </div>
              {rows.length > pageSize && (
                <div className="tv-page">
                  <button
                    aria-label={tr("上一页")}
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
                    aria-label={tr("下一页")}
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
                      <CaretLeft /> {tr("上一页")}
                    </button>
                    <span>
                      {page + 1} / {Math.ceil(rows.length / pageSize)}
                    </span>
                    <button
                      disabled={(page + 1) * pageSize >= rows.length}
                      onClick={() => turn(1)}
                    >
                      {tr("下一页")} <CaretRight />
                    </button>
                  </div>
                )}
              </>
            ) : (
              <div className="tv-blank">
                <h2>
                  {filter.status === "review" && !library.suggestions
                    ? tr("已核对所有匹配建议")
                    : plan && !filter.region && !filter.query && !filter.status
                      ? tr("还没有待补完的剧")
                      : tr("没有符合条件的剧集")}
                </h2>
                <p>
                  {filter.status === "review" && !library.suggestions
                    ? family?.cloud
                      ? tr("手动关联已存入你的片库。")
                      : tr("手动关联保存在本机。")
                    : plan && !filteredPlan
                      ? tr("同步豆瓣，或在书架里补记看过的季。")
                      : tr("试试清除筛选，或搜索原名。")}
                </p>
                {active && filter.query.trim() && (
                  <button className="primary" onClick={() => beginSearch()}>
                    {tr("跨榜搜索")}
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
                    ? tr("返回书架")
                    : tr("清除筛选")}
                </button>
                {plan && !filteredPlan && (
                  <button onClick={openData}>
                    {tr("同步豆瓣")} <ArrowRight />
                  </button>
                )}
              </div>
            )}
            <div className="tv-fineprint">
              {tr("各榜去重后，已看过")} {library.count} / {shows.length}{" "}
              {tr("部剧，收录季看齐")} {library.complete}{" "}
              {tr("部。进度按收录季或整剧条目计算，不代表单集打卡。")}
              <br />
              {tr("分季图片索引：")}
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
              {" · "}
              {tr("已按收录季筛选")}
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
