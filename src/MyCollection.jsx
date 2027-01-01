import { useText, LanguageMenu } from "./Language.jsx";
import {
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ArrowLeft,
  ArrowRight,
  ArrowsClockwise,
  ArrowUpRight,
  MagnifyingGlass,
  CaretDown,
  CaretLeft,
  CaretRight,
  X,
  Star,
} from "@phosphor-icons/react";
import { stamp } from "./collection.js";
import {
  personalArchive,
  selectArchive,
  archiveYears,
} from "./myCollection.js";
import { Panel } from "./Diary.jsx";
import { external } from "./Film.jsx";
import { Artwork } from "./Artwork.jsx";
import { doubanPoster } from "./artwork.js";
import { coverArt } from "./catalogue.js";
import { SeriesCover } from "./SeriesDetail.jsx";

const kinds = { "": "全部", film: "电影", series: "剧集", unknown: "待识别" };
const statuses = {
  "": "全部状态",
  watched: "看过",
  wish: "想看",
  watching: "在追",
};
const memberships = {
  "": "全部收录",
  listed: "已入榜",
  unlisted: "未入榜",
  multi: "多榜收录",
};
const pageSize = 48;
const number = (n) => n.toLocaleString("en-US");
export function Cover({ item, custom, fill }) {
  const tr = useText();
  const { title, poster, film, show, season } = item;
  if (show && !custom)
    return (
      <SeriesCover
        show={show}
        season={season.n}
        syncedPoster={season.poster}
        fill={fill}
      />
    );
  const douban = doubanPoster(poster);
  const art = film && coverArt(film);
  return (
    <span className="archive-print" aria-hidden="true">
      <span
        className="archive-paper"
        data-tone={Number(item.id?.slice(-2) ?? 0) % 5}
        data-edition={Number(item.id?.slice(-3) ?? 0) % 4}
      >
        <span>{item.year ?? "FRAMEBOUND"}</span>
        <b>{title}</b>
        <span>{tr(kinds[item.kind])}</span>
      </span>
      <Artwork
        kind="cover"
        local={custom ? undefined : art?.local}
        src={custom ?? art?.cover ?? douban ?? fill}
        key={[custom, art?.cover, douban, fill].join(":")}
        fallback={[art?.cover, douban, fill]}
      />
    </span>
  );
}

function Summary({ rows, demo, cloud }) {
  const tr = useText();
  const counts = { watched: 0, wish: 0, watching: 0 };
  let synced = 0;
  for (const row of rows) {
    counts[row.status]++;
    if (!row.local) synced++;
  }
  return (
    <div className="archive-summary">
      <h1>
        {tr("我的收藏")}{" "}
        <span>
          <b>{number(rows.length)}</b> {tr("条")}
        </span>
      </h1>
      <p>
        {tr("看过")} <b>{number(counts.watched)}</b> <i /> {tr("想看")}{" "}
        <b>{number(counts.wish)}</b> <i /> {tr("在追")}{" "}
        <b>{number(counts.watching)}</b>
      </p>
      <small>
        {demo ? (
          tr("示例片库")
        ) : (
          <>
            {tr("豆瓣同步")} {number(synced)} {tr("条")}
            {synced < rows.length &&
              (cloud ? tr(" · 仅帧藏 ") : tr(" · 仅本机 ")) +
                number(rows.length - synced) +
                tr(" 条")}
          </>
        )}
      </small>
    </div>
  );
}
const months = Array.from({ length: 12 }, (_, n) => [
  String(n + 1).padStart(2, "0"),
  n + 1 + " 月",
]);

function Menu({ label, value, options, change }) {
  const tr = useText();
  return (
    <label className="archive-menu">
      <span>
        {tr(options.find(([id]) => id === value)?.[1] ?? options[0][1])}
      </span>
      <CaretDown size={13} weight="bold" />
      <select
        aria-label={tr(label)}
        value={value ?? ""}
        onChange={(e) => change(e.target.value)}
      >
        {options.map(([id, text]) => (
          <option key={id} value={id}>
            {tr(text)}
          </option>
        ))}
      </select>
    </label>
  );
}

