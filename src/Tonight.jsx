import { useText } from "./Language.jsx";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  DiceFive,
  MoonStars,
  FilmStrip,
} from "@phosphor-icons/react";
import { day, editionLabel, filmKey, label } from "./collection.js";
import { backdrop } from "./artwork.js";
import { coverArt, metadata } from "./catalogue.js";
import { Artwork } from "./Artwork.jsx";
import { Thumbnail } from "./Thumbnail.jsx";
import { candidates, showtime, shuffle, tonightPool } from "./tonight.js";
import "./tonight.css";

const scopes = { all: "全部未看", wishes: "我的想看", plan: "补完计划" };
const limits = [0, 90, 120, 150];

export function Tonight({ index, currentKey, collection, plans, pick }) {
  const tr = useText();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setTimeout(
      () => setNow(new Date()),
      60000 - (now.getTime() % 60000),
    );
    return () => clearTimeout(timer);
  }, [now]);
  const today = day(now);
  const pool = useMemo(
    () => shuffle(tonightPool(index, collection, plans, today), currentKey),
    [index, collection, plans, today, currentKey],
  );
  const [scope, setScope] = useState("all");
  const [limit, setLimit] = useState(0);
  const [position, setPosition] = useState(0);
  const options = candidates(pool, scope, limit);
  const item = options.length ? options[position % options.length] : null;
  const timeTooShort =
    !item && limit > 0 && candidates(pool, scope, 0).length > 0;
  const source = index.poll
    ? index.poll.label + " · " + index.poll.name
    : "Criterion Collection";
  return (
    <div className="tonight">
      <div className="tonight-heading">
        <MoonStars size={23} aria-hidden="true" />
        {tr("今晚看什么")}
        <span>{tr(source)}</span>
      </div>
      <div className="tonight-filters">
        <div role="group" aria-label={tr("选片范围")}>
          <span>{tr("选片范围")}</span>
          {Object.entries(scopes).map(([value, text]) => (
            <button
              key={value}
              aria-pressed={scope === value}
              onClick={() => {
                if (scope !== value) {
                  setScope(value);
                  setPosition(0);
                }
              }}
            >
              {tr(text)}
            </button>
          ))}
        </div>
        <div role="group" aria-label={tr("最长片长")}>
          <span>{tr("片长上限")}</span>
          {limits.map((value) => (
            <button
              key={value}
              aria-pressed={limit === value}
              onClick={() => {
                if (limit !== value) {
                  setLimit(value);
                  setPosition(0);
                }
              }}
            >
              {value ? value + tr(" 分钟") : tr("不限")}
            </button>
          ))}
        </div>
      </div>
      <div aria-live="polite" aria-atomic="true">
        {item ? (
          <Screening key={filmKey(item.film)} item={item} now={now} />
        ) : (
          <div className="tonight-empty">
            <FilmStrip size={42} aria-hidden="true" />
            <strong>
              {!pool.length
                ? tr("这份片单暂时没有可选的未看影片")
                : timeTooShort
                  ? tr("没有符合片长的影片")
                  : scope === "plan"
                    ? tr("这份片单还没有可补完的影片")
                    : tr("这份片单里暂时没有想看的电影")}
            </strong>
            {timeTooShort ? (
              <button className="underline" onClick={() => setLimit(0)}>
                {tr("不限片长再挑")}
              </button>
            ) : pool.length > 0 ? (
              <button
                className="underline"
                onClick={() => {
                  setScope("all");
                  setPosition(0);
                }}
              >
                {tr("从全部未看里挑")}
              </button>
            ) : null}
          </div>
        )}
      </div>
      <div className="tonight-controls">
        <span>
          {options.length.toLocaleString("en-US")} {tr("部可选")}
          {limit > 0 && <small>{tr("仅含已知片长")}</small>}
        </span>
        {item && (
          <>
            <button
              className="tonight-next"
              disabled={options.length < 2}
              onClick={() => setPosition((i) => (i + 1) % options.length)}
            >
              <DiceFive key={position} size={20} aria-hidden="true" />
              {tr("换一部")}
            </button>
            <button className="primary" onClick={() => pick(item.film)}>
              {tr("就看这部")}
              <ArrowRight size={18} aria-hidden="true" />
            </button>
          </>
        )}
      </div>
    </div>
  );
}

function Screening({ item, now }) {
  const tr = useText();
  const { film, minutes, plan, wished } = item;
  const art = coverArt(film, true);
  const still = film.poll?.still ?? backdrop(film);
  const { genres } = metadata(film);
  const time = minutes && showtime(now, minutes);
  const details = [
    film.director,
    film.poll?.yearLabel ?? film.poll?.year ?? film.year,
    genres
      ?.slice(0, 2)
      .map((g) => tr(g))
      .join(" / "),
  ];
  return (
    <article className="screening" style={{ "--tone": art.color }}>
      <div className="screening-frame">
        <div className="screening-image" aria-hidden="true">
          {still ? (
            <Artwork src={still} kind="backdrop" />
          ) : (
            <Artwork src={art.cover} local={art.local} kind="cover" />
          )}
        </div>
        <div className="tonight-cover">
          <Thumbnail film={film} />
        </div>
        <div className="screening-copy">
          <div>{tr(editionLabel(film))}</div>
          <h2>{label(film)}</h2>
          {film.zh && film.title !== film.zh && (
            <div lang="en">{film.title}</div>
          )}
          <div>{details.filter(Boolean).join(" · ")}</div>
        </div>
      </div>
      <div className="screening-stub">
        <div>
          <strong>{minutes ? minutes + tr(" 分钟") : tr("片长未知")}</strong>
          <span>
            {plan
              ? plan.label + tr(" · 已看 ") + plan.watched + "/" + plan.total
              : wished
                ? tr("来自我的想看")
                : tr("还没看过")}
          </span>
        </div>
        {time && (
          <div className="screening-times">
            <span>
              <time>{time.start}</time>
              {tr("现在开场")}
            </span>
            <ArrowRight size={21} aria-hidden="true" />
            <span>
              <time>{time.finish}</time>
              {tr("预计散场")}
            </span>
          </div>
        )}
      </div>
    </article>
  );
}
