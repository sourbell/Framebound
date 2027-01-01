import { useText } from "./Language.jsx";
import {
  memo,
  useEffect,
  useMemo,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  CaretDown,
  CaretRight,
  ArrowLineUp,
  CheckCircle,
  Circle,
  List,
  MagnifyingGlass,
  SquaresFour,
  X,
} from "@phosphor-icons/react";
import { filmKey, label, pad, stamp, rankLabel } from "./collection.js";
import { Thumbnail } from "./Thumbnail.jsx";
import { PollRow } from "./PollRow.jsx";
import {
  browseCatalogue,
  initialFacets,
  isRating,
  makeCatalogue,
  posterRowStart,
  shelfPage,
  snapshots,
} from "./catalogue.js";
import { CatalogueTools } from "./CatalogueTools.jsx";
import { CrossRanks } from "./Intersection.jsx";
import { settings } from "./runtime.js";
import "./poster-wall.css";

const layoutKey = "afterimage.v1.catalogLayout";

function PosterRatings({ info, sort }) {
  const tr = useText();
  if (!snapshots.imdb && !snapshots.douban) return null;
  return (
    <span className="poster-ratings">
      {snapshots.imdb && (
        <span className={sort === "imdb" ? "sorted" : undefined}>
          IMDb <strong>{info.imdb?.toFixed(1) ?? "—"}</strong>
        </span>
      )}
      {snapshots.douban && (
        <span className={sort === "douban" ? "sorted" : undefined}>
          {tr("豆瓣")} <strong>{info.douban?.toFixed(1) ?? "—"}</strong>
        </span>
      )}
    </span>
  );
}

// Stepping through the shelf only changes the previous and current tiles.
const CatalogueItem = memo(function CatalogueItem({
  row,
  info,
  wall,
  poll,
  sort,
  current,
  choose,
  query,
}) {
  const tr = useText();
  const view = () => viewRow(choose, row, query);
  const { film: f, entry: watched, wished, count, score, latest } = row;
  const progressLabel = count && tr("套内 ") + count + "/" + f.program.length;
  const hits = row.candidates || [];
  const ranks = row.locations && (
    <CrossRanks locations={row.locations} film={f} poll={poll} />
  );
  const reference = poll
    ? rankLabel(f.poll)
    : (f.memberKey ? tr("套内 ") : "") + "#" + pad(f.spine ?? f.parentSpine);

  const badge =
    !wall && isRating(sort) ? (
      <span className="sort-score">
        {sort === "imdb" ? "IMDb" : tr("豆瓣")}{" "}
        <strong>{score?.toFixed(1) ?? "—"}</strong>
      </span>
    ) : null;
  const match = hits.length > 0 && (
    <span className="program-match">
      {tr("收录《")}
      {label(hits[0])}》{hits.length > 1 && tr("等 ") + hits.length + tr(" 部")}
    </span>
  );
  if (wall)
    return (
      <button
        data-work={filmKey(f)}
        className="poster-tile"
        data-watched={!!(watched || count)}
        aria-current={current || undefined}
        onClick={view}
        title={[
          f.title,
          f.zh,
          f.director,
          ...(info?.countries || []).map((c) => tr(c)),
          ...(info?.genres || []).map((g) => tr(g)),
          info?.imdb != null && tr("IMDb 评分 ") + info.imdb.toFixed(1),
          info?.douban != null && tr("豆瓣评分 ") + info.douban.toFixed(1),
          watched && tr("观看日期：") + tr(stamp(watched.date)),
        ]
          .filter(Boolean)
          .join(" · ")}
      >
        <Thumbnail key="cover" film={f} />
        <span className="poster-meta">
          <span>
            {tr(reference)}
            {f.program
              ? tr(" · 套装 ") + f.program.length + tr(" 部")
              : f.year && " · " + (f.poll?.yearLabel ?? f.poll?.year ?? f.year)}
          </span>
          {watched ? (
            <span className="poster-seen">
              <CheckCircle size={15} weight="fill" />
              {tr("已看")}
            </span>
          ) : count ? (
            <span className="poster-seen">{progressLabel}</span>
          ) : wished ? (
            <span>{tr("想看")}</span>
          ) : null}
        </span>
        <span className="poster-title" lang="en">
          {f.poll?.title ?? f.title}
        </span>
        {f.zh && <span className="poster-zh">{f.zh}</span>}
        {ranks}
        {!ranks && poll && f.poll.cc && (
          <span className="poll-edition">
            {f.spine ? "CC #" + pad(f.spine) : tr("CC 套内")}
          </span>
        )}
        {info && <PosterRatings info={info} sort={sort} />}
        {sort === "watched" && latest && (
          <span className="sort-score">{tr(stamp(latest))}</span>
        )}
        {match}
      </button>
    );
  if (poll)
    return (
      <PollRow
        film={f}
        entry={watched}
        wished={wished}
        badge={badge}
        ranks={ranks}
        choose={choose}
      />
    );
  return (
    <button
      data-work={filmKey(f)}
      className={"row" + (badge ? " with-rating" : "")}
      onClick={view}
    >
      <span className="num">
        {f.memberKey && <small>{tr("套内")}</small>}#
        {pad(f.spine ?? f.parentSpine)}
      </span>
      <Thumbnail key="cover" film={f} />
      <span className="names">
        <span>{f.title}</span>
        <span>
          {f.zh}
          <span className="compact-year">
            {f.zh ? " · " : ""}
            {f.year}
          </span>
          {f.program && (
            <span className="set-tag">
              {tr("套装 ·")} {f.program.length} {tr("部")}
            </span>
          )}
        </span>
        {match}
        {ranks}
      </span>
      <span className="director">
        {f.director || tr(info?.countries[0]) || "—"}
      </span>
      <span className="year">{f.year || "—"}</span>
      {badge}
      <span className="watch">
        {sort === "watched" && latest ? (
          stamp(latest)
        ) : watched ? (
          <>
            <Circle size={10} weight="fill" />
            {tr(stamp(watched.date))}
          </>
        ) : count ? (
          progressLabel
        ) : wished ? (
          tr("想看")
        ) : f.program ? (
          tr("查看片单")
        ) : (
          tr("未看")
        )}
      </span>
      <CaretRight className="more" weight="light" size={22} />
    </button>
  );
});

