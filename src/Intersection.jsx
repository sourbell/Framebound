import { Check, Plus, X } from "@phosphor-icons/react";
import { pad, rankLabel } from "./collection.js";
import { polls } from "./polls.js";
import "./intersection.css";

const sources = ["criterion", ...Object.keys(polls)];
export const sourceName = (id) =>
  id === "criterion"
    ? "CC"
    : polls[id].brand === "BFI"
      ? "BFI " + polls[id].name
      : "TSPDT";

const sourceId = (poll) =>
  poll ? sources.find((id) => polls[id] === poll) : "criterion";

export function IntersectionPanel({
  id,
  poll,
  selection,
  toggle,
  change,
  matches,
  filtered,
  month,
  state,
  watchState,
  collapse,
}) {
  const base = sourceId(poll);
  const others = sources.filter((key) => key !== base);
  const seen = matches.filter((row) => row.entry).length;
  const counts = {
    全部: matches.length,
    已看: seen,
    未看: matches.length - seen,
    想看: matches.filter((row) => row.wished).length,
  };
  return (
    <section
      className="intersection-panel"
      id={id}
      aria-label="片单交集"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          collapse();
        }
      }}
    >
      <div
        className="intersection-sources"
        role="group"
        aria-label="勾选要同时收录的片单"
      >
        <span className="intersection-base" title="当前片单">
          {sourceName(base)} <span aria-hidden="true">∩</span>
        </span>
        <div className="intersection-options">
          {others.map((key) => {
            const active = selection.includes(key);
            const Icon = active ? Check : Plus;
            return (
              <button
                key={key}
                data-source={key}
                aria-pressed={active}
                onClick={() => toggle(key)}
              >
                <Icon size={15} weight="bold" aria-hidden="true" />
                {sourceName(key)}
              </button>
            );
          })}
        </div>
        <button
          className="intersection-all"
          onClick={() => change(others)}
          disabled={selection.length === others.length}
        >
          四榜交集
        </button>
        <button
          className="intersection-reset"
          disabled={!selection.length}
          onClick={() => change([])}
        >
          重置交集
        </button>
        <button
          className="intersection-collapse"
          aria-label="收起片单交集"
          onClick={collapse}
        >
          <X size={18} />
        </button>
      </div>
      {selection.length ? (
        <div className="intersection-results">
          <span className="intersection-count" role="status" aria-atomic="true">
            {filtered ? "符合条件" : "共同收录"}{" "}
            <strong>{matches.length}</strong> 部
          </span>
          <div role="group" aria-label="交集观看状态">
            {Object.entries(counts).map(([name, count]) => (
              <button
                key={name}
                data-state={name}
                aria-pressed={state === name}
                title={
                  month && (name === "未看" || name === "想看")
                    ? "切换后将清除观看月份"
                    : undefined
                }
                onClick={() => watchState(name)}
              >
                {name} {name !== "全部" && !month && <b>{count}</b>}
              </button>
            ))}
          </div>
          <span className="intersection-note">
            {(!poll || selection.includes("criterion")) && "含套内单片 · "}=
            表示并列
          </span>
        </div>
      ) : (
        <p>选择一份或多份片单，找出它们和当前片单共同收录的电影。</p>
      )}
    </section>
  );
}

// The main row already displays the current list's rank or Spine.
export function CrossRanks({ film, locations, poll }) {
  const current = sourceId(poll);
  return (
    <small className="cross-ranks">
      {locations.map(({ source, row, target }) => {
        if (source === current) return null;
        if (!row)
          return (
            <span key={source}>
              CC {film.parentSpine && "套内 "}
              <b>#{pad(target)}</b>
            </span>
          );
        const other = polls[source];
        return (
          <span
            key={source}
            title={sourceName(source) + " · " + rankLabel(row)}
          >
            {other.brand === "BFI" ? other.name.slice(0, -1) : other.brand}{" "}
            <b>
              {row.tied ? "=" : ""}
              {row.rank}
            </b>
          </span>
        );
      })}
    </small>
  );
}
