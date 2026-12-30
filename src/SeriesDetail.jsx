import { useLayoutEffect, useRef } from "react";
import {
  ArrowUpRight,
  BookmarkSimple,
  CaretLeft,
  CaretRight,
  Check,
  Question,
  LinkSimple,
  PencilSimpleLine,
  Plus,
} from "@phosphor-icons/react";
import { stamp } from "./collection.js";
import { Artwork } from "./Artwork.jsx";
import { useFittedTitle } from "./useFittedTitle.js";
import { alternate as alternateImage, doubanPoster } from "./artwork.js";
import { external } from "./Film.jsx";
import { Player } from "./Player.jsx";
import { seriesEdition, seriesPlayerTarget } from "./players.js";
import seasonArt from "./tv-season-art.json" with { type: "json" };
import titleArt from "./tv-art.json" with { type: "json" };
import {
  badge,
  episodeInfo,
  includesSeason,
  regionName,
  seasonName,
  subjectLink,
  sourceTitle,
  scopeName,
} from "./series.js";

const image = (size, path) =>
  path && "https://image.tmdb.org/t/p/" + size + "/" + path + ".jpg";
const alternate = (show, kind) =>
  show.imdb &&
  "https://images.metahub.space/" + kind + "/medium/" + show.imdb + "/img";

export function SeriesCover({ show, season, syncedPoster, fill }) {
  const specific = season && show.ids.length > 1 && !show.whole;
  const path =
    syncedPoster || (season > 1 ? show.volumes?.[season]?.[1] : show.cover);
  const variant = seasonArt[show.id]?.[season];
  const tmdbSeason = image("w342", titleArt[show.id]?.seasons?.[season]);
  const seasonImage =
    variant &&
    "https://static.tvmaze.com/uploads/images/medium_portrait/" +
      variant +
      ".jpg";
  const cover = doubanPoster(path);
  const jpeg = alternateImage(cover, "cover");
  const edition = seriesEdition(show, season);
  const general = image("w342", edition.poster);
  const backup = alternate(edition, "poster");
  // Some Japanese subjects use a landscape publicity still even on Douban's
  // portrait endpoint. Prefer the checked poster, but keep exact season art.
  const preferPoster = !specific && show.ct === "JP" && general;
  return (
    <span className="tv-cover">
      <span className="tv-paper" aria-hidden="true">
        {specific ? seasonName(show, season) : show.cn}
      </span>
      <Artwork
        key={[show.id, season, path, fill].join(":")}
        kind="cover"
        local={
          preferPoster
            ? undefined
            : specific && !syncedPoster
              ? seasonImage
              : cover
        }
        src={specific ? tmdbSeason : general}
        fallback={
          specific
            ? [seasonImage, cover, jpeg, fill, general, backup]
            : [cover, jpeg, fill, backup]
        }
      />
    </span>
  );
}

function SeriesTitle({ show }) {
  const jpKr = ["JP", "KR"].includes(show.ct);
  const primary = jpKr ? show.cn : show.name;
  const titleRef = useFittedTitle(primary);
  const secondary = jpKr ? show.native || show.name : show.cn;
  const large = primary.length > (jpKr ? 9 : 27);
  const [lang, logo] = titleArt[show.id]?.logo ?? [];
  return (
    <>
      <h1
        className={[
          jpKr ? "native" : "",
          large ? "long" : "",
          logo ? "tv-lettering" : "",
        ].join(" ")}
        aria-live="polite"
      >
        <span ref={titleRef}>{primary}</span>
        {logo && (
          <Artwork
            kind="logo"
            key={logo}
            src={"https://image.tmdb.org/t/p/w500/" + logo + ".png"}
          />
        )}
      </h1>
      <div
        className="tv-second"
        title={secondary === primary ? primary : primary + " · " + secondary}
      >
        {lang && (
          <span className="tv-transcription" aria-hidden="true">
            {primary}
            {secondary !== primary ? " · " : ""}
          </span>
        )}
        {secondary !== primary && secondary}
      </div>
    </>
  );
}

