import { useText, useLocale } from "./Language.jsx";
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
  const tr = useText();
  return (
    <nav className="film-locations" aria-label={tr("所在片单")}>
      {filmLocations(film).map(({ source: id, name, target, row }) => {
        const cc = id === "criterion";
        const heading = cc
          ? film.parentSpine
            ? "CC · 套装"
            : "CC · SPINE"
          : polls[id].brand + " · " + name;
        const caption = (
          <span>{polls[id]?.edition ? polls[id].brand : tr(heading)}</span>
        );
        if (target == null)
          return (
            <span className="location absent" key={id}>
              {caption}
              <span>{cc ? tr("未收录") : tr("未上榜")}</span>
            </span>
          );
        const destination = cc
          ? "Criterion 图谱"
          : polls[id].label + " " + name;
        const value = cc ? "#" + pad(target) : tr(rankLabel(row));
        return (
          <button
            className="location"
            key={id}
            aria-current={source === id ? "true" : undefined}
            aria-label={tr(
              "{0}，在{1}中查看",
              tr(heading) + " " + value,
              tr(destination),
            )}
            title={
              tr(
                cc && film.parentSpine ? "在{0}中查看套装" : "在{0}中查看",
                tr(destination),
              ) +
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
                  {row.tied ? tr("并列第") : tr("第")} <b>{row.rank}</b>{" "}
                  {tr("名")}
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
  const tr = useText();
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
      aria-label={tr("关闭")}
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
                <ArrowLeft size={18} /> {tr("返回套装 ·")} {label(parent)}
              </button>
            ) : returnTo ? (
              <button className="program-back" onClick={close}>
                <ArrowLeft size={18} /> {tr("返回{0}", returnTo)}
              </button>
            ) : locate && film.program ? (
              <button
                className="eyebrow"
                onClick={() => locate("criterion", film.spine)}
              >
                {tr(editionLabel(film))} {tr("· 在图谱中查看")}{" "}
                <ArrowRight size={16} />
              </button>
            ) : !locate ? (
              <div className="eyebrow">{tr(editionLabel(film))}</div>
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
  const tr = useText();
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
      <summary>{tr("查看{0}", tr(kind))}</summary>
      {visible &&
        (!src ? (
          <p>{tr("{0}暂时无法加载，收起后可重试。", tr(kind))}</p>
        ) : (
          <img
            alt={tr(kind)}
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
  const tr = useText();
  const current = useRef(null);
  const info = metadata(film);
  const addWish = useLocale() === "en" ? tr("加入想看") : tr("想看");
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
          film.poll?.cut && tr(film.poll.cut),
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
              {[
                info.countries.map((c) => tr(c)).join(" / "),
                info.genres.map((g) => tr(g)).join(" · "),
              ]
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
                    <small>{tr(stamp(info.imdbDate ?? snapshots.imdb))}</small>
                  )}
                </span>
              )}
              {snapshots.douban && (
                <span>
                  {tr("豆瓣")} <strong>{info.douban?.toFixed(1) ?? "—"}</strong>{" "}
                  {info.douban && <small>{tr(stamp(info.doubanDate))}</small>}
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
        <p className="hint">
          {tr("CC 发行")}　{tr(stamp(film.releaseDate))}
        </p>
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
              ? tr("整套看过 {0} 次", entries.length)
              : tr("整套记录")
            : entries.length
              ? tr("看过 {0} 次", entries.length)
              : tr("还没看过")}
        </span>
        {!entries.length && (
          <button
            className="wish"
            disabled={marking}
            onClick={onWish}
            aria-pressed={wished}
          >
            {wished ? <Check /> : <BookmarkSimple />}
            {wished ? tr("已想看") : addWish}
          </button>
        )}
        {!!entries.length && !writingSlip && !rewatchSlip && (
          <button
            className="rewatch-slip slip-add"
            onClick={() => setWritingSlip(true)}
            title={tr("留一句话，等下次重看时再读")}
          >
            <BookmarkSimple size={19} />
            {tr("重看夹笺")}
          </button>
        )}
        <button className="outline" onClick={log} disabled={writingSlip}>
          <Plus />
          {entries.length
            ? tr("记重看")
            : film.program
              ? tr("记整套看过")
              : tr("记看过")}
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
              {tr("编辑夹笺")}
            </button>
          </SlipText>
        </section>
      ) : null}
      {review && !writingSlip && (
        <button className="review-open" onClick={review} disabled={marking}>
          <span>{tr("写入豆瓣短评")}</span> {tr("预览观影札记")}{" "}
          <ArrowRight size={16} />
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
                {tr(stamp(e.date))}
                <small>
                  {!e.date && !e.undatedFirst
                    ? tr("观看记录")
                    : dated - i === 1
                      ? tr("初看")
                      : tr("第 {0} 次观看", dated - i)}
                  {e.fromReview
                    ? tr(" · 豆瓣短评")
                    : e.source && " · " + tr(e.source)}
                </small>
              </time>
              <button
                className="entry"
                onClick={() => edit(e)}
                aria-label={
                  tr(stamp(e.date)) +
                  (e.note ? tr("，编辑札记：") + e.note : tr("，写札记"))
                }
              >
                {e.note ? (
                  <Memory entry={e} />
                ) : (
                  <span className="faint">{tr("写札记")}</span>
                )}
                <PencilSimple />
              </button>
              {e.rewatchSlip && (
                <div className="slip-archive">
                  <BookmarkSimple weight="fill" size={15} />
                  <span>{tr("重看夹笺")}</span>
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
  const tr = useText();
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
      <div className="eyebrow">{tr(editionLabel(film))}</div>
      <h2>
        {entry
          ? entry.note
            ? tr("编辑札记")
            : tr("写观影札记")
          : seen
            ? tr("追加一次重看")
            : tr("记录初看")}
      </h2>
      <p>
        {label(film)}　/　{film.poll?.year ?? film.year}
      </p>
      <label className="date-label">
        {tr("观看日期")}
        {entry?.source && !date ? (
          <span>{tr("日期未知")}</span>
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
              <small>{tr("正在补记更早的观看，夹笺会留到下次。")}</small>
            ) : (
              <label>
                <input
                  type="checkbox"
                  checked={archive}
                  onChange={(e) => setArchive(e.target.checked)}
                />
                {tr("随本次重看归档")}
                <span>
                  {archive
                    ? tr("之后可在这次记录里回看")
                    : tr("夹笺将留到下次重看")}
                </span>
              </label>
            ))}
        </section>
      )}
      <p className="hint">
        {tr("写下散场后还记得的一个细节，也可以只记日期。")}
      </p>
      <div className="types">
        {Object.keys(categories).map((t) => (
          <button
            type="button"
            key={t}
            className="tab"
            aria-pressed={type === t}
            onClick={() => setType(t)}
          >
            {tr(t)}
          </button>
        ))}
      </div>
      <textarea
        aria-label={tr("观影札记")}
        maxLength={240}
        placeholder={tr(examples[type])}
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      {syncOption}
      {offerReview && entry && !canPreview && (
        <p className="hint">
          {!date
            ? tr("日期未知，札记只保存在帧藏。")
            : tr("观看日期已修改。请先保存，再从影片详情核对豆瓣短评。")}
        </p>
      )}
      {canPreview && (
        <label className="review-after-save">
          <input
            type="checkbox"
            checked={preview}
            onChange={(e) => setPreview(e.target.checked)}
          />
          {tr("保存后预览豆瓣短评")} <small>{tr("确认后才写入")}</small>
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
            {confirm ? tr("确认删除") : tr("删除")}
          </button>
        )}
        <button type="button" onClick={cancel}>
          {tr("取消")}
        </button>
        <button className="primary" type="submit">
          {canPreview && preview
            ? tr("保存并预览")
            : entry?.note
              ? tr("保存修改")
              : note.trim()
                ? tr("保存札记")
                : includeSlip && !entry
                  ? tr("保存重看")
                  : tr("只记日期")}
        </button>
      </div>
    </form>
  );
}
