import { useText, useLocale } from "./Language.jsx";
import {
  useState,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
} from "react";
import {
  ArrowRight,
  ArrowUpRight,
  BookmarkSimple,
  CaretLeft,
  CaretRight,
  Check,
  Plus,
  Triangle,
  Waveform,
  Quotes,
  Palette,
  Cube,
} from "@phosphor-icons/react";
import {
  adjacentSpine,
  filmKey,
  rankLabel,
  rankNumber,
  rangeLabel,
  shelfGroup,
  label,
  memberViewing,
  pad,
  rangeSelection,
  stamp,
} from "./collection.js";
import { Sleeve } from "./Sleeve.jsx";
import { LastFilmMenu, slipText } from "./LastFilmMenu.jsx";
import { useShelfTurn } from "./useShelfTurn.js";
import { useFittedTitle } from "./useFittedTitle.js";
import { edition } from "./editions.js";
import { backdrop, titleLogo } from "./artwork.js";
import { Artwork } from "./Artwork.jsx";
import { Player } from "./Player.jsx";
import { Synopsis } from "./Synopsis.jsx";

export const categories = {
  一句话: Quotes,
  颜色: Palette,
  声音: Waveform,
  一件东西: Cube,
};
export function Memory({ entry }) {
  const Icon = categories[entry.type] || Quotes;
  return (
    <span className="memory">
      <Icon size={30} weight="light" />
      <span>{entry.note}</span>
    </span>
  );
}

export const external = { target: "_blank", rel: "noopener noreferrer" };
export function Links({ film }) {
  const tr = useText();
  const search =
    film.parentSpine === 100
      ? "Beastie Boys: " + film.title.replaceAll("’", "'")
      : film.poll && (film.zh || film.title);
  return (
    <div className="links">
      {film.poll && (
        <a href={film.poll.url} {...external}>
          {film.poll.brand} {film.poll.slug ? tr("详情") : tr("榜单")}{" "}
          <ArrowUpRight />
        </a>
      )}
      {film.url && (
        <a href={film.url} {...external}>
          {tr("Criterion 详情")} <ArrowUpRight />
        </a>
      )}
      {film.douban && (
        <a
          href={"https://movie.douban.com/subject/" + film.douban + "/"}
          {...external}
        >
          {tr("豆瓣条目")} <ArrowUpRight />
        </a>
      )}
      {film.doubanParts?.map((id, i) => (
        <a
          key={id}
          href={"https://movie.douban.com/subject/" + id + "/"}
          {...external}
        >
          {tr("豆瓣·")}
          {i === 0 ? tr("上部") : tr("下部")} <ArrowUpRight />
        </a>
      ))}
      {film.doubanRelated && (
        <a
          href={
            "https://movie.douban.com/subject/" + film.doubanRelated.id + "/"
          }
          title={tr("仅供查阅，其他版本不参与本片同步")}
          {...external}
        >
          {tr("豆瓣·")}
          {tr(film.doubanRelated.label)} <ArrowUpRight />
        </a>
      )}
      {!film.douban && !film.doubanParts && !film.doubanRelated && search && (
        <a
          href={
            "https://search.douban.com/movie/subject_search?search_text=" +
            encodeURIComponent(search) +
            "&cat=1002"
          }
          title={tr("未确认可用的独立条目，仅搜索，不参与同步")}
          {...external}
        >
          {tr("去豆瓣搜索")} <ArrowUpRight />
        </a>
      )}
    </div>
  );
}

