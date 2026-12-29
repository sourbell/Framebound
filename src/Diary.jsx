import { useState, useLayoutEffect, useRef } from "react";
import {
  BookmarkSimple,
  ArrowLeft,
  ArrowRight,
  Check,
  PencilSimple,
  Plus,
  TrashSimple,
  X,
} from "@phosphor-icons/react";
import { categories, Memory, Links } from "./Film.jsx";
import {
  day,
  label,
  stamp,
  editionLabel,
  filmRef,
  pad,
  rankLabel,
} from "./collection.js";
import { filmLocations, polls } from "./polls.js";
import { alternate } from "./artwork.js";
import { Player } from "./Player.jsx";
import { Program } from "./Program.jsx";
import { coverArt, metadata, snapshots } from "./catalogue.js";
import { SlipEditor, SlipText } from "./RewatchSlip.jsx";

function FilmLocations({ film, source, locate }) {
  return (
    <nav
      className="film-locations"
      aria-label="所在片单 · Criterion、BFI 2022 与 TSPDT"
    >
      {filmLocations(film).map(({ source: id, name, target, row }) => {
        const cc = id === "criterion";
        const heading = cc
          ? film.parentSpine
            ? "CC · 套装"
            : "CC · SPINE"
          : polls[id].brand + " · " + name;
        const caption = <span>{heading}</span>;
        if (target == null)
          return (
            <span className="location absent" key={id}>
              {caption}
              <span>{cc ? "未收录" : "未上榜"}</span>
            </span>
          );
        const destination = cc
          ? "Criterion 图谱"
          : polls[id].label + " " + name;
        const value = cc ? "#" + pad(target) : rankLabel(row);
        return (
          <button
            className="location"
            key={id}
            aria-current={source === id ? "true" : undefined}
            aria-label={heading + " " + value + "，在" + destination + "中查看"}
            title={
              "在" +
              destination +
              "中查看" +
              (cc && film.parentSpine ? "套装" : "") +
              " · " +
              value
            }
            onClick={() => locate(id, target)}
          >
            {caption}
            <span className="location-value">
              {cc ? (
                <b>{value}</b>
              ) : (
                <>
                  {row.tied ? "并列第" : "第"} <b>{row.rank}</b> 名
                </>
              )}
              <ArrowRight size={17} aria-hidden="true" />
            </span>
          </button>
        );
      })}
    </nav>
  );
}

export function Panel({
  children,
  busy,
  close,
  title,
  film,
  source,
  locate,
  parent,
  returnTo,
  dismiss: dismissPanel,
}) {
  const ref = useRef();
  useLayoutEffect(() => {
    const d = ref.current;
    d.showModal();
    return () => d.close();
  }, []);
  const dismiss = (
    <button
      className="close"
      disabled={busy}
      onClick={parent ? dismissPanel : close}
      aria-label="关闭"
    >
      <X size={24} />
    </button>
  );
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) (parent ? dismissPanel : close)();
      }}
      className={film ? "wide" : ""}
    >
      <div className="panel">
        {film ? (
          <div
            className={
              "film-heading" +
              (locate && !film.program ? " with-locations" : "")
            }
          >
            {parent ? (
              <button className="program-back" onClick={close}>
                <ArrowLeft size={18} /> 返回套装 · {label(parent)}
              </button>
            ) : returnTo ? (
              <button className="program-back" onClick={close}>
                <ArrowLeft size={18} /> 返回{returnTo}
              </button>
            ) : locate && film.program ? (
              <button
                className="eyebrow"
                onClick={() => locate("criterion", film.spine)}
              >
                {editionLabel(film)} · 在图谱中查看 <ArrowRight size={16} />
              </button>
            ) : !locate ? (
              <div className="eyebrow">{editionLabel(film)}</div>
            ) : null}
            <h2 title={title}>{title}</h2>
            {dismiss}
            {locate && !film.program && (
              <FilmLocations film={film} source={source} locate={locate} />
            )}
          </div>
        ) : (
          dismiss
        )}
        {children}
      </div>
    </dialog>
  );
}

function Cover({ art: { cover: url, local, kind = "发行封面" } }) {
  const [visible, setVisible] = useState(false);
  const [src, setSrc] = useState(url);
  if (!url) return null;
  return (
    <details
      className="cover"
      onToggle={(e) => {
        setVisible(e.currentTarget.open);
        if (!e.currentTarget.open) setSrc(url);
      }}
    >
      <summary>查看{kind}</summary>
      {visible &&
        (!src ? (
          <p>{kind}暂时无法加载，收起后可重试。</p>
        ) : (
          <img
            alt={kind}
            referrerPolicy="no-referrer"
            src={src}
            onError={() =>
              setSrc(src === local ? undefined : (alternate(src) ?? local))
            }
          />
        ))}
    </details>
  );
}