function SeasonStrip({ show, state, season, select }) {
  const strip = useRef();
  const crowded = show.ids.length > 7;
  useLayoutEffect(() => {
    const node = strip.current,
      target = node.querySelector('[aria-pressed="true"]');
    const center = () => {
      node.scrollLeft =
        target.offsetLeft - (node.clientWidth - target.clientWidth) / 2;
    };
    center();
    const observer = new ResizeObserver(center);
    observer.observe(node);
    return () => observer.disconnect();
  }, [show, season]);
  function move(direction) {
    const n = season + direction;
    if (n < 1 || n > show.ids.length) return;
    select(n);
    strip.current.children[n - 1].focus({ preventScroll: true });
  }
  return (
    <div className="tv-volume-row">
      {crowded && (
        <button
          aria-label="上一季"
          disabled={season === 1}
          onClick={() => move(-1)}
        >
          <CaretLeft />
        </button>
      )}
      <div
        ref={strip}
        className="tv-volumes"
        role="group"
        aria-label="选择收录季"
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
            e.preventDefault();
            e.stopPropagation();
            move(e.key === "ArrowLeft" ? -1 : 1);
          }
        }}
      >
        {state.seasons.map((s) => {
          const era = show.eras?.findLast(([start]) => start <= s.n);
          const position = era ? s.n - era[0] + 1 : s.n;
          const label =
            seasonName(show, s.n) +
            " · " +
            (s.suggested
              ? "有匹配建议"
              : s.seen
                ? "已看 " + stamp(s.date)
                : s.episode
                  ? "看到第 " + s.episode + " 集"
                  : s.wish
                    ? "想看"
                    : s.unresolved
                      ? "豆瓣待核对"
                      : "暂无记录");
          return (
            <button
              key={s.n}
              title={label}
              aria-label={label}
              aria-pressed={s.n === season}
              data-suggested={s.suggested || undefined}
              className={s.seen ? "watched" : s.episode ? "watching" : ""}
              onClick={() => select(s.n)}
            >
              <span>{show.whole ? "全" : era?.[1] || "S"}</span>
              <b>{show.whole ? "剧" : String(position).padStart(2, "0")}</b>
              {s.seen ? (
                <Check size={13} weight="bold" />
              ) : s.episode ? (
                <span className="tv-episode-mark">E{s.episode}</span>
              ) : s.wish ? (
                <BookmarkSimple size={12} weight="fill" />
              ) : s.unresolved || s.suggested ? (
                <Question size={14} weight="bold" />
              ) : (
                <i />
              )}
            </button>
          );
        })}
      </div>
      {crowded && (
        <button
          aria-label="下一季"
          disabled={season === show.ids.length}
          onClick={() => move(1)}
        >
          <CaretRight />
        </button>
      )}
    </div>
  );
}

