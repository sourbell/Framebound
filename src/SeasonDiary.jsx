import { useText } from "./Language.jsx";
import { useState, useRef, useLayoutEffect } from "react";
import {
  ArrowRight,
  Check,
  PencilSimpleLine,
  Plus,
} from "@phosphor-icons/react";
import { day, stamp } from "./collection.js";
import { Panel } from "./Diary.jsx";
import { ReviewPanel } from "./ReviewPanel.jsx";
import {
  seasonName,
  editViewing,
  reviewTarget,
  viewingRows,
  localKey,
  seasonRecord,
} from "./series.js";
import { SeriesCover } from "./SeriesDetail.jsx";

function initialDraft(show, record, repeat = false) {
  return {
    key: repeat ? crypto.randomUUID() : localKey(show, record.n),
    date: day(),
    note: "",
    repeat,
  };
}

export function SeasonDiary({ edit, data, save, close, api, cloud }) {
  const tr = useText();
  const place = cloud ? "帧藏" : "本机";
  const { show, entryKey } = edit;
  const [snapshot, setSnapshot] = useState(edit.original);
  const [record, setRecord] = useState(edit.record);
  const [draft, setDraft] = useState(() =>
    record.seen ? null : initialDraft(show, record),
  );
  const baseline = useRef(draft);
  const [discarding, setDiscarding] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [selected, select] = useState(entryKey);
  const section = useRef(null);
  const title = show.cn + " · " + tr(seasonName(show, record.n));
  const target = reviewTarget(snapshot, record);
  const stale = data !== snapshot;
  const problem = stale ? "片库已在其他页面更新，请关闭后重新打开。" : error;
  useLayoutEffect(() => {
    if (review || discarding || removing) return;
    const root = section.current;
    const current = root?.querySelector('.tv-visit[aria-current="true"]');
    if (current) {
      current.focus({ preventScroll: true });
      current.scrollIntoView({ block: "nearest", behavior: "instant" });
    } else if (draft) {
      root?.querySelector("textarea")?.focus({ preventScroll: true });
    }
  }, [selected, review, discarding, removing, !!draft]);
  function reset(next) {
    baseline.current = next;
    setDraft(next);
    setRemoving(false);
    setDiscarding(false);
    setMessage("");
    setError("");
    const dialog = section.current?.closest("dialog");
    if (dialog) dialog.scrollTop = 0;
  }
  function submit(e) {
    e.preventDefault();
    if (stale || discarding) return;
    try {
      const next = editViewing(snapshot, show, record.n, draft, removing);
      if (!save(next, snapshot))
        throw new Error("本机保存失败，请检查存储空间或重新打开本季札记。");
      const updated = seasonRecord(next, show, record.n);
      if (!updated.seen) return close();
      setRecord(updated);
      setSnapshot(next);
      select(removing ? null : draft.key);
      reset(null);
      setMessage(
        removing
          ? tr("已移除{0}编辑，豆瓣原记录未改动。", tr(place))
          : tr("已保存到{0}，未写入豆瓣。", tr(place)),
      );
    } catch (e) {
      setError(e.message);
    }
  }
  function leaveDraft() {
    if (record.seen) reset(null);
    else close();
  }
  function cancel() {
    if (busy) return;
    if (review) setReview(false);
    else if (removing) setRemoving(false);
    else if (discarding) setDiscarding(false);
    else if (
      draft &&
      (draft.note !== baseline.current.note ||
        draft.date !== baseline.current.date)
    )
      setDiscarding(true);
    else if (draft) leaveDraft();
    else close();
  }
  return (
    <Panel busy={busy} title={title} close={cancel}>
      {review ? (
        <ReviewPanel
          api={api}
          account={snapshot.account}
          subjectId={target}
          film={{ title }}
          rows={viewingRows(record.entries)}
          preferredKey={(message && selected) || undefined}
          cancel={() => {
            setReview(false);
            setMessage("");
          }}
          busy={busy}
          setBusy={setBusy}
          stale={stale}
          unavailable="此季暂不能写入豆瓣。"
        />
      ) : (
        <div ref={section} className="tv-form tv-diary">
          <div className="eyebrow">
            SERIES　/　{show.whole ? tr("观剧札记") : tr("本季札记")}
          </div>
          <div className="tv-pair">
            <SeriesCover
              show={show}
              season={record.n}
              syncedPoster={record.poster}
            />
            <div>
              <h2>{title}</h2>
              <small>
                {record.seen
                  ? tr("观看 {0} 次", record.entries.length)
                  : tr("补记初看")}
                {record.id ? tr(" · 豆瓣 #") + record.id : tr(" · 未关联豆瓣")}
              </small>
            </div>
          </div>
          {discarding ? (
            <div>
              <p role="alert">{tr("札记还没有保存，要放弃这次修改吗？")}</p>
              <div className="footer">
                <button className="delete" onClick={leaveDraft}>
                  {tr("放弃修改")}
                </button>
                <button autoFocus className="primary" onClick={cancel}>
                  {tr("继续编辑")}
                </button>
              </div>
            </div>
          ) : draft ? (
            <form onSubmit={submit}>
              {removing ? (
                <p>
                  {tr("移除这次{0}记录？已同步的豆瓣原文不会删除。", tr(place))}
                </p>
              ) : (
                <>
                  <label>
                    {draft.repeat ? tr("重看日期") : tr("初看日期")}
                    <input
                      type="date"
                      value={draft.date}
                      max={day()}
                      min={(draft.repeat && record.date) || undefined}
                      disabled={draft.repeat && draft.synced}
                      required={draft.repeat || !record.synced}
                      onChange={(e) =>
                        setDraft({ ...draft, date: e.target.value })
                      }
                    />
                  </label>
                  <label>
                    {tr("这次的感想")}
                    <textarea
                      autoFocus
                      rows={4}
                      placeholder={tr("选填，给下次重看的自己")}
                      maxLength={1200}
                      value={draft.note}
                      onChange={(e) =>
                        setDraft({ ...draft, note: e.target.value })
                      }
                    />
                  </label>
                  <small>
                    {draft.repeat
                      ? tr("这次重看会单独保留。")
                      : record.synced
                        ? tr("只调整{0}显示，保留豆瓣原记录。", tr(place))
                        : tr("保存后会计入已看。")}
                    {tr("不自动写入豆瓣。")}
                  </small>
                </>
              )}
              {problem && <p role="alert">{tr(problem)}</p>}
              <div className="footer">
                {draft.local && !removing && (
                  <button
                    type="button"
                    className="delete"
                    onClick={() => {
                      setError("");
                      setRemoving(true);
                    }}
                  >
                    {tr("移除{0}札记", tr(place))}
                  </button>
                )}
                <button type="button" onClick={cancel}>
                  {tr("取消")}
                </button>
                <button className="primary" disabled={stale} type="submit">
                  {removing ? tr("确认移除") : tr("保存到") + tr(place)}
                </button>
              </div>
            </form>
          ) : (
            <>
              {message && (
                <p role="status">
                  <Check size={16} /> {tr(message)}
                </p>
              )}
              {problem && <p role="alert">{tr(problem)}</p>}
              <div className="tv-visits">
                {record.entries.map((e) => (
                  <button
                    key={e.key}
                    aria-current={selected === e.key}
                    className="tv-visit"
                    onClick={() => {
                      select(e.key);
                      reset(e);
                    }}
                    disabled={stale}
                  >
                    <span>
                      <time>{tr(stamp(e.date))}</time>　
                      {e.repeat ? tr("重看") : tr("初看")} ·{" "}
                      {e.local ? tr(place) : tr("豆瓣")}
                    </span>
                    <PencilSimpleLine size={18} />
                    <strong>{e.note || tr("补一句感想")}</strong>
                  </button>
                ))}
              </div>
              <div className="footer">
                {api && target && (
                  <button disabled={stale} onClick={() => setReview(true)}>
                    {tr("预览豆瓣短评")} <ArrowRight size={16} />
                  </button>
                )}
                <button
                  className="primary tv-add-again"
                  disabled={stale}
                  onClick={() => reset(initialDraft(show, record, true))}
                >
                  <Plus size={16} /> {tr("追加重看")}
                </button>
              </div>
              {show.legacy ? (
                <small className="tv-review-hint">
                  {tr("旧版分季补记留在")}
                  {tr(place)}
                  {tr("，不会合并到豆瓣整剧条目。")}
                </small>
              ) : (
                api &&
                !target && (
                  <small className="tv-review-hint">
                    {!record.synced
                      ? tr("同步豆瓣「看过」后，可预览短评。")
                      : tr("请先核对账号、观看日期和豆瓣原短评。")}
                  </small>
                )
              )}
            </>
          )}
        </div>
      )}
    </Panel>
  );
}
