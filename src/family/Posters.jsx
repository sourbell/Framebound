import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  ImagesSquare,
  MagnifyingGlass,
  Check,
  ArrowClockwise,
  X,
  CaretRight,
} from "@phosphor-icons/react";
import { Cover } from "../MyCollection.jsx";
import { library, hosted } from "./runtime.js";
import { artUrl, posterRequest, posterStore, lookupFields } from "./posters.js";
import { subject } from "../../family/subject.mjs";
import "./posters.css";

const store = library && posterStore(library.settings);
export function coverMatch(item, filter) {
  const value = store.current(item);
  return filter === "chosen"
    ? value?.manual
    : !item.film && !item.show && !value?.path;
}
export function usePosterLibrary(data) {
  useEffect(() => {
    if (!data.syncedAt) return;
    const controller = new AbortController();
    const rows = data.synced.concat(data.syncedWishes).map((row) => ({
      ...lookupFields(row),
      id: row.id,
      kind: data.subjectTypes?.[row.id] || row.medium,
    }));
    store.warm(rows, !hosted, controller.signal);
    return () => controller.abort();
  }, [data.syncedAt, data.subjectTypes]);
}
function usePrint(item) {
  return useSyncExternalStore(
    (fn) => store.observe(item, fn),
    () => store.current(item),
  );
}
const preferred = (value, item) =>
  value?.manual || value?.checked || (!item.film && !item.show);
export function Print({ item }) {
  const value = usePrint(item);
  useEffect(() => {
    if (!value) store.enqueue(item, true);
  }, [item, value]);
  const path = artUrl(value?.path);
  return (
    <Cover
      item={item}
      custom={preferred(value, item) ? path : undefined}
      fill={path}
    />
  );
}
const langName = {
  zh: "中文",
  en: "英文",
  ja: "日文",
  ko: "韩文",
  fr: "法文",
  es: "西班牙文",
  de: "德文",
  it: "意大利文",
};
const kindName = { tv: "剧集", movie: "电影" };
export function Credits() {
  return (
    <div className="poster-credit">
      <a
        href="https://www.themoviedb.org/"
        target="_blank"
        rel="noreferrer"
        aria-label="TMDB 官网"
      >
        <img
          alt="TMDB"
          width="76"
          src="https://www.themoviedb.org/assets/v4/logos/v2/blue_short-8e7b30f73a4020692ccca9c88bafe5dcb6f8a62a4c6bc55cd9ba82bb2cd95f6c.svg"
        />
      </a>
      <span lang="en">
        This product uses the TMDB API but is not endorsed or certified by TMDB.
      </span>
    </div>
  );
}
export function Picker({ item, onChange }) {
  const current = usePrint(item);
  const [open, setOpen] = useState(false),
    [message, setMessage] = useState("");
  if (!item.id || !["film", "series"].includes(item.kind)) return null;
  const has = !!(item.film || item.show || current?.path);
  function finish(value, manual) {
    store.publish(item, value, { manual, force: true });
    onChange?.();
    setOpen(false);
    setMessage(manual ? "已保存到当前片库" : "已恢复默认封面");
  }
  return (
    <section className="poster-choice" aria-label="收藏封面">
      <button
        type="button"
        className="poster-toggle"
        aria-expanded={open}
        onClick={() => {
          setOpen(!open);
          setMessage("");
        }}
      >
        <ImagesSquare size={19} />
        <span>{has ? "更换封面" : "选择封面"}</span>
        <small role="status">
          {message ||
            (current?.manual
              ? "已自选"
              : current?.state === "error"
                ? "海报服务暂不可用"
                : !has && current
                  ? "待选择"
                  : "")}
        </small>
        {open ? <X size={16} /> : <CaretRight size={16} />}
      </button>
      {open && (
        <Editor key={item.key} item={item} current={current} finish={finish} />
      )}
    </section>
  );
}

