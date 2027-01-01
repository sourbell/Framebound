import { useText } from "./Language.jsx";
import { useState } from "react";
import { Minus, Plus, ArrowRight } from "@phosphor-icons/react";
import { Panel } from "./Diary.jsx";
import { SeriesCover } from "./SeriesDetail.jsx";
import { episodeInfo, saveEpisode, seasonName } from "./series.js";

export function EpisodeProgress({
  cloud,
  show,
  record,
  original,
  save,
  close,
  finish,
}) {
  const tr = useText();
  const [value, setValue] = useState(String(record.episode || 1));
  const [error, setError] = useState("");
  const [clearing, setClearing] = useState(false);
  const { total, split } = episodeInfo(show, record);
  const n = Number(value);
  const valid = Number.isInteger(n) && n >= 1 && n <= 9999;
  const title = show.cn + " · " + tr(seasonName(show, record.n));
  function submit(e) {
    e.preventDefault();
    if (!valid && !clearing)
      return setError("请输入 1 到 9999 之间的整数集数。");
    try {
      if (
        save(saveEpisode(original, show, record.n, clearing ? 0 : n), original)
      )
        close();
      else setError("保存失败，请重新核对本季记录。");
    } catch (e) {
      setError(e.message);
    }
  }
  return (
    <Panel
      title={tr("记进度 · ") + title}
      close={clearing ? () => setClearing(false) : close}
    >
      <form className="tv-form tv-diary tv-episode" onSubmit={submit}>
        <div className="eyebrow">{tr("SERIES / 在追")}</div>
        <div className="tv-pair">
          <SeriesCover
            show={show}
            season={record.n}
            syncedPoster={record.poster}
          />
          <div>
            <h2>{title}</h2>
            <small>
              {total ? tr("共 {0} 集（参考）", total) : tr("总集数待核实")}
              {split ? tr(" · 各版本分集不同") : ""}
            </small>
          </div>
        </div>
        {clearing ? (
          <p>
            {tr(
              "清除{0}的第 {1} 集进度？不影响札记和豆瓣记录。",
              cloud ? tr("帧藏") : tr("本机"),
              record.episode,
            )}
          </p>
        ) : (
          <>
            <label htmlFor="tv-episode">{tr("已看完第几集？")}</label>
            <div className="tv-stepper">
              <button
                type="button"
                aria-label={tr("少一集")}
                disabled={!valid || n < 2}
                onClick={() => setValue(String(n - 1))}
              >
                <Minus />
              </button>
              <input
                id="tv-episode"
                type="number"
                inputMode="numeric"
                min="1"
                max="9999"
                step="1"
                required
                value={value}
                autoFocus
                onFocus={(e) => e.currentTarget.select?.()}
                onChange={(e) => {
                  setValue(e.target.value);
                  setError("");
                }}
              />
              <button
                type="button"
                aria-label={tr("多一集")}
                disabled={n >= 9999}
                onClick={() => setValue(String((valid ? n : 0) + 1))}
              >
                <Plus />
              </button>
            </div>
            <small role="status">
              {valid && (!total || n < total)
                ? tr("下次从第 {0} 集继续。", n + 1)
                : ""}
              {cloud ? tr("进度随账号同步") : tr("进度只存本机")}
              {tr("，不会自动标为看过。")}
            </small>
            <button type="button" className="tv-finish" onClick={finish}>
              {tr("已看完，补记日期")} <ArrowRight size={17} />
            </button>
          </>
        )}
        {error && <p role="alert">{tr(error)}</p>}
        <div className="footer">
          {!!record.episode && !clearing && (
            <button
              type="button"
              className="delete"
              onClick={() => setClearing(true)}
            >
              {tr("清除进度")}
            </button>
          )}
          <button
            type="button"
            onClick={clearing ? () => setClearing(false) : close}
          >
            {tr("取消")}
          </button>
          <button type="submit" className="primary">
            {clearing ? tr("确认清除") : tr("保存进度")}
          </button>
        </div>
      </form>
    </Panel>
  );
}