// Hero keys this subtree by spine: a late load never replaces a newer title.
function Heading({ film, directorLink }) {
  const tr = useText();
  const logo = titleLogo(film);
  const [ready, setReady] = useState(false);
  // Set the language before the image arrives. A slow or missing logo
  // should not swap the title and subtitle as the reader is looking at them.
  const chinese = logo?.language === "zh";
  const title = chinese ? film.zh : film.title;
  const subtitle = chinese ? film.title : film.zh;
  const titleRef = useFittedTitle(title);
  return (
    <>
      <h1
        title={title}
        lang={chinese ? "zh" : "en"}
        className={ready ? "art-title" : undefined}
      >
        <span ref={titleRef}>{title}</span>
        {logo && (
          <img
            alt=""
            className="title-logo"
            src={logo.src}
            srcSet={logo.srcSet}
            referrerPolicy="no-referrer"
            decoding="async"
            onError={() => setReady(false)}
            onLoad={({ currentTarget: image }) => {
              const ratio = image.naturalWidth / image.naturalHeight;
              setReady(
                ratio >= 0.95 && ratio <= 9 && image.naturalWidth >= 300,
              );
            }}
          />
        )}
      </h1>
      <div className="film-meta">
        {ready && logo?.alternateTitle && (
          <strong lang="zh" aria-hidden="true">
            {film.zh}
          </strong>
        )}
        {subtitle && (
          <strong title={subtitle} lang={chinese ? "en" : "zh"}>
            {subtitle}
          </strong>
        )}
        <span className="byline">
          <span title={film.director}>{directorLink ?? film.director}</span>
          {film.year && (
            <span>{film.poll?.yearLabel ?? film.poll?.year ?? film.year}</span>
          )}
          {film.poll?.cut && <span>{tr(film.poll.cut)}</span>}
        </span>
      </div>
    </>
  );
}

export function Hero({
  film,
  directorLink,
  poll,
  collection,
  subject,
  readSynopsis,
  entries,
  rewatchSlip,
  wished,
  marking,
  onWish,
  open,
}) {
  const tr = useText();
  const n = filmKey(film),
    last = entries[0];
  const image = film.poll?.still ?? backdrop(film);
  const { color, ink } = edition(film);
  const viewed = film.program?.filter((m) =>
    memberViewing(m, collection),
  ).length;
  const addWish = useLocale() === "en" ? tr("加入想看") : tr("想看");
  const programLink = film.program && (
    <button className="program-link" onClick={() => open("film")}>
      {viewed
        ? tr("查看片单 · 已看 ") +
          viewed +
          "/" +
          film.program.length +
          tr(" 部")
        : tr("查看收录的 ") + film.program.length + tr(" 部作品")}{" "}
      <ArrowRight size={18} />
    </button>
  );
  return (
    <>
      <div
        className="backdrop"
        key={n}
        aria-hidden="true"
        style={{ "--paper-tone": color, "--print": ink }}
      >
        <span className="plate-number">
          {poll ? rankNumber(film.poll) : pad(n)}
        </span>
        {image && <Artwork key={image} src={image} kind="backdrop" />}
      </div>
      <section className="feature" aria-label={tr("当前影片")} key={"film" + n}>
        <div className="eyebrow">
          {poll ? (
            <>
              <a
                className="poll-credit"
                href={poll.url}
                {...external}
                title={
                  (poll.brand === "TSPDT"
                    ? "They Shoot Pictures, Don't They? · "
                    : "") + poll.heading.join(" ")
                }
                aria-label={poll.label + " " + tr(poll.name) + tr(" · 原榜")}
              >
                <b lang="en">
                  {poll.brand === "BFI" ? "Sight and Sound" : poll.brand}
                </b>
                {tr(poll.name)} <ArrowUpRight size={15} />
              </a>
              <span>{tr(rankLabel(film.poll))}</span>
            </>
          ) : (
            "SPINE #" + pad(n)
          )}
        </div>
        <Heading film={film} directorLink={directorLink} />
        {subject && (
          <Synopsis
            key={subject}
            id={subject}
            active={readSynopsis}
            open={open}
          />
        )}
        {last ? (
          <>
            <div className="viewing-meta">
              {last.note ? (
                <button
                  className="memory-link"
                  title={last.note}
                  onClick={() => open("film")}
                >
                  <Memory entry={last} />
                </button>
              ) : (
                <button className="add-note" onClick={() => open("note", last)}>
                  {tr("写一则观影札记")} <ArrowRight />
                </button>
              )}
              <div className="watch-stats">
                {programLink || (
                  <span>
                    {tr("上次观看")}　{tr(stamp(last.date))}
                  </span>
                )}
                <button
                  className="underline"
                  onClick={() => open("film")}
                  title={
                    rewatchSlip ? tr("重看夹笺：") + rewatchSlip : undefined
                  }
                >
                  {rewatchSlip && (
                    <BookmarkSimple
                      className="slip-mark"
                      weight="fill"
                      size={16}
                      aria-label={tr("有重看夹笺")}
                    />
                  )}
                  {tr("看过 {0} 次", entries.length)} <ArrowRight size={19} />
                </button>
              </div>
            </div>
            <div className="actions">
              <button className="outline" onClick={() => open("record")}>
                <Plus />
                {tr("记重看")}
              </button>
              <Player film={film} />
            </div>
          </>
        ) : (
          <>
            <div className="unseen-meta">
              {programLink || tr("还没看过")}
              {poll ? (
                <button className="underline" onClick={() => open("film")}>
                  {tr("影片与记录")} <ArrowRight size={18} />
                </button>
              ) : (
                <Links film={film} />
              )}
            </div>
            <div className="actions">
              <button className="outline" onClick={() => open("record")}>
                <Plus />
                {film.program ? tr("记整套看过") : tr("记看过")}
              </button>
              <button
                className={"wish" + (wished ? " accent" : "")}
                disabled={marking}
                onClick={onWish}
                aria-pressed={wished}
              >
                {wished ? <Check /> : <BookmarkSimple />}
                {wished ? tr("已想看") : addWish}
              </button>
              <Player film={film} />
            </div>
          </>
        )}
      </section>
    </>
  );
}