function Editor({ item, current, finish }) {
  const info = subject(lookupFields(item));
  const [type, setType] = useState(current?.type || info.type);
  const [query, setQuery] = useState(info.names[0]);
  const [results, setResults] = useState(null),
    [selected, setSelected] = useState(null),
    [art, setArt] = useState(null);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [bad, setBad] = useState({});
  const pending = useRef();
  const [variant, setVariant] = useState(null);
  const [season, setSeason] = useState(info.season);
  function reset() {
    pending.current?.abort();
    setResults(null);
    setSelected(null);
    setArt(null);
    setVariant(null);
    setError("");
    setBusy(false);
  }
  async function run(body, done) {
    pending.current?.abort();
    const next = new AbortController();
    pending.current = next;
    setBusy(true);
    setError("");
    try {
      const data = await posterRequest(body, next.signal);
      if (!next.signal.aborted) done(data);
    } catch (e) {
      if (!next.signal.aborted)
        setError(
          /[\u4e00-\u9fff]/.test(e.message)
            ? e.message
            : "海报暂时不可用，请稍后重试。",
        );
    } finally {
      if (!next.signal.aborted) setBusy(false);
    }
  }
  function search(value = query, t = type) {
    reset();
    if (value.trim())
      run({ op: "search", type: t, query: value.trim() }, ({ items }) => {
        setResults(
          [...items].sort(
            (a, b) =>
              Number(b.year === item.year) - Number(a.year === item.year),
          ),
        );
      });
  }
  function browse(hit, n = season) {
    const which = hit.type === "tv" ? n : 0;
    setSeason(which);
    setSelected(hit);
    setArt(null);
    setVariant(null);
    run(
      { op: "art", type: hit.type, id: hit.id, season: which },
      ({ item }) => {
        if (!item?.posters?.length)
          setError(
            which
              ? "这一季还没有可用的海报。可切换季数，或查看全剧海报。"
              : "暂无其他海报，请选择其他条目。",
          );
        setArt(item);
      },
    );
  }
  useEffect(() => {
    if (current?.id && current.type)
      browse(
        { id: current.id, type: current.type, title: item.title },
        current.special ? -1 : current.season || 0,
      );
    else search();
    return () => pending.current?.abort();
  }, []);
  const choices = art?.posters || [];
  const save = () => {
    try {
      finish(
        {
          type: selected.type,
          id: selected.id,
          path: variant,
          state: "found",
          season,
        },
        true,
      );
    } catch (e) {
      setError(e.message);
    }
  };
  return (
    <div className="poster-editor">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          search();
        }}
      >
        <select
          aria-label="在 TMDB 搜索的类型"
          value={type}
          onChange={(e) => {
            setType(e.target.value);
            search(query, e.target.value);
          }}
        >
          <option value="movie">电影</option>
          <option value="tv">剧集</option>
        </select>
        <input
          type="search"
          aria-label="在 TMDB 搜索片名"
          value={query}
          maxLength={200}
          onChange={(e) => {
            setQuery(e.target.value);
            reset();
          }}
          placeholder="中文或原片名"
        />
        <button type="submit" disabled={!query.trim()} aria-label="查找海报">
          <MagnifyingGlass size={18} />
        </button>
      </form>

      {selected ? (
        <div className="poster-heading">
          <button onClick={() => (results ? resetToResults() : search())}>
            ‹ 重选条目
          </button>
          <span>
            {selected.title} {art?.year || selected.year || ""}
          </span>
          {selected.type === "tv" && (
            <select
              aria-label="选择季数"
              value={season}
              onChange={(e) => browse(selected, Number(e.target.value))}
            >
              <option value="0">全剧</option>
              <option value="-1">特别篇</option>
              {Array.from(
                {
                  length: Math.max(
                    info.season,
                    season,
                    12,
                    ...(art?.seasons || []).filter((n) => n <= 99),
                  ),
                },
                (_, i) => (
                  <option key={i} value={i + 1}>
                    第 {i + 1} 季
                  </option>
                ),
              )}
            </select>
          )}
        </div>
      ) : (
        <div className="poster-alias">
          {info.names
            .slice(0, 3)
            .filter((n) => n !== query)
            .map((n) => (
              <button
                key={n}
                onClick={() => {
                  setQuery(n);
                  search(n);
                }}
              >
                {n}
              </button>
            ))}
        </div>
      )}
      {busy && <p role="status">正在查找海报…</p>}
      {error && <p role="alert">{error}</p>}
      {!selected && results?.length === 0 && (
        <p>未找到对应条目，试试原片名或其他译名。</p>
      )}
      {!selected && results?.length > 0 && (
        <div className="poster-hits">
          {results.map((hit) => (
            <button key={hit.id} onClick={() => browse(hit)}>
              {hit.path && !bad[hit.path] ? (
                <img
                  loading="lazy"
                  src={artUrl(hit.path)}
                  alt=""
                  onError={() =>
                    setBad((old) => ({ ...old, [hit.path]: true }))
                  }
                />
              ) : (
                <span />
              )}
              <span>
                <b>{hit.title}</b>
                <small>
                  {[
                    hit.year,
                    kindName[hit.type],
                    hit.original !== hit.title && hit.original,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </small>
              </span>
              <CaretRight size={16} />
            </button>
          ))}
        </div>
      )}

      {selected && choices.length > 0 && (
        <>
          <div className="poster-options">
            {choices.map(({ path, lang }, i) => (
              <button
                key={path}
                title={langName[lang] || lang || "海报 " + (i + 1)}
                aria-label={
                  "选择海报 " + (i + 1) + " " + (langName[lang] || "")
                }
                aria-pressed={variant === path}
                disabled={!!bad[path]}
                onClick={() => setVariant(path)}
              >
                {bad[path] ? (
                  <small>加载失败</small>
                ) : (
                  <img
                    src={artUrl(path)}
                    alt=""
                    loading="lazy"
                    onError={() => setBad((old) => ({ ...old, [path]: true }))}
                  />
                )}
                {variant === path ? (
                  <i>
                    <Check size={14} weight="bold" />
                  </i>
                ) : preferred(current, item) && current?.path === path ? (
                  <small>当前</small>
                ) : null}
              </button>
            ))}
          </div>
          <div className="poster-confirm">
            <span>仅更换你在「我的收藏」中的封面</span>
            <button
              disabled={!variant || bad[variant]}
              className="family-main"
              onClick={save}
            >
              保存封面
            </button>
          </div>
        </>
      )}
      {current?.manual && (
        <button
          className="poster-restore"
          disabled={busy}
          onClick={() => {
            if (!current.fallback)
              return run({ op: "match", row: lookupFields(item) }, (value) =>
                finish(value, false),
              );
            try {
              finish({ ...current.fallback, at: Date.now() }, false);
            } catch (e) {
              setError(e.message);
            }
          }}
        >
          <ArrowClockwise size={15} />
          恢复默认封面
        </button>
      )}
      <Credits />
    </div>
  );
  function resetToResults() {
    pending.current?.abort();
    setSelected(null);
    setBusy(false);
    setArt(null);
    setVariant(null);
    setError("");
  }
}