export function Timeline({
  index,
  directorLink,
  entries,
  rewatchSlip,
  writeSlip,
  review,
  writingSlip,
  setWritingSlip,
  collection,
  programState,
  chooseMember,
  currentKey,
  film,
  edit,
  log,
  wished,
  marking,
  onWish,
}) {
  const current = useRef(null);
  const info = metadata(film);
  const dated = entries.filter(
    (entry) => entry.date || entry.undatedFirst,
  ).length;
  useLayoutEffect(() => {
    // The parent dialog must be open before it can scroll to a past viewing.
    const frame = requestAnimationFrame(() =>
      current.current?.scrollIntoView({ block: "nearest" }),
    );
    return () => cancelAnimationFrame(frame);
  }, [currentKey]);
  return (
    <>
      <p>
        {[
          film.zh && film.title,
          directorLink ?? film.director,
          !film.program &&
            (film.poll?.yearLabel ?? film.poll?.year ?? film.year),
        ]
          .filter(Boolean)
          .map((part, i) => (
            <span key={i}>
              {i > 0 && "　/　"}
              {part}
            </span>
          ))}
      </p>
      {!film.program &&
      (!film.poll ||
        info.imdb ||
        info.douban ||
        info.countries.length ||
        info.genres.length) ? (
        <div className="film-facts">
          {(info.countries.length > 0 || info.genres.length > 0) && (
            <div>
              {[info.countries.join(" / "), info.genres.join(" · ")]
                .filter(Boolean)
                .join("　｜　")}
            </div>
          )}
          {(snapshots.imdb || snapshots.douban) && (
            <div className="film-ratings">
              {snapshots.imdb && (
                <span>
                  IMDb <strong>{info.imdb?.toFixed(1) ?? "—"}</strong>{" "}
                  {info.imdb && (
                    <small>{stamp(info.imdbDate ?? snapshots.imdb)}</small>
                  )}
                </span>
              )}
              {snapshots.douban && (
                <span>
                  豆瓣 <strong>{info.douban?.toFixed(1) ?? "—"}</strong>{" "}
                  {info.douban && <small>{stamp(info.doubanDate)}</small>}
                </span>
              )}
            </div>
          )}
        </div>
      ) : null}
      <div className="film-links">
        {!film.program && <Player film={film} />}
        <Links film={film} />
      </div>
      {film.releaseDate && (
        <p className="hint">CC 发行　{stamp(film.releaseDate)}</p>
      )}
      <Cover key={film.memberKey ?? film.spine} art={coverArt(film, true)} />
      {film.program && (
        <Program
          index={index}
          film={film}
          collection={collection}
          state={programState}
          choose={chooseMember}
        />
      )}
      <div className="journal-head">
        <span>
          {film.program
            ? entries.length
              ? "整套看过 " + entries.length + " 次"
              : "整套记录"
            : entries.length
              ? "看过 " + entries.length + " 次"
              : "还没看过"}
        </span>
        {!entries.length && (
          <button
            className="wish"
            disabled={marking}
            onClick={onWish}
            aria-pressed={wished}
          >
            {wished ? <Check /> : <BookmarkSimple />}
            {wished ? "已想看" : "想看"}
          </button>
        )}
        {!!entries.length && !writingSlip && !rewatchSlip && (
          <button
            className="rewatch-slip slip-add"
            onClick={() => setWritingSlip(true)}
            title="留一句话，等下次重看时再读"
          >
            <BookmarkSimple size={19} />
            重看夹笺
          </button>
        )}
        <button className="outline" onClick={log} disabled={writingSlip}>
          <Plus />
          {entries.length ? "记重看" : film.program ? "记整套看过" : "记看过"}
        </button>
      </div>
      {writingSlip ? (
        <SlipEditor
          value={rewatchSlip}
          write={writeSlip}
          close={() => setWritingSlip(false)}
        />
      ) : rewatchSlip ? (
        <section className="rewatch-slip slip-card">
          <SlipText text={rewatchSlip}>
            <button className="slip-edit" onClick={() => setWritingSlip(true)}>
              <PencilSimple size={17} />
              编辑夹笺
            </button>
          </SlipText>
        </section>
      ) : null}
      {review && !writingSlip && (
        <button className="review-open" onClick={review} disabled={marking}>
          <span>写入豆瓣短评</span> 预览观影札记 <ArrowRight size={16} />
        </button>
      )}
      <ol className="timeline">
        {entries.map((e, i) => {
          const active = e.key === currentKey;
          return (
            <li
              key={e.key}
              ref={active ? current : null}
              aria-current={active || undefined}
            >
              <time>
                {stamp(e.date)}
                <small>
                  {!e.date && !e.undatedFirst
                    ? "观看记录"
                    : dated - i === 1
                      ? "初看"
                      : "第 " + (dated - i) + " 次观看"}
                  {e.fromReview ? " · 豆瓣短评" : e.source && " · " + e.source}
                </small>
              </time>
              <button
                className="entry"
                onClick={() => edit(e)}
                aria-label={
                  stamp(e.date) +
                  (e.note ? "，编辑札记：" + e.note : "，写札记")
                }
              >
                {e.note ? (
                  <Memory entry={e} />
                ) : (
                  <span className="faint">写札记</span>
                )}
                <PencilSimple />
              </button>
              {e.rewatchSlip && (
                <div className="slip-archive">
                  <BookmarkSimple weight="fill" size={15} />
                  <span>重看夹笺</span>
                  <span>{e.rewatchSlip}</span>
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </>
  );
}

export function Record({
  entry,
  film,
  seen,
  rewatchSlip,
  lastDate,
  save,
  remove,
  cancel,
  syncOption,
  offerReview,
}) {
  const [date, setDate] = useState(entry ? (entry.date ?? "") : day());
  const [type, setType] = useState(entry?.type || "一句话");
  const [note, setNote] = useState(entry?.note || "");
  const [confirm, setConfirm] = useState(false);
  const [archive, setArchive] = useState(true);
  const [preview, setPreview] = useState(false);
  const reminder = entry ? entry.rewatchSlip : seen ? rewatchSlip : "";
  const backdated = lastDate && date < lastDate;
  const canPreview =
    offerReview && !!date && (entry ? entry.date === date : !backdated);
  const includeSlip = reminder && (entry || (archive && !backdated));
  const examples = {
    一句话: "散场时，你想起了什么？",
    颜色: "比如，暗红色的窗帘",
    声音: "比如，楼梯间的高跟鞋声",
    一件东西: "比如，没用上的船票",
  };
  const canDelete = entry && !entry.source;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save(
          {
            key: entry?.key || crypto.randomUUID(),
            ...filmRef(film),
            date,
            type,
            note: note.trim(),
            ...(entry &&
            !entry.source &&
            !note.trim() &&
            (entry.note || entry.noteCleared)
              ? { noteCleared: true }
              : {}),
            ...(includeSlip && { rewatchSlip: reminder }),
            created: entry ? (entry.created ?? 0) : Date.now(),
            ...(entry?.source ? { source: entry.source, id: entry.id } : {}),
          },
          canPreview && preview,
        );
      }}
    >
      <div className="eyebrow">{editionLabel(film)}</div>
      <h2>
        {entry
          ? entry.note
            ? "编辑札记"
            : "写观影札记"
          : seen
            ? "追加一次重看"
            : "记录初看"}
      </h2>
      <p>
        {label(film)}　/　{film.poll?.year ?? film.year}
      </p>
      <label className="date-label">
        观看日期
        {entry?.source && !date ? (
          <span>日期未知</span>
        ) : (
          <input
            type="date"
            disabled={!!entry?.source}
            required
            max={day()}
            min="1888-01-01"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        )}
      </label>
      {reminder && (
        <section className="rewatch-slip slip-card slip-reminder">
          <SlipText text={reminder} />
          {!entry &&
            (backdated ? (
              <small>正在补记更早的观看，夹笺会留到下次。</small>
            ) : (
              <label>
                <input
                  type="checkbox"
                  checked={archive}
                  onChange={(e) => setArchive(e.target.checked)}
                />
                随本次重看归档
                <span>
                  {archive ? "之后可在这次记录里回看" : "夹笺将留到下次重看"}
                </span>
              </label>
            ))}
        </section>
      )}
      <p className="hint">写下散场后还记得的一个细节，也可以只记日期。</p>
      <div className="types">
        {Object.keys(categories).map((t) => (
          <button
            type="button"
            key={t}
            className="tab"
            aria-pressed={type === t}
            onClick={() => setType(t)}
          >
            {t}
          </button>
        ))}
      </div>
      <textarea
        aria-label="观影札记"
        maxLength={240}
        placeholder={examples[type]}
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      {syncOption}
      {offerReview && entry && !canPreview && (
        <p className="hint">
          {!date
            ? "日期未知，札记只保存在帧藏。"
            : "观看日期已修改。请先保存，再从影片详情核对豆瓣短评。"}
        </p>
      )}
      {canPreview && (
        <label className="review-after-save">
          <input
            type="checkbox"
            checked={preview}
            onChange={(e) => setPreview(e.target.checked)}
          />
          保存后预览豆瓣短评 <small>确认后才写入</small>
        </label>
      )}
      <div className="footer">
        {canDelete && (
          <button
            className="delete"
            type="button"
            onClick={() => (confirm ? remove(entry) : setConfirm(true))}
          >
            <TrashSimple />
            {confirm ? "确认删除" : "删除"}
          </button>
        )}
        <button type="button" onClick={cancel}>
          取消
        </button>
        <button className="primary" type="submit">
          {canPreview && preview
            ? "保存并预览"
            : entry?.note
              ? "保存修改"
              : note.trim()
                ? "保存札记"
                : includeSlip && !entry
                  ? "保存重看"
                  : "只记日期"}
        </button>
      </div>
    </form>
  );
}