export function Atlas({
  catalog,
  slips,
  openPlanFilm,
  history,
  selected,
  onStep,
  select,
  keyboardEnabled,
  pulled,
  pull,
  profile,
  openData,
}) {
  const tr = useText();
  const [hover, setHover] = useState(null);
  const [picker, setPicker] = useState(false);
  const rangeMenu = useRef(null);
  const rangeTrigger = useRef(null);
  const rail = useRef(null);
  const pendingPull = useRef(null);
  const progressMenu = useRef(null);
  const remembered = useRef(new Map());
  const keyTarget = useRef(null);
  const lastStep = useRef(0);
  const ranked = !!catalog[0].poll;
  const rangeFor = (key) => shelfGroup(catalog.find((f) => filmKey(f) === key));
  const range = rangeFor(selected);
  const { frame, number, turn, settle } = useShelfTurn(range, select, rangeFor);
  const count = history.size,
    total = catalog.length;
  const last = catalog.at(-1).poll?.rank ?? catalog.at(-1).spine;
  const finalRange = shelfGroup(catalog.at(-1));
  // finalRange is zero-based. Ten 50-film groups already need two
  // columns to fit above the shelf on a laptop.
  const extended = ranked && finalRange >= 9;
  const hasTies = ranked && catalog.some((f) => f.poll.tied);
  useLayoutEffect(() => {
    const menu = rangeMenu.current;
    if (!picker || !menu || menu.scrollHeight <= menu.clientHeight) return;
    const current = menu.querySelector("[aria-current]");
    if (current)
      menu.scrollTop =
        current.offsetTop - (menu.clientHeight - current.offsetHeight) / 2;
  }, [picker, range]);
  function navigateRanges(e) {
    if (!picker || e.metaKey || e.altKey || e.ctrlKey || e.shiftKey) return;
    if (e.key === "Escape") {
      e.stopPropagation();
      setPicker(false);
      rangeTrigger.current?.focus({ preventScroll: true });
      return;
    }
    if (!extended) return;
    const options = [...rangeMenu.current.children];
    const current = options.indexOf(e.target);
    const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -2, ArrowDown: 2 };
    let next;
    if (e.key === "Home") next = 0;
    else if (e.key === "End") next = finalRange;
    else if (Object.hasOwn(delta, e.key))
      next = current === -1 ? range : current + delta[e.key];
    else return;
    e.preventDefault();
    options[next]?.focus();
  }
  const start = range * 100 + 1,
    end = Math.min(start + 99, last);
  const films = catalog.filter((f) => shelfGroup(f) === range);
  const preview =
    films.find((f) => filmKey(f) === hover) ??
    films.find((f) => filmKey(f) === selected);
  const latest = history.get(filmKey(preview))?.[0];
  const bySlot = useMemo(() => {
    const slots = new Map();
    for (const group of slips) {
      for (const item of group.remaining) {
        if (item.upcoming) continue;
        const key = item.film.poll ? filmKey(item.film) : item.spine;
        if (!slots.has(key)) slots.set(key, { items: [], groups: [] });
        const slot = slots.get(key);
        if (!slot.items.some((s) => filmKey(s.film) === filmKey(item.film)))
          slot.items.push(item);
        if (!slot.groups.includes(group)) {
          // A box may also be part of a director's run. Show the box's
          // fraction on its own spine, without reordering the plan menu.
          if (group.kind === "set" && group.spine === key)
            slot.groups.unshift(group);
          else slot.groups.push(group);
        }
      }
    }
    return slots;
  }, [slips]);
  const hints = bySlot.get(filmKey(preview));
  const previewTitle = label(
    hints?.items.length === 1 ? hints.items[0].film : preview,
  );
  function openPlanItem(item) {
    settle();
    setHover(null);
    openPlanFilm(item);
  }
  function pickSlip(item) {
    const { film, spine } = item;
    if (film.poll || film.memberKey) return openPlanItem(item);
    settle();
    setHover(null);
    if (selected === spine) {
      const slot = rail.current.querySelector(".current");
      slot.focus({ preventScroll: true });
      if (!pulled) pull(spine, slot);
      return;
    }
    pendingPull.current = spine;
    select(spine);
  }
  const step = useEffectEvent((e) => {
    const direction =
      e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    const edge = e.key === "Home" || e.key === "End";
    if (!direction && !(edge && rail.current.contains(e.target))) return;
    if (
      !keyboardEnabled ||
      picker ||
      e.defaultPrevented ||
      e.isComposing ||
      e.metaKey ||
      e.ctrlKey ||
      e.altKey ||
      e.shiftKey ||
      e.target.isContentEditable ||
      e.target.closest?.("input, textarea, select, .catalog-anchor, dialog") ||
      document.querySelector("[popover]:popover-open")
    )
      return;
    e.preventDefault();
    // Throttle held keys only: individual taps should never be dropped.
    if (e.repeat && e.timeStamp - lastStep.current < 150) return;
    const next = edge
      ? filmKey(films.at(e.key === "Home" ? 0 : -1))
      : adjacentSpine(catalog, selected, direction);
    if (next == null || next === selected) return;
    lastStep.current = e.timeStamp;
    keyTarget.current = next;
    onStep({ key: next });
    turn(next);
  });
  useEffect(() => {
    document.addEventListener("keydown", step);
    return () => document.removeEventListener("keydown", step);
  }, []);
  useLayoutEffect(() => {
    const strip = rail.current;
    const port = strip.parentElement;
    const reveal = () => {
      const bar = strip.querySelector(".current");
      if (!bar) return;
      const bounds = port.getBoundingClientRect();
      const box = bar.getBoundingClientRect();
      // A tap on a visible spine must not move the next target under the pointer.
      if (box.left < bounds.left - 0.5 || box.right > bounds.right + 0.5) {
        port.scrollLeft +=
          box.left - bounds.left + (box.width - bounds.width) / 2;
      }
    };
    const observer = new ResizeObserver(reveal);
    observer.observe(port);
    reveal();
    return () => observer.disconnect();
  }, [range, selected]);
  useLayoutEffect(() => {
    remembered.current.set(rangeFor(selected), selected);
    setHover(null);
    // The next button may not exist until the new shelf has mounted.
    if (keyTarget.current === selected)
      rail.current.querySelector(".current")?.focus({ preventScroll: true });
    keyTarget.current = null;
    // A slip can point to another hundred. Pull from the new physical slot
    // only after it is mounted and the scrolling rail has revealed it.
    if (pendingPull.current === selected) {
      pendingPull.current = null;
      const slot = rail.current.querySelector(".current");
      slot.focus({ preventScroll: true });
      pull(selected, slot);
    }
  }, [selected, range]);
  const change = (n) => {
    const target = rangeSelection(
      catalog,
      history,
      n,
      remembered.current.get(n),
    );
    if (target != null) {
      onStep({ key: target, range: true });
      turn(target);
    }
    setPicker(false);
    setHover(null);
  };
  return (
    <>
      {ranked && (
        <div className="poll-actions">
          {[-1, 1].map((direction) => {
            const next = adjacentSpine(catalog, selected, direction);
            return (
              <button
                key={direction}
                disabled={next == null}
                aria-label={direction < 0 ? tr("上一部影片") : tr("下一部影片")}
                onClick={() => {
                  onStep({ key: next });
                  turn(next);
                }}
              >
                {direction < 0 ? <CaretLeft /> : <CaretRight />}
              </button>
            );
          })}
        </div>
      )}
      <section
        className="atlas"
        aria-label={tr("我的覆盖")}
        data-slips={slips.length || (ranked ? "empty" : undefined)}
      >
        <div className="coverage-bar">
          <div className="coverage">
            <span>{tr("我的覆盖")}</span>
            <strong>{count.toLocaleString("en-US")}</strong>
            <span
              className="total"
              title={
                ranked
                  ? tr("每部上榜作品只计一次") +
                    (hasTies ? tr("，含并列名次") : "")
                  : tr("按独立编号计算，包含套装及已公布的预告")
              }
            >
              / {total.toLocaleString("en-US")} {tr("部")}
            </span>
            <span className="percent">
              {((count / total) * 100).toFixed(1)}%
            </span>
            <button
              className={"source" + (profile === "demo" ? "" : " active")}
              title={tr("查看数据来源与导入记录")}
              onClick={openData}
            >
              {profile === "demo"
                ? tr("示例数据")
                : profile === "personal"
                  ? tr("我的数据")
                  : tr("同步豆瓣")}
            </button>
          </div>
          <div className="legend">
            <span>{tr("已看")}</span>
            <span>{tr("未看")}</span>
            {(ranked || slips.length > 0) && (
              <LastFilmMenu
                ref={progressMenu}
                catalog={catalog}
                groups={slips}
                pick={openPlanItem}
              />
            )}
          </div>
          <div
            className="ranges"
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget)) setPicker(false);
            }}
            onKeyDown={navigateRanges}
          >
            <button
              aria-label={ranked ? tr("上一排名区间") : tr("上一百部")}
              disabled={!range}
              onClick={() => change(range - 1)}
            >
              <CaretLeft />
            </button>
            <button
              ref={rangeTrigger}
              className="range-choose"
              title={
                ranked
                  ? tr("每 50 名一组") +
                    (hasTies ? tr("，并列作品在同一组") : "")
                  : undefined
              }
              aria-expanded={picker}
              onClick={() => setPicker(!picker)}
            >
              <span className="range-window" ref={number}>
                <span>{tr(rangeLabel(range, last, ranked))}</span>
              </span>
            </button>
            <button
              aria-label={ranked ? tr("下一排名区间") : tr("下一百部")}
              disabled={range === finalRange}
              onClick={() => change(range + 1)}
            >
              <CaretRight />
            </button>
            {picker && (
              <div
                ref={rangeMenu}
                className="range-menu"
                data-extended={extended || undefined}
              >
                {Array.from({ length: finalRange + 1 }, (_, i) => (
                  <button
                    key={i}
                    className={i === range ? "accent" : ""}
                    aria-current={i === range ? "true" : undefined}
                    onClick={() => {
                      change(i);
                      rangeTrigger.current?.focus({ preventScroll: true });
                    }}
                  >
                    {tr(rangeLabel(i, last, ranked))}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
        <div className="rail-window" ref={frame}>
          <div className="rail-port">
            <div
              className="rail"
              style={ranked ? { "--slots": films.length } : undefined}
              ref={rail}
              role="group"
              aria-label={
                (ranked ? tr("按榜单排名浏览") : tr("按编号浏览")) +
                tr("，左右方向键切换影片，回车抽取或收回，Esc 收回")
              }
              aria-keyshortcuts="ArrowLeft ArrowRight Home End"
              onMouseLeave={() => setHover(null)}
            >
              {films.map((f, i) => {
                const n = filmKey(f),
                  seen = history.has(n),
                  active = selected === n,
                  peek = hover === n;
                const markers = bySlot.get(n);
                const progress = markers?.groups.find(
                  (r) => r.kind === "set" && r.spine === n,
                );
                const status = progress
                  ? tr(" 套内已看 ") + progress.watched + "/" + progress.total
                  : seen
                    ? tr(" 已看")
                    : markers && f.program
                      ? tr(" 套内有未看影片")
                      : tr(" 未看");
                const slot = (
                  <button
                    key={n}
                    className={[
                      "spine",
                      seen ? "seen" : "",
                      active ? "current" : "",
                      active && pulled ? "pulled" : "",
                      peek ? "peek" : "",
                    ].join(" ")}
                    onPointerMove={(e) => {
                      if (e.pointerType !== "touch") setHover(n);
                    }}
                    onFocus={(e) => {
                      if (
                        !keyTarget.current &&
                        e.target.matches(":focus-visible")
                      ) {
                        setHover(n);
                        e.target.scrollIntoView({
                          block: "nearest",
                          inline: "nearest",
                        });
                      }
                    }}
                    onBlur={() => setHover(null)}
                    tabIndex={active ? 0 : -1}
                    aria-label={
                      (ranked ? tr(rankLabel(f.poll)) : "#" + pad(n)) +
                      " " +
                      label(f) +
                      status +
                      (markers ? tr("，") + slipText(markers, tr) : "")
                    }
                    aria-pressed={active}
                    aria-expanded={active && pulled}
                    onClick={(e) => {
                      settle();
                      setHover(null);
                      pull(n, e.currentTarget);
                    }}
                  >
                    <Sleeve film={f} />
                    {active ? (
                      <span className="indicator" aria-hidden="true">
                        <Triangle weight="fill" size={11} />
                      </span>
                    ) : (
                        ranked
                          ? !i ||
                            i === films.length - 1 ||
                            (f.poll.rank % 10 === 0 &&
                              films[i - 1]?.poll.rank !== f.poll.rank)
                          : n === start || n === end || n % 10 === 0
                      ) ? (
                      <span className="rail-tick" aria-hidden="true" />
                    ) : null}
                  </button>
                );
                return (
                  <div className="slip-slot" key={n}>
                    {slot}
                    {markers && (
                      <button
                        className="slip-tab"
                        aria-label={slipText(markers, tr)}
                        onFocus={() => setHover(n)}
                        onBlur={() => setHover(null)}
                        onPointerEnter={(e) => {
                          if (e.pointerType !== "touch") setHover(n);
                        }}
                        onClick={(e) =>
                          markers.items.length === 1
                            ? pickSlip(markers.items[0])
                            : progressMenu.current.showBox(
                                f,
                                markers.items,
                                e.currentTarget,
                              )
                        }
                      >
                        <i className="slip-paper" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
        <div className="rail-scale">
          <span aria-hidden="true">
            {ranked ? rankNumber(films[0].poll) : pad(start)}
          </span>
          <div className="rail-preview">
            <b>
              {ranked ? tr(rankLabel(preview.poll)) : "#" + pad(preview.spine)}
            </b>
            <span className="rail-title" title={previewTitle}>
              {previewTitle}
            </span>
            {hints ? (
              <span className="rail-date last-hint" title={slipText(hints, tr)}>
                {hints.items.length > 1 &&
                hints.groups[0].spine === preview.spine
                  ? tr("套内可选 ") + hints.items.length + tr(" 部")
                  : hints.groups[0].label}
                {tr(" · 已看 ") +
                  hints.groups[0].watched +
                  "/" +
                  hints.groups[0].total}
              </span>
            ) : (
              <span className="rail-date">
                {latest ? tr("上次观看 ") + tr(stamp(latest.date)) : tr("未看")}
              </span>
            )}
          </div>
          <span aria-hidden="true">
            {ranked ? rankNumber(films.at(-1).poll) : pad(end)}
          </span>
        </div>
      </section>
    </>
  );
}
