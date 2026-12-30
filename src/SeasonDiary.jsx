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
  const title = show.cn + " · " + seasonName(show, record.n);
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
          ? "已移除" + place + "编辑，豆瓣原记录未改动。"
          : "已保存到" + place + "，未写入豆瓣。",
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
            SERIES　/　{show.whole ? "观剧札记" : "本季札记"}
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
                  ? "观看 " + record.entries.length + " 次"
                  : "补记初看"}
                {record.id ? " · 豆瓣 #" + record.id : " · 未关联豆瓣"}
              </small>
            </div>
          </div>
          {discarding ? (
            <div>
              <p role="alert">札记还没有保存，要放弃这次修改吗？</p>
              <div className="footer">
                <button className="delete" onClick={leaveDraft}>
                  放弃修改
                </button>
                <button autoFocus className="primary" onClick={cancel}>
                  继续编辑
                </button>
              </div>
            </div>
          ) : draft ? (
            <form onSubmit={submit}>
              {removing ? (
                <p>移除这次{place}记录？已同步的豆瓣原文不会删除。</p>
              ) : (
                <>
                  <label>
                    {draft.repeat ? "重看日期" : "初看日期"}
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
                    这次的感想
                    <textarea
                      autoFocus
                      rows={4}
                      placeholder="选填，给下次重看的自己"
                      maxLength={1200}
                      value={draft.note}
                      onChange={(e) =>
                        setDraft({ ...draft, note: e.target.value })
                      }
                    />
                  </label>
                  <small>
                    {draft.repeat
                      ? "这次重看会单独保留。"
                      : record.synced
                        ? "只调整" + place + "显示，保留豆瓣原记录。"
                        : "保存后会计入已看。"}
                    不自动写入豆瓣。
                  </small>
                </>
              )}
              {problem && <p role="alert">{problem}</p>}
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
                    移除{place}札记
                  </button>
                )}
                <button type="button" onClick={cancel}>
                  取消
                </button>
                <button className="primary" disabled={stale} type="submit">
                  {removing ? "确认移除" : "保存到" + place}
                </button>
              </div>
            </form>
          ) : (
            <>
              {message && (
                <p role="status">
                  <Check size={16} /> {message}
                </p>
              )}
              {problem && <p role="alert">{problem}</p>}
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
                      <time>{stamp(e.date)}</time>　{e.repeat ? "重看" : "初看"}{" "}
                      · {e.local ? place : "豆瓣"}
                    </span>
                    <PencilSimpleLine size={18} />
                    <strong>{e.note || "补一句感想"}</strong>
                  </button>
                ))}
              </div>
              <div className="footer">
                {api && target && (
                  <button disabled={stale} onClick={() => setReview(true)}>
                    预览豆瓣短评 <ArrowRight size={16} />
                  </button>
                )}
                <button
                  className="primary tv-add-again"
                  disabled={stale}
                  onClick={() => reset(initialDraft(show, record, true))}
                >
                  <Plus size={16} /> 追加重看
                </button>
              </div>
              {show.legacy ? (
                <small className="tv-review-hint">
                  旧版分季补记留在{place}，不会合并到豆瓣整剧条目。
                </small>
              ) : (
                api &&
                !target && (
                  <small className="tv-review-hint">
                    {!record.synced
                      ? "同步豆瓣「看过」后，可预览短评。"
                      : "请先核对账号、观看日期和豆瓣原短评。"}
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
