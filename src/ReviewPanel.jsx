import { useText } from "./Language.jsx";
import { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  Check,
  LockSimple,
  GlobeHemisphereWest,
} from "@phosphor-icons/react";
import { label } from "./collection.js";
import { reviewPlan, reviewPreview } from "./reviewText.js";
import "./review.css";

export function ReviewPanel({
  api,
  account,
  film,
  subjectId,
  rows,
  preferredKey,
  cancel,
  busy,
  setBusy,
  stale,
  unavailable,
  demo,
}) {
  const tr = useText();
  const [state, setState] = useState(null);
  const [error, setError] = useState("");
  const [confirming, confirm] = useState(false);
  const [done, setDone] = useState(false);
  const [chosen, setChosen] = useState(new Set());
  const [datesOnly, setDatesOnly] = useState(false);
  const sending = useRef(false);
  const pending = useRef(null);

  useEffect(() => {
    if ((!api && !demo) || stale) return;
    let live = true;
    // StrictMode can replay mount effects. Do not read the same form twice.
    pending.current ??= demo
      ? Promise.resolve({ comment: "", privateMark: true, limit: 350 })
      : api.readReview(account, subjectId);
    pending.current
      .then((snapshot) => {
        if (!live) return;
        const plan = reviewPlan(snapshot.comment, rows);
        if (plan.error) return setError(plan.error);
        const first = plan.choices.find(
          (row) =>
            !(row.existing || row.invalid || row.conflict || row.keepNote) &&
            (preferredKey
              ? row.key === preferredKey
              : row.replace === undefined),
        );
        setChosen(new Set(first ? [first.key] : []));
        setState({ plan, snapshot });
      })
      .catch((e) => {
        if (live) setError(e.message || "未能读取豆瓣短评。");
      });
    return () => {
      live = false;
    };
  }, [api, account, subjectId, stale, demo]);

  const { plan, snapshot } = state ?? {};
  const preview = plan && reviewPreview(plan, chosen, datesOnly);
  const updates =
    plan?.choices.filter((row) => row.original && chosen.has(row.key)) ?? [];
  const text = preview ?? snapshot?.comment ?? "";
  const issue = stale
    ? "片库已在其他页面更新，请返回后重新预览。"
    : !api && !demo
      ? unavailable
      : error;
  const over = snapshot && text.length - snapshot.limit;
  const blocked =
    !api || busy || stale || !preview || over > 0 || !!issue || done;
  async function submit() {
    if (blocked || sending.current) return;
    if (!snapshot.privateMark && !confirming) return confirm(true);
    sending.current = true;
    setBusy(true);
    try {
      const result = await api.writeReview(
        account,
        subjectId,
        snapshot,
        preview,
        confirming,
      );
      if (result?.privateMark !== snapshot.privateMark)
        throw Error("未能确认写入状态，请先去豆瓣核对。");
      setDone(true);
    } catch (e) {
      setError(e.message || "未确认写入结果，请先到豆瓣核对。");
    } finally {
      setBusy(false);
      sending.current = false;
    }
  }

  return (
    <section className="review-panel" aria-label={tr("写入豆瓣短评")}>
      <div className="eyebrow">
        {tr("豆瓣短评 ·")} {demo ? tr("示例预览") : account}
      </div>
      <h2>{label(film)}</h2>
      {preferredKey && !done && (
        <small>{tr("已保存到帧藏，尚未写入豆瓣。")}</small>
      )}
      {issue ? (
        <p role="alert">{tr(issue)}</p>
      ) : !state ? (
        <p role="status">{tr("正在核对豆瓣「看过」和原短评…")}</p>
      ) : (
        <>
          {!done && !confirming && (
            <>
              <div className="review-heading">
                <strong>
                  {tr("选择观影札记")}{" "}
                  <small>
                    {tr("已选")} {chosen.size} / {plan.choices.length}
                  </small>
                </strong>
                <label>
                  <input
                    type="checkbox"
                    checked={datesOnly}
                    disabled={busy}
                    onChange={(e) => setDatesOnly(e.target.checked)}
                  />
                  {tr("只写日期")}
                </label>
              </div>
              <div className="review-choices">
                {plan.choices.map((row) => {
                  const reason = row.keepNote
                    ? "保留原文"
                    : row.existing
                      ? "已写入"
                      : row.invalid
                        ? "格式不兼容"
                        : row.conflict
                          ? "请核对"
                          : "";
                  return (
                    <label key={row.key} title={row.line}>
                      <input
                        type="checkbox"
                        checked={chosen.has(row.key)}
                        disabled={busy || !!reason}
                        onChange={(e) => {
                          const next = new Set(chosen);
                          if (e.target.checked) next.add(row.key);
                          else next.delete(row.key);
                          setChosen(next);
                        }}
                      />
                      <time dateTime={row.date}>
                        {row.date.replaceAll("-", ".")}
                      </time>
                      <span>
                        {tr(row.kind)} · {row.note || tr("只记日期")}
                      </span>
                      <small>
                        {tr(reason) ||
                          (row.dateOnly
                            ? tr("补写札记")
                            : row.original
                              ? tr("更新")
                              : tr("新增"))}
                      </small>
                    </label>
                  );
                })}
              </div>
              {plan.choices.some((row) => row.conflict) && (
                <small>
                  {tr(
                    "日期不一致或同日有多次重看，无法确定对应记录，请先在豆瓣核对。",
                  )}
                </small>
              )}
            </>
          )}
          {!done && updates.length > 0 && (
            <div className="review-changes">
              {datesOnly ? (
                <small>{tr("只写日期不会改动已写入的札记。")}</small>
              ) : (
                <>
                  <small>{tr("将更新以下豆瓣原文")}</small>
                  {updates.map((row) => (
                    <p key={row.key}>{row.original}</p>
                  ))}
                </>
              )}
            </div>
          )}
          <div className="review-heading">
            <strong>{done ? tr("已保存的短评") : tr("完整短评预览")}</strong>
            <span className={over > 0 ? "accent" : ""} role="status">
              {text.length} / {snapshot.limit}
            </span>
          </div>
          <div className="review-preview">
            {text || tr("请勾选要写入的观影札记")}
          </div>
          {plan.marked && preview && !done && (
            <small>
              {tr("写入时会将旧札记转为简版，保留日期和文字，分类只留在本机。")}
            </small>
          )}
          {over > 0 && (
            <p role="alert">
              {tr("超出")} {over}{" "}
              {tr("字。请减少勾选或只写日期，原文不会被截断。")}
            </p>
          )}
          {done ? (
            <p role="status" className="review-success">
              <Check /> {tr("已写入豆瓣 ·")}{" "}
              {snapshot.privateMark ? tr("仅自己可见") : tr("公开可见")}{" "}
              {tr("· 未发广播")}
            </p>
          ) : demo ? (
            <p>{tr("仅作格式预览，不会写入豆瓣。")}</p>
          ) : (
            <div
              className={
                snapshot.privateMark
                  ? "review-privacy"
                  : "review-privacy public"
              }
            >
              {snapshot.privateMark ? <LockSimple /> : <GlobeHemisphereWest />}
              <span>
                {snapshot.privateMark ? tr("仅自己可见") : tr("公开可见")}{" "}
                {tr("· 不发广播或微博")}
              </span>
              <small>
                {confirming
                  ? tr(
                      "即使不发广播，其他人也能看到你选中的观影札记。确认公开写入吗？",
                    )
                  : snapshot.privateMark
                    ? tr("保留原短评、评分和标签。夹笺不会写入。")
                    : tr(
                        "原短评为公开状态，写入后所选记录也会公开。不会更改可见性。",
                      )}
              </small>
            </div>
          )}
        </>
      )}
      <div className="footer">
        {subjectId && !demo && (
          <a
            href={"https://movie.douban.com/subject/" + subjectId + "/"}
            target="_blank"
            rel="noopener noreferrer"
          >
            {tr("豆瓣条目")} <ArrowUpRight size={15} />
          </a>
        )}
        {confirming && !done && !issue ? (
          <button
            key="edit"
            className="review-cancel"
            disabled={busy}
            autoFocus
            onClick={() => confirm(false)}
          >
            {tr("返回修改")}
          </button>
        ) : (
          <button
            key="cancel"
            className="review-cancel"
            disabled={busy}
            onClick={cancel}
          >
            {done || issue || demo ? tr("返回记录") : tr("取消")}
          </button>
        )}
        {state &&
          !issue &&
          !demo &&
          !done &&
          (confirming ? (
            <button
              key="public-confirm"
              className="primary review-confirm"
              disabled={blocked}
              onClick={(event) => {
                if (!(event.detail > 1)) submit();
              }}
            >
              {busy ? tr("正在写入…") : tr("确认公开写入")}
            </button>
          ) : (
            <button
              key="preview-submit"
              className="primary review-submit"
              disabled={blocked}
              onClick={submit}
            >
              {busy
                ? tr("正在写入…")
                : snapshot.privateMark
                  ? tr("写入豆瓣")
                  : tr("继续确认")}
            </button>
          ))}
      </div>
    </section>
  );
}