export function SeriesDetail({
  cloud,
  row,
  state,
  season,
  select,
  locate,
  edit,
  track,
  match,
  step,
  index,
  total,
}) {
  const { show, source } = row;
  const edition = seriesEdition(show, season);
  const selected = state.seasons[season - 1];
  const linked = !!selected.id;
  const { total: episodes, next, split } = episodeInfo(show, selected);
  const caption = seasonName(show, season);
  const exact = source?.episode && (source.season === season || show.whole);
  const within = source && includesSeason(show, source, season);
  const appearances = source
    ? [source, ...show.sources.filter((item) => item !== source)]
    : show.sources;
  return (
    <section className="tv-feature" aria-label="所选剧集">
      <div className="tv-back" key={edition.back || show.id} aria-hidden="true">
        <div className="tv-fallback">
          <SeriesCover
            show={edition}
            season={edition === show ? undefined : season}
          />
        </div>
        <Artwork
          kind="backdrop"
          src={image("w1280", edition.back) || alternate(edition, "background")}
        />
      </div>
      <div className="tv-feature-copy" key={row.key}>
        <div className="tv-meta">
          <b>{regionName(show)}</b>
          <span>{edition.year} 首播</span>
          {source && !within ? (
            <span>入选的是 {scopeName(show, source)}</span>
          ) : (
            show.genre && <span>{show.genre}</span>
          )}
        </div>
        <SeriesTitle show={edition} />
        <div className="tv-badges">
          {appearances.map((item) => (
            <button
              key={item.list + ":" + item.rank}
              aria-pressed={!!within && source === item}
              title={"在榜单中定位 · " + sourceTitle(show, item)}
              onClick={() =>
                locate(
                  show,
                  item,
                  includesSeason(show, item, season) ? season : undefined,
                )
              }
            >
              {badge(show, item)}
            </button>
          ))}
        </div>
      </div>
      <div className="tv-detail-foot">
        <div className="tv-season">
          <SeasonStrip
            show={show}
            state={state}
            season={season}
            select={select}
          />
          <div className="tv-log">
            <div className="tv-season-title">
              <strong>{exact ? scopeName(show, source) : caption}</strong>
              {show.volumes?.[season]?.[0] > 0 && (
                <span>{show.volumes[season][0]}</span>
              )}
              {show.ids.length > 1 && (
                <span>
                  已看 {state.seen} / {show.ids.length} 季
                </span>
              )}
            </div>
            <div className="tv-status">
              {selected.seen ? (
                <>
                  <Check size={16} weight="bold" />
                  {show.whole ? "整剧记录" : exact ? "已看本季" : "已看"} ·{" "}
                  {stamp(selected.latest)}
                  {selected.entries.length > 1 &&
                    " · " + selected.entries.length + " 次"}
                </>
              ) : selected.episode ? (
                <button
                  onClick={track}
                  title={cloud ? "调整追剧进度" : "调整本机进度"}
                >
                  看到 {selected.episode}
                  {episodes ? " / " + episodes : ""} 集{" "}
                  <PencilSimpleLine size={15} />
                </button>
              ) : selected.wish ? (
                <>
                  <BookmarkSimple weight="fill" size={15} />
                  豆瓣想看
                </>
              ) : linked ? (
                "暂无观看记录"
              ) : (
                "豆瓣待核对"
              )}
            </div>
          </div>
        </div>
        <div className="tv-actions">
          {!selected.seen && !selected.episode && (
            <button onClick={track}>记进度</button>
          )}
          <button onClick={() => edit({ show, record: selected })}>
            {selected.seen ? (
              <PencilSimpleLine size={18} />
            ) : (
              <Plus size={17} />
            )}
            {selected.seen
              ? show.whole
                ? "观剧札记"
                : "本季札记"
              : selected.episode
                ? "看完补记"
                : cloud
                  ? "补记看过"
                  : "本机补记"}
          </button>
          <a href={subjectLink(show, season, selected.id)} {...external}>
            {linked ? "豆瓣条目" : "豆瓣搜索"} <ArrowUpRight size={16} />
          </a>
          <button
            className={"tv-bind" + (selected.suggested ? " suggested" : "")}
            aria-label="核对本季豆瓣关联"
            title="核对本季豆瓣关联"
            onClick={match}
          >
            <LinkSimple size={18} />
            {selected.custom
              ? "已调整"
              : selected.suggested
                ? "核对建议"
                : linked
                  ? "纠错"
                  : "关联"}
          </button>
          <Player
            key={row.key + ":" + season + ":" + selected.episode}
            film={seriesPlayerTarget(
              show,
              season,
              exact ? source.episode : split ? null : next,
            )}
          />
        </div>
      </div>
      {selected.entries[0]?.note && (
        <button
          className="tv-note"
          onClick={() => edit({ show, record: selected })}
        >
          <span>{selected.entries[0].note}</span>
        </button>
      )}
      <div className="tv-skip">
        <button
          onClick={() => step(-1)}
          disabled={!index}
          aria-label="上一部剧"
        >
          <CaretLeft />
        </button>
        <span>
          浏览 {index + 1} <i>/</i> {total}
        </span>
        <button
          onClick={() => step(1)}
          disabled={index + 1 >= total}
          aria-label="下一部剧"
        >
          <CaretRight />
        </button>
      </div>
    </section>
  );
}