function viewRow(choose, { film, direct }, query) {
  choose(film, undefined, !direct && film.program ? query.trim() : "");
}

function savedLayout() {
  try {
    return settings.getItem(layoutKey) === "wall" ? "wall" : "list";
  } catch {
    return "list";
  }
}

export const FilmIndex = memo(function FilmIndex({
  catalog,
  index,
  selected,
  shelfStep,
  collection,
  wishes,
  choose,
  initialFilter,
  search,
  dismiss,
}) {
  const tr = useText();
  const { records } = collection;
  const { poll } = index;
  const model = useMemo(() => makeCatalogue(catalog, index), [catalog, index]);
  const [state, setState] = useState(initialFilter || "全部");
  const [facets, setFacets] = useState(initialFacets);
  const [{ sort, desc }, setOrder] = useState({
    sort: poll ? "rank" : "spine",
    desc: false,
  });
  const [top, setTop] = useState(0);
  const [intersection, setIntersection] = useState([]);
  const [query, setQuery] = useState("");
  // Only committed shelf actions move the catalogue. Opening a catalogue
  // detail must keep its own scroll position and the originating tile.
  const [shelfKey, setShelfKey] = useState(selected);
  const [page, setPage] = useState(null);
  const [layout, setLayout] = useState(savedLayout);
  const wall = layout === "wall";
  const results = useRef(null);
  const lastStep = useRef(shelfStep);
  const anchor = useRef(null);
  const input = useRef(null);
  const months = [
    ...new Set(records.map((e) => e.date.slice(0, 7)).filter(Boolean)),
  ]
    .sort()
    .reverse();
  useEffect(() => {
    if (search) {
      input.current?.focus();
      input.current?.select();
    }
  }, [search]);
  const bar = useRef(null);
  function switchLayout(next) {
    if (layout === next) return;
    const edge = bar.current.getBoundingClientRect().bottom;
    // Keep the first visible edition when switching deep in the catalogue.
    if (results.current.getBoundingClientRect().top < edge - 1) {
      anchor.current = Array.from(results.current.children).find(
        (item) => item.getBoundingClientRect().bottom > edge,
      )?.dataset.work;
    }
    setLayout(next);
    try {
      settings.setItem(layoutKey, next);
    } catch {
      // The in-memory selection still works when storage is unavailable.
    }
  }
  useLayoutEffect(() => {
    if (!anchor.current) return;
    // Ranked rows are replaced, not reused, when switching to a poster tile.
    const item = Array.from(results.current.children).find(
      (item) => item.dataset.work === anchor.current,
    );
    anchor.current = null;
    if (item)
      window.scrollBy(
        0,
        item.getBoundingClientRect().top -
          bar.current.getBoundingClientRect().bottom -
          8,
      );
  }, [layout]);
  function scrollToResults() {
    const parent = bar.current.closest(".catalog-anchor");
    if (
      parent.getBoundingClientRect().top <
      document.querySelector("header").offsetHeight - 4
    )
      parent.scrollIntoView();
  }
  function fromStart() {
    setPage({ start: 0, limit: 50 });
    scrollToResults();
  }
  useLayoutEffect(() => {
    // Clearing filters should rejoin the current shelf, even if the film was
    // selected from search results rather than from a sleeve.
    setShelfKey(selected);
    setPage(null);
    scrollToResults();
  }, [state, facets, search, query, sort, desc, top, intersection]);
  const matchState = intersection.length ? "全部" : state;
  const matches = useMemo(
    () =>
      browseCatalogue(model, collection, {
        // Watch tabs share a denominator: one row per matching film.
        state: matchState,
        wishes,
        query: search ? query : "",
        facets,
        sort,
        desc,
        top,
        intersection,
      }),
    [
      model,
      collection,
      matchState,
      wishes,
      search,
      query,
      facets,
      sort,
      desc,
      top,
      intersection,
    ],
  );
  const rows = useMemo(() => {
    if (!intersection.length || state === "全部") return matches;
    if (state === "想看") return matches.filter((row) => row.wished);
    return matches.filter((row) => !!row.entry === (state === "已看"));
  }, [intersection, matches, state]);
  const byShelf =
    !search &&
    state === "全部" &&
    !top &&
    !intersection.length &&
    !desc &&
    sort === (poll ? "rank" : "spine") &&
    !Object.values(facets).some(Boolean);
  const shelfWork = poll
    ? shelfKey
    : (index.members.get(shelfKey)?.parentSpine ?? shelfKey);
  const initial = useMemo(
    () => (byShelf ? shelfPage(rows, shelfWork) : { start: 0, limit: 50 }),
    [byShelf, rows, shelfWork],
  );
  const { start, limit } = page && page.start < rows.length ? page : initial;
  useLayoutEffect(() => {
    if (lastStep.current === shelfStep) return;
    lastStep.current = shelfStep;
    if (shelfStep?.key !== selected) return;
    setShelfKey(selected);
    if (shelfStep.range || !wall) {
      if (byShelf) setPage(null);
      return;
    }
    // Keep keyboard selection in the first visible row, without scrolling
    // the page or breaking the current custom sort or filter.
    const shelf = byShelf && shelfPage(rows, selected);
    const columns = getComputedStyle(results.current).gridTemplateColumns.split(
      " ",
    ).length;
    const first = posterRowStart(
      rows,
      selected,
      columns,
      shelf ? shelf.start : 0,
    );
    if (first !== null && first !== start) {
      setPage({
        start: first,
        limit: shelf ? shelf.start + shelf.limit - first : 50,
      });
    }
  }, [shelfStep, selected, rows, wall, start, byShelf]);
  const paged = !poll || poll.paged;
  const end = paged ? Math.min(rows.length, start + limit) : rows.length;
  function update(next) {
    if (next.exclusive && intersection.length) setIntersection([]);
    setFacets(next);
    if (next.unfold && state === "套装") setState(next.month ? "已看" : "全部");
    else if (
      next.month &&
      state !== "套装" &&
      (state === "未看" || state === "想看")
    )
      setState("已看");
  }
  const clearFilters = () => {
    setTop(0);
    setIntersection([]);
    setFacets(initialFacets);
    setState("全部");
  };
  function reset() {
    clearFilters();
    setQuery("");
  }
  function watchState(next) {
    setState(next);
    if (next === "未看" || next === "想看" || next === "套装")
      setFacets({
        ...facets,
        month: next === "套装" ? facets.month : "",
        unfold: next === "套装" ? false : facets.unfold,
      });
  }
  function intersect(next) {
    if (next.length && facets.exclusive)
      setFacets({ ...facets, exclusive: false });
    if (next.length && state === "套装") setState("全部");
    setIntersection(next);
  }
  return (
    <section
      className={poll ? "catalog poll-catalog" : "catalog"}
      aria-label={poll ? tr("完整排名") : tr("影片目录")}
    >
      <div className="index-tools" ref={bar}>
        {search && (
          <div className="search">
            <MagnifyingGlass />
            <input
              type="search"
              placeholder={
                poll
                  ? tr("片名、导演、名次或 CC 编号（如 #147）")
                  : tr("搜索片名、套装内影片、导演或 Spine 编号")
              }
              aria-label={poll ? tr("搜索榜单") : tr("搜索片目")}
              ref={input}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  !e.nativeEvent.isComposing &&
                  rows.length
                ) {
                  e.preventDefault();
                  viewRow(choose, rows[0], query);
                }
                if (e.key === "Escape" && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  dismiss();
                }
              }}
            />
            <span>
              {rows.length} {state === "套装" ? tr("套") : tr("部")}
            </span>
            <button aria-label={tr("关闭搜索")} onClick={dismiss}>
              <X />
            </button>
          </div>
        )}
        <CatalogueTools
          poll={poll}
          top={top}
          setTop={setTop}
          intersection={intersection}
          intersect={intersect}
          matches={matches}
          searching={search && !!query.trim()}
          watchState={watchState}
          clearFilters={clearFilters}
          state={state}
          facets={facets}
          update={update}
          sort={sort}
          options={model.options}
          months={months}
          count={rows.length}
          rated={
            isRating(sort) ? rows.filter((r) => r.score != null).length : 0
          }
          desc={desc}
          reorder={(sort, desc) => setOrder({ sort, desc })}
          heading={
            <>
              <h2>{poll ? tr("完整排名") : tr("全部片目")}</h2>
              <button
                className="wall-start"
                disabled={!start}
                onClick={fromStart}
                title={tr("从头浏览当前结果")}
                aria-label={tr("从头浏览当前结果")}
              >
                <ArrowLineUp size={17} />
                <span>{tr("从头浏览")}</span>
              </button>
            </>
          }
          layout={
            <div
              className="layout-switch"
              role="group"
              aria-label={tr("片目视图")}
            >
              <button
                aria-pressed={!wall}
                aria-label={tr("列表")}
                title={tr("列表")}
                onClick={() => switchLayout("list")}
              >
                <List size={19} />
                <span>{tr("列表")}</span>
              </button>
              <button
                aria-pressed={wall}
                aria-label={tr("海报墙")}
                title={tr("海报墙")}
                onClick={() => switchLayout("wall")}
              >
                <SquaresFour size={19} />
                <span>{tr("海报墙")}</span>
              </button>
            </div>
          }
        />
      </div>
      <div ref={results} className={wall ? "poster-wall" : "catalog-list"}>
        {rows.slice(start, end).map((row) => {
          const key = filmKey(row.film);
          return (
            <CatalogueItem
              key={key}
              row={row}
              info={model.info.get(key)}
              wall={wall}
              poll={poll}
              sort={sort}
              current={wall && key === selected}
              choose={choose}
              query={query}
            />
          );
        })}
      </div>
      {!rows.length && (
        <div className="empty">
          {search && query
            ? tr("没找到匹配的影片")
            : state === "想看"
              ? tr("选中一部未看的电影，点「想看」就会留在这里。")
              : tr("这个筛选下还没有影片。")}
          <button onClick={reset}>
            {poll ? tr("清空筛选") : tr("查看全部片目")}
          </button>
        </div>
      )}
      {paged && end < rows.length && (
        <button
          className="load"
          onClick={() => setPage({ start, limit: limit + 50 })}
        >
          {tr("继续浏览")}　{end.toLocaleString("en-US")} /{" "}
          {rows.length.toLocaleString("en-US")} <CaretDown />
        </button>
      )}
      {poll && (
        <div className="poll-foot">
          <a href={poll.url} target="_blank" rel="noopener noreferrer">
            {poll.brand} · {poll.heading.join(" ")} ↗
          </a>
          <span>
            {poll.noteText
              ? tr(poll.noteText)
              : poll.brand === "TSPDT"
                ? tr("2026 年 · 第 21 版　排名与影片年份以 TSPDT 原榜为准。")
                : tr("「=」表示并列名次，排名和年份以 BFI 原榜为准。")}
            {poll.archive && (
              <a
                href={poll.archive.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                {" "}
                {tr("快照来源")} · {poll.archive.name} ↗
              </a>
            )}
          </span>
        </div>
      )}
    </section>
  );
});