function Pages({ page, total, turn }) {
  const tr = useText();
  const last = Math.ceil(total / pageSize);
  if (last <= 1) return null;
  return (
    <div className="archive-pages">
      <button
        aria-label={tr("上一页收藏")}
        disabled={!page}
        onClick={() => turn(page - 1)}
      >
        <CaretLeft size={17} />
      </button>
      <label>
        {page + 1} / {last}
        <select
          aria-label={tr("跳到收藏页")}
          value={page}
          onChange={(e) => turn(Number(e.target.value))}
        >
          {Array.from({ length: last }, (_, i) => (
            <option value={i} key={i}>
              {tr("第 {0} 页", i + 1)}
            </option>
          ))}
        </select>
      </label>
      <button
        aria-label={tr("下一页收藏")}
        disabled={page + 1 >= last}
        onClick={() => turn(page + 1)}
      >
        <CaretRight size={17} />
      </button>
    </div>
  );
}

function YearStrip({ years, selected, choose, scoped }) {
  const tr = useText();
  const [hovered, hover] = useState("");
  const track = useRef(null);
  useLayoutEffect(() => {
    const el = track.current;
    if (!el) return;
    const current = el.querySelector('[aria-pressed="true"]');
    el.scrollLeft = current
      ? current.offsetLeft - el.clientWidth / 2
      : el.scrollWidth;
  }, [selected, years.length]);
  if (!years.length) return null;
  const max = Math.max(1, ...years.map((y) => y.count));
  const focus = years.find((y) => y.year === (hovered || selected));
  return (
    <div className="archive-years">
      <div>
        <span>{scoped ? tr("筛选结果 · 按年") : tr("每年收藏")}</span>
        <span>
          {focus
            ? tr("{0} 年 · {1} 条", focus.year, number(focus.count))
            : tr("点击年份筛选")}
        </span>
      </div>
      <div
        className="archive-track"
        ref={track}
        role="group"
        aria-label={tr("按记录年份筛选")}
      >
        {years.map(({ year, count }) => (
          <button
            key={year}
            disabled={!count && selected !== year}
            aria-pressed={selected === year}
            aria-label={tr("{0} 年 · {1} 条", year, count)}
            onMouseEnter={() => hover(year)}
            onMouseLeave={() => hover("")}
            onFocus={() => hover(year)}
            onBlur={() => hover("")}
            onClick={() => choose(selected === year ? "" : year)}
          >
            <i
              style={{
                height: count
                  ? Math.max(2, Math.round((count / max) * 46)) + "px"
                  : 0,
              }}
            />
            <span>{year}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function Choices({ label, options, value, change }) {
  const tr = useText();
  return (
    <div role="group" aria-label={tr(label)} className="archive-choices">
      {Object.entries(options).map(([id, text]) => (
        <button
          key={id}
          aria-pressed={id === (value ?? "")}
          onClick={() => change(id)}
        >
          {tr(text)}
        </button>
      ))}
    </div>
  );
}

function ArchiveCard({ item, open, Print = Cover, cloud }) {
  const tr = useText();
  const { kind, status, title, date, entries, myRating, listCount } = item;
  const detail =
    status === "watching"
      ? tr("第 {0} 集", item.season.episode)
      : entries.length > 1
        ? tr("{0} 次", entries.length)
        : "";
  return (
    <button
      className="archive-card"
      aria-haspopup="dialog"
      onClick={() => open(item.key)}
    >
      <span className="archive-art">
        <Print item={item} />
        <span className="archive-state" data-status={status}>
          {tr(statuses[status])}
          {detail && " · " + detail}
          {item.local && !detail && (cloud ? tr(" · 仅帧藏") : tr(" · 仅本机"))}
        </span>
        {myRating && (
          <span
            className="archive-stars"
            aria-label={tr("我的评分 ") + myRating + tr(" 星")}
          >
            <Star weight="fill" size={12} aria-hidden="true" />
            {myRating}
          </span>
        )}
      </span>
      <strong title={title}>{title}</strong>
      <span className="archive-caption">
        <time>{tr(stamp(date))}</time>
        <span>{tr(kinds[kind])}</span>
      </span>
      <span className="archive-listing" data-listed={listCount > 0}>
        <span title={tr(item.locations[0]?.label)}>
          {tr(item.locations[0]?.label || "未入榜")}
        </span>
        {listCount > 1 && (
          <small>
            +{listCount - 1} {tr("榜")}
          </small>
        )}
      </span>
    </button>
  );
}

export function ArchiveDetail({
  cloud,
  item,
  close,
  locate,
  saveType,
  override,
  note,
  Print = Cover,
  Picker,
  onCover,
  entryKey,
}) {
  const tr = useText();
  const { id, title, status, entries, kind, myRating } = item;
  const [failed, setFailed] = useState(false);
  const selected = useRef(null);
  useLayoutEffect(() => {
    selected.current?.scrollIntoView({ block: "nearest", behavior: "instant" });
  }, [entryKey]);
  return (
    <Panel title={title} close={close}>
      <article className="archive-detail">
        <div className="archive-profile">
          <Print item={item} />
          <div>
            <div className="archive-meta">
              {[
                tr(kinds[kind]),
                item.year,
                tr(statuses[status]),
                item.local && (cloud ? tr("仅帧藏") : tr("仅本机")),
              ]
                .filter(Boolean)
                .join(" · ")}
            </div>
            <h2>{title}</h2>
            <p>
              {item.aliases?.find((a) => a !== title) ||
                [item.show?.name, item.film?.title].find(
                  (a) => a && a !== title,
                )}
            </p>
            {myRating && (
              <span>
                {tr("我的评分 ·")} {myRating} {tr("星")}
              </span>
            )}
            {id && (
              <a
                href={"https://movie.douban.com/subject/" + id + "/"}
                {...external}
              >
                {tr("豆瓣条目")} <ArrowUpRight size={15} />
              </a>
            )}
          </div>
        </div>
        {Picker && <Picker item={item} onChange={onCover} />}
        {item.locations.length ? (
          <>
            <h3>
              {tr("收录片单")} <span>{tr("点击定位")}</span>
            </h3>
            <nav className="archive-badges" aria-label={tr("入选片单")}>
              {item.locations.map((position) => (
                <button
                  key={position.label}
                  title={position.tied ? tr("并列名次") : undefined}
                  onClick={() => locate(item, position)}
                >
                  {tr(position.label)}
                  <ArrowRight size={14} aria-hidden="true" />
                </button>
              ))}
            </nav>
          </>
        ) : (
          <p className="archive-unlisted">
            {tr("未入榜 · 暂未匹配到帧藏收录的片单。")}
          </p>
        )}
        {entries.length ? (
          <>
            <h3>
              {tr("观看记录")}{" "}
              <span>
                {entries.length} {tr("次")}
              </span>
            </h3>
            <ol>
              {entries.map((e, i) => (
                <li
                  key={e.key}
                  ref={entryKey === e.key ? selected : null}
                  aria-current={entryKey === e.key || undefined}
                >
                  <time>{tr(stamp(e.date))}</time>
                  <span>
                    {(e.repeat ?? i < entries.length - 1)
                      ? tr("重看")
                      : tr("初看")}
                  </span>
                  {note && !item.film && !item.show && e.id && note(e)}
                  {e.note && <p>{e.note}</p>}
                  {e.otherNote && (
                    <p>
                      {tr("电影页札记 ·")} {e.otherNote}
                    </p>
                  )}
                </li>
              ))}
            </ol>
          </>
        ) : (
          <p>
            {status === "wish"
              ? tr("加入想看")
              : tr("已看到第 {0} 集", item.season.episode)}{" "}
            · {tr(stamp(item.date))}
          </p>
        )}
        {id && (override || (!item.film && !item.show)) && (
          <div
            className="archive-correction"
            role="group"
            aria-label={cloud ? tr("我的分类") : tr("本机分类")}
          >
            <span>{cloud ? tr("我的分类") : tr("本机分类")}</span>
            {["film", "series"].map((value) => (
              <button
                key={value}
                aria-label={tr("设为") + tr(kinds[value])}
                aria-pressed={kind === value}
                onClick={() => setFailed(!saveType(value))}
              >
                {tr(kinds[value])}
              </button>
            ))}
            {override && (
              <button
                aria-label={tr("恢复自动识别")}
                onClick={() => setFailed(!saveType(null))}
              >
                {tr("恢复自动识别")}
              </button>
            )}
            {failed && (
              <p role="alert">
                {tr("未能保存。请重新打开记录，检查片库是否已在其他页面更新。")}
              </p>
            )}
          </div>
        )}
      </article>
    </Panel>
  );
}

export function MyCollection({
  family,
  data,
  index,
  films,
  brand,
  back,
  locate,
  view,
  saveType,
  sync,
  demo,
}) {
  const tr = useText();
  const rows = useMemo(
    () => personalArchive(data, index, films),
    [data, index, films],
  );
  const [filters, setFilters] = useState(view.current.filters ?? {});
  const [expanded, setExpanded] = useState(false);
  const [coverRevision, refreshCovers] = useState(0);
  const extra = [
    filters.membership,
    filters.year,
    filters.month,
    filters.order,
    filters.cover,
  ].filter(Boolean).length;
  const [pageIndex, setPage] = useState(view.current.page ?? 0);
  const results = useRef();
  function update(filters) {
    setFilters(filters);
    setPage(0);
  }
  useLayoutEffect(() => {
    window.scrollTo({ top: view.current.y || 0, behavior: "instant" });
  }, [view]);
  useLayoutEffect(() => {
    view.current.filters = filters;
    view.current.page = pageIndex;
    family?.saveView?.(view.current);
  }, [filters, view, pageIndex, family?.saveView]);
  const [opened, open] = useState(null);
  const current = opened && rows.find((item) => item.key === opened);
  const applied = useDeferredValue(filters);
  const matchCover = family?.coverMatch;
  const filteredRows = useMemo(
    () =>
      !matchCover || !applied.cover
        ? rows
        : rows.filter((r) => matchCover(r, applied.cover)),
    [matchCover, rows, applied.cover, coverRevision],
  );
  const visible = useMemo(
    () => selectArchive(filteredRows, applied),
    [filteredRows, applied],
  );
  const page = Math.max(
    0,
    Math.min(pageIndex, Math.ceil(visible.length / pageSize) - 1),
  );
  const fullYears = useMemo(() => archiveYears(rows), [rows]);
  const { kind, status, membership, query, month } = applied;
  const counts = useMemo(() => {
    if (
      filteredRows === rows &&
      !kind &&
      !status &&
      !membership &&
      !query &&
      !month
    )
      return fullYears;
    const subset = selectArchive(filteredRows, {
      kind,
      status,
      membership,
      query,
    });
    const byYear = new Map(
      archiveYears(subset, month).map((y) => [y.year, y.count]),
    );
    return fullYears.map(({ year }) => ({
      year,
      count: byYear.get(year) ?? 0,
    }));
  }, [rows, filteredRows, fullYears, kind, status, membership, query, month]);
  const years = counts.map(({ year }) => [year, year + " 年"]).reverse();
  function turn(value) {
    setPage(value);
    results.current.scrollIntoView({ block: "start", behavior: "instant" });
  }
  const active = Object.values(filters).some(Boolean);
  const input = useRef();
  useEffect(() => {
    function shortcuts(e) {
      if (
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        document.querySelector("dialog, [popover]:popover-open") ||
        /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)
      )
        return;
      if (e.key === "/") {
        e.preventDefault();
        input.current?.focus();
      }
      if (e.key === "Escape") back();
    }
    document.addEventListener("keydown", shortcuts);
    return () => document.removeEventListener("keydown", shortcuts);
  }, [back]);
  const choose = (key) => (value) => update({ ...filters, [key]: value });
  const pages = <Pages page={page} total={visible.length} turn={turn} />;
  return (
    <>
      <header className="solid">
        <div className="brand">
          <button aria-label={tr("帧藏 · 返回片单")} onClick={back}>
            {brand}
          </button>
        </div>
        <button className="archive-back" onClick={back}>
          <ArrowLeft size={18} />
          {family ? tr("浏览榜单") : tr("返回片单")}
        </button>
        <div className="tools">
          <LanguageMenu />
          {family ? (
            family.trigger(sync)
          ) : (
            <button aria-label={tr("同步豆瓣")} onClick={sync}>
              <ArrowsClockwise size={21} />
              {demo ? tr("我的数据") : tr("同步豆瓣")}
            </button>
          )}
        </div>
      </header>
      <section
        className="archive"
        aria-label={tr("我的收藏")}
        data-more={family ? expanded : undefined}
      >
        {family?.notice(sync)}
        <div className="archive-top">
          <Summary rows={rows} demo={demo} cloud={family?.cloud} />
          {(!family || fullYears.length > 1) && (
            <YearStrip
              years={counts}
              scoped={counts !== fullYears}
              selected={filters.year}
              choose={choose("year")}
            />
          )}
        </div>
        {!rows.length ? (
          <div className="archive-empty">
            <h2>{tr("还没有收藏")}</h2>
            <p>
              {tr(
                "从豆瓣导入「看过」和「想看」，电影、剧集和未入榜的作品都会出现在这里。",
              )}
            </p>
            <button className="primary" onClick={sync}>
              <ArrowsClockwise />
              {tr("同步豆瓣")}
            </button>
          </div>
        ) : (
          <>
            <div className="archive-filterbar">
              <Choices
                label={tr("条目类型")}
                value={filters.kind}
                options={kinds}
                change={choose("kind")}
              />
              <Choices
                label={tr("观看状态")}
                value={filters.status}
                options={statuses}
                change={choose("status")}
              />
              {family && (
                <button
                  type="button"
                  className="family-filter"
                  aria-expanded={expanded}
                  aria-controls="archive-more"
                  onClick={() => setExpanded(!expanded)}
                >
                  {tr("筛选")}
                  {extra > 0 ? " · " + extra : ""}
                  <CaretDown size={14} />
                </button>
              )}
              <label className="archive-search">
                <MagnifyingGlass size={19} />
                <input
                  ref={input}
                  type="search"
                  aria-label={tr("搜索我的收藏")}
                  placeholder={tr("片名、豆瓣编号或札记")}
                  value={filters.query ?? ""}
                  onChange={(e) => choose("query")(e.target.value)}
                />
              </label>
            </div>
            <div className="archive-filterbar secondary" id="archive-more">
              <Choices
                label={tr("榜单收录")}
                value={filters.membership}
                options={memberships}
                change={choose("membership")}
              />
              <div className="archive-menus">
                {matchCover && (
                  <Menu
                    label={tr("收藏封面")}
                    value={filters.cover}
                    options={[
                      ["", "全部封面"],
                      ["missing", "待补封面"],
                      ["chosen", "已自选"],
                    ]}
                    change={choose("cover")}
                  />
                )}
                <Menu
                  label={tr("记录年份")}
                  value={filters.year}
                  options={[["", "全部年份"], ...years]}
                  change={choose("year")}
                />
                <Menu
                  label={tr("记录月份")}
                  value={filters.month}
                  options={[["", "全部月份"], ...months]}
                  change={choose("month")}
                />
                <Menu
                  label={tr("收藏排序")}
                  value={filters.order}
                  options={[
                    ["", "最近记录"],
                    ["year", "最近上映"],
                    ["rating", "我的评分"],
                  ]}
                  change={choose("order")}
                />
              </div>
            </div>
            <div className="archive-results" ref={results}>
              <span role="status">
                {number(visible.length)} {tr("条记录")}
              </span>
              {active && (
                <button onClick={() => update({})}>
                  <X size={14} />
                  {tr("清除筛选")}
                </button>
              )}
              {pages}
            </div>
            {!visible.length && (
              <div className="archive-empty">
                <p>{tr("没有符合条件的收藏。")}</p>
              </div>
            )}
            <div className="archive-grid" aria-busy={filters !== applied}>
              {visible
                .slice(page * pageSize, (page + 1) * pageSize)
                .map((item) => (
                  <ArchiveCard
                    cloud={family?.cloud}
                    key={item.key}
                    item={item}
                    open={open}
                    Print={family?.Print}
                  />
                ))}
            </div>
            {pages && <div className="archive-end">{pages}</div>}
          </>
        )}
        {current && (
          <ArchiveDetail
            cloud={family?.cloud}
            item={current}
            Print={family?.Print}
            Picker={family?.Picker}
            onCover={() => refreshCovers((v) => v + 1)}
            note={family?.note}
            locate={locate}
            close={() => open(null)}
            override={data.subjectTypes?.[current.id]}
            saveType={(kind) => saveType(current.id, kind, data)}
          />
        )}
      </section>
    </>
  );
}
