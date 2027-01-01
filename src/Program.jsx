import { useText } from "./Language.jsx";
import { useId, useLayoutEffect, useRef, useState } from "react";
import {
  CaretDown,
  CaretRight,
  CheckCircle,
  MagnifyingGlass,
} from "@phosphor-icons/react";
import {
  filmKey,
  matchingMembers,
  memberViewing,
  pad,
  stamp,
} from "./collection.js";
import { MemberPlayers } from "./Player.jsx";
import { programFilm } from "./catalogue.js";
import { Thumbnail } from "./Thumbnail.jsx";

const preview = 6;

export function Program({ film, index, collection, state, choose }) {
  const tr = useText();
  const [query, setQuery] = useState(state.query || "");
  const [expanded, setExpanded] = useState(state.expanded || false);
  const listId = useId();
  const returning = useRef(null);
  const heading = useRef(null);
  useLayoutEffect(() => {
    if (!state.focusMember) return;
    const frame = requestAnimationFrame(() => {
      returning.current?.focus({ preventScroll: true });
      returning.current?.scrollIntoView({ block: "nearest" });
    });
    return () => cancelAnimationFrame(frame);
  }, [state.focusMember]);
  const members = film.program.map((part, i) => ({
    part,
    order: i + 1,
    seen: memberViewing(part, collection),
  }));
  const viewed = members.filter((row) => row.seen).length;
  const long = members.length > preview;
  const searching = !!query.trim();
  const matches = searching && new Set(matchingMembers(film.program, query));
  const visible = searching
    ? members.filter(({ part }) => matches.has(part))
    : expanded
      ? members
      : members.slice(0, preview);
  return (
    <section className="program" aria-label={tr("套装收录片目")}>
      <div className="program-head" ref={heading}>
        <h3>
          {tr("收录片目")}{" "}
          <span>
            {members.length} {tr("部")}
          </span>
        </h3>
        {viewed > 0 && (
          <span className="program-seen">
            <CheckCircle weight="fill" size={16} />
            {tr("已看")} {viewed} {tr("部")}
          </span>
        )}
      </div>
      {(long || state.query) && (
        <label className="program-find">
          <MagnifyingGlass size={18} />
          <input
            type="search"
            value={query}
            placeholder={tr("在本套中查找片名或年份")}
            aria-label={tr("在本套中查找片名或年份")}
            onChange={(e) => setQuery(e.target.value)}
          />
          <span role="status">
            {searching && tr("匹配 ") + visible.length + tr(" 部")}
          </span>
        </label>
      )}
      <ol id={listId}>
        {visible.map(({ part, order, seen }) => {
          const key = filmKey(part);
          const work = programFilm(index, part);
          return (
            <li key={key} value={order}>
              <span className="program-number" aria-hidden="true">
                {String(order).padStart(2, "0")}
              </span>
              {work && <Thumbnail film={work} />}
              <button
                ref={key === state.focusMember ? returning : null}
                onClick={() => choose(key, query, expanded)}
              >
                <span className="program-name">
                  <span lang="en">{part.title}</span>
                  {part.zh && <span>{part.zh}</span>}
                  {seen && (
                    <span className="program-seen">
                      <CheckCircle size={14} weight="fill" />
                      {tr("已看")}
                      {seen.date && " · " + stamp(seen.date)}
                    </span>
                  )}
                </span>
                <time>{part.year}</time>
                <span className="program-action">
                  {part.spine ? "#" + pad(part.spine) : tr("单片记录")}{" "}
                  <CaretRight size={16} />
                </span>
              </button>
              {!part.spine && <MemberPlayers film={part} />}
            </li>
          );
        })}
      </ol>
      {searching && !visible.length && (
        <p className="hint">
          {tr("本套中没有匹配的片目。")}
          <button className="underline" onClick={() => setQuery("")}>
            {tr("清除筛选")}
          </button>
        </p>
      )}
      {long && !searching && (
        <button
          className="program-more"
          aria-controls={listId}
          aria-expanded={expanded}
          onClick={() => {
            if (expanded) heading.current?.scrollIntoView({ block: "nearest" });
            setExpanded(!expanded);
          }}
        >
          {expanded
            ? tr("收起片单")
            : tr("展开全部 ") + members.length + tr(" 部")}{" "}
          <CaretDown size={16} />
        </button>
      )}
    </section>
  );
}
