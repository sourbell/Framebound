import { useText, LanguageMenu } from "./Language.jsx";
import { useCallback, useEffect, useState, useRef, useMemo } from "react";
import {
  ArrowUpRight,
  FilmSlate,
  MagnifyingGlass,
  MoonStars,
  IconContext,
} from "@phosphor-icons/react";
import {
  filmKey,
  indexCatalog,
  library,
  blank,
  sample,
  label,
  filmFor,
  setRewatchSlip,
} from "./collection.js";
import { pollIndex, polls } from "./polls.js";
import { imprintTarget } from "./imprintTarget.js";
import { lastFilms } from "./lastFilm.js";
import { CollectionPicker } from "./CollectionPicker.jsx";
import { MyCollection } from "./MyCollection.jsx";
import { SeriesShelf } from "./SeriesShelf.jsx";
import { rowKey, seriesLibrary } from "./series.js";
import { Hero, Atlas, external } from "./Film.jsx";
import { PulledCase } from "./Sleeve.jsx";
import { FilmIndex } from "./Index.jsx";
import { Timeline, Record, Panel } from "./Diary.jsx";
import { ReviewPanel } from "./ReviewPanel.jsx";
import { journalRows } from "./reviewText.js";
import { Tonight } from "./Tonight.jsx";
import { DirectorLink, DirectorRoom } from "./DirectorRoom.jsx";
import { directorIndex } from "./directors.js";
import { Journey } from "./Journey.jsx";
import {
  Anniversary,
  AnniversaryTrigger,
  useAnniversaries,
} from "./Anniversary.jsx";
import { PlayerPreference } from "./Player.jsx";
import { FullSynopsis } from "./Synopsis.jsx";
import { subjectFor } from "./synopsis.js";
import { DataPanel } from "./DataPanel.jsx";
import {
  firstWatch,
  markSucceeded,
  setWish,
  writeTarget,
} from "./doubanSync.js";
import {
  FirstSync,
  MarkFeedback,
  MarkToggle,
  WishConfirm,
} from "./DoubanControls.jsx";
import { useFirstSync } from "./useFirstSync.js";

import {
  bridge,
  installed,
  loadCatalog,
  onChange,
  settings,
  tab,
} from "./runtime.js";
const key = (profile) => "afterimage.v1." + profile;
const returnFilm = key("reconnectFilm");
const icons = { weight: "light", size: 20 };
const reduce = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export function Wordmark() {
  const tr = useText();
  // The userscript embeds the same PNG as a data URL in its favicon.
  const icon =
    document.querySelector('link[rel="icon"]')?.href ?? "/art/icon.png";
  return (
    <strong className="wordmark">
      <span className="wordmark-icon">
        <img src={icon} alt="" draggable="false" />
      </span>
      <span>{tr("帧藏")}</span>
      <span lang="en">Framebound</span>
    </strong>
  );
}

function storage(k, fallback) {
  try {
    const value = settings.getItem(key(k));
    return value ? JSON.parse(value) : fallback();
  } catch {
    return fallback();
  }
}

export function App({ family }) {
  const tr = useText();
  const [catalog, setCatalog] = useState(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let live = true;
    loadCatalog()
      .then((rows) => {
        if (!rows.length) throw Error();
        if (live) setCatalog(rows);
      })
      .catch(() => {
        if (live) setError(true);
      });
    return () => {
      live = false;
    };
  }, []);
  if (error)
    return (
      <div className="empty">
        {tr("目录暂时无法加载。")}
        <button onClick={() => location.reload()}>{tr("重试")}</button>
      </div>
    );
  if (!catalog)
    return (
      <div className="loading" aria-label={tr("正在打开图谱")}>
        <Wordmark />
      </div>
    );
  return (
    <IconContext.Provider value={icons}>
      <Collection catalog={catalog} family={family} />
    </IconContext.Provider>
  );
}

function Collection({ catalog, family }) {
  const tr = useText();
  const ccIndex = useMemo(() => indexCatalog(catalog), [catalog]);
  const directors = useMemo(() => directorIndex(ccIndex), [ccIndex]);
  const [launch] = useState(() => {
    if (!installed && new URLSearchParams(location.search).has("spine"))
      return { source: "criterion" };
    const last = storage("catalogueSource", () => "criterion");
    const source =
      typeof last === "string" && Object.hasOwn(polls, last)
        ? last
        : "criterion";
    return (
      imprintTarget(location.hash, source, directors.index) ?? {
        source,
        series: last === "series",
      }
    );
  });
  const [source, setSource] = useState(launch.source);
  const poll = polls[source];
  const index = useMemo(
    () => (poll ? pollIndex(poll, ccIndex) : ccIndex),
    [poll, ccIndex],
  );
  const [profile, setProfile] = useState(() =>
    installed ? "personal" : storage("mode", () => "demo"),
  );
  const [data, setData] = useState(() =>
    storage(profile, () => (profile === "demo" ? sample(catalog) : blank())),
  );
  const firstSync = useFirstSync(data);
  const collection = useMemo(() => library(data, index), [data, index]);
  const slips = useMemo(
    () => lastFilms(catalog, index, collection),
    [catalog, index, collection],
  );
  const works = index.films ?? catalog;
  const history = useMemo(
    () =>
      poll
        ? new Map([...collection.history, ...collection.memberHistory])
        : collection.history,
    [poll, collection],
  );
  const pendingWishes = collection.wishes;
  // Keep only the film position in this tab. Never persist a write request
  // or put an account, diary data or pending action in the Douban URL.
  const [resume] = useState(() => {
    if (launch.id) return index.byId.get(launch.id);
    if (!installed || !tab) return;
    try {
      const saved = JSON.parse(tab.getItem(returnFilm));
      if (saved?.room) {
        const work =
          directors.index.byNumber.get(saved.key) ??
          directors.index.members.get(saved.key);
        if (
          work &&
          (saved.room === "anniversary" || directors.byFilm.has(saved.key))
        )
          return { roomFilm: work, anniversary: saved.room === "anniversary" };
        return;
      }
      if (saved?.source !== source) return;
      if (poll) return works.find((f) => filmKey(f) === saved.key);
      return index.byNumber.get(saved.key) ?? index.members.get(saved.key);
    } catch {
      return;
    }
  });
  const [series, setSeries] = useState(!!launch.series && !resume);
  useEffect(() => {
    if (!installed || !tab) return;
    try {
      tab.removeItem(returnFilm);
    } catch {
      // The diary is independent of optional tab navigation state.
    }
  }, []);
  const [selection, setSelection] = useState(() => {
    if (!poll && launch.id && resume?.parentSpine)
      return { criterion: resume.parentSpine };
    if (resume && !resume.roomFilm) return { [source]: filmKey(resume) };
    // Local preview links open a specific edition without writing to the diary.
    if (!installed) {
      const requested = Number(
        new URLSearchParams(location.search).get("spine"),
      );
      if (ccIndex.byNumber.has(requested)) return { criterion: requested };
    }
    const last = (poll ? library(data, ccIndex) : collection).records[0];
    return { criterion: last?.spine ?? last?.parentSpine ?? 147 };
  });
  const selectedWork = selection[source] ?? filmKey(works[0]);
  // A standalone poster can belong to a shared box on the CC shelf.
  const selected = poll
    ? selectedWork
    : (index.members.get(selectedWork)?.parentSpine ?? selectedWork);
  const [shelfStep, setShelfStep] = useState(null);
  const [panel, setPanel] = useState(() =>
    resume?.roomFilm
      ? { view: "film", roomFilm: resume.roomFilm }
      : !poll && resume?.memberKey
        ? { view: "film", memberKey: resume.memberKey }
        : launch.diary && resume
          ? { view: "film" }
          : null,
  );
  const [room, setRoom] = useState(() =>
    resume?.roomFilm && !resume.anniversary ? { film: resume.roomFilm } : null,
  );
  const [anniversary, setAnniversary] = useState(!!resume?.anniversary);
  const allLibrary = useMemo(
    () => library(data, directors.index),
    [data, directors],
  );
  const calendar = useAnniversaries(allLibrary.records);
  const [journey, setJourney] = useState(false);
  const [inArchive, setInArchive] = useState(!!family?.startInArchive);
  const archiveView = useRef(family?.initialView ?? {});
  const previousShelf = useRef({});
  const [search, setSearch] = useState(false);
  const [browsing, setBrowsing] = useState(false);
  const [raised, setRaised] = useState(false);
  const [pulled, setPulled] = useState(null);
  const caseMotion = useRef(null);
  const [message, setMessage] = useState("");
  const alertTimer = useRef(),
    catalogRef = useRef();
  const film = index.byNumber.get(selected) ?? index.members.get(selected);
  const entries = history.get(selected) || [];
  const panelFilm =
    panel?.roomFilm ??
    panel?.pollFilm ??
    (panel?.memberKey ? index.members.get(panel.memberKey) : film);
  const activeLibrary = panel?.roomFilm ? allLibrary : collection;
  const panelEntries =
    (panelFilm.memberKey
      ? activeLibrary.memberHistory.get(panelFilm.memberKey)
      : activeLibrary.history.get(panelFilm.spine)) || [];
  const wishKey = filmKey(panelFilm);
  const rewatchSlip = data.rewatchSlips?.[wishKey] ?? "";
  const wished = activeLibrary.wishes.includes(wishKey);
  const canMark = !!(installed && bridge?.mark && profile === "personal");
  const syncEnabled = data.markDouban !== false;
  const subjectId = useMemo(
    () => writeTarget(data, activeLibrary, panelFilm),
    [data, activeLibrary, panelFilm],
  );
  const [markStatus, setMarkStatus] = useState(null);
  const [reviewBusy, setReviewBusy] = useState(false);
  const writing = useRef(false);
  const available = canMark && !!subjectId && !!data.account;
  const localWish =
    available &&
    wished &&
    data.wishes.includes(wishKey) &&
    !data.syncedWishes?.some((row) => row.id === subjectId);
  const unavailable = family
    ? family.cloud
      ? "同步到你的帧藏账号，不会写回豆瓣。"
      : "家庭版仅保存在这个浏览器，不会写回豆瓣。"
    : !subjectId
      ? "未关联唯一豆瓣条目，仅保存在帧藏。"
      : "请先在「我的数据」确认导入，绑定豆瓣账号。";
  useEffect(
    () => () => {
      clearTimeout(alertTimer.current);
    },
    [],
  );
  useEffect(() => {
    if (journey || series || inArchive) return;
    const scroll = () => {
      setBrowsing(
        catalogRef.current?.getBoundingClientRect().top <=
          document.querySelector("header").offsetHeight + 8,
      );
      setRaised(window.scrollY > 10);
    };
    scroll();
    window.addEventListener("scroll", scroll, { passive: true });
    return () => window.removeEventListener("scroll", scroll);
  }, [journey, source, series, inArchive]);
  useEffect(() => {
    if (series || inArchive) return;
    const keydown = (e) => {
      if (
        panel ||
        room ||
        anniversary ||
        document.querySelector("[popover]:popover-open") ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)
      )
        return;
      if (e.key === "/") {
        e.preventDefault();
        browse(true);
      }
      if (e.key === "Escape") {
        if (journey) return home();
        setSearch(false);
        if (pulled) returnCase();
      }
    };
    document.addEventListener("keydown", keydown);
    return () => document.removeEventListener("keydown", keydown);
  }, [panel, pulled, journey, room, anniversary, series, inArchive]);
  function returnCase() {
    const focused = document.activeElement;
    const finish = () => {
      setPulled(null);
      if (document.activeElement === focused && focused?.closest(".edition"))
        pulled?.focus({ preventScroll: true });
    };
    if (caseMotion.current && !reduce()) caseMotion.current(finish);
    else finish();
  }
  function notice(s) {
    setMessage(s);
    clearTimeout(alertTimer.current);
    alertTimer.current = setTimeout(() => setMessage(""), 3000);
  }
  function commit(value, mode = profile) {
    try {
      settings.setItem(key(mode), JSON.stringify(value));
      if (!installed) settings.setItem(key("mode"), JSON.stringify(mode));
    } catch {
      notice("保存失败，请检查浏览器的本地存储空间。");
      return false;
    }
    setData(value);
    setProfile(mode);
    return true;
  }
  // Make the setting and confirmed writes visible to other open archive tabs.
  const watchPersonal = canMark || !!family;
  useEffect(() => {
    if (!watchPersonal) return;
    return onChange(key("personal"), () => {
      setData(storage("personal", blank));
      setMarkStatus((status) => (status?.busy ? status : null));
    });
  }, [watchPersonal]);
  const dismissSearch = useCallback(() => setSearch(false), []);
  const select = useCallback(
    (n) => {
      setSelection((previous) => ({ ...previous, [source]: n }));
      setPulled(null);
    },
    [source],
  );
  function home() {
    setJourney(false);
    setPulled(null);
    setPanel(null);
    setSearch(false);
    requestAnimationFrame(() =>
      window.scrollTo({
        top: 0,
        behavior: journey || reduce() ? "instant" : "smooth",
      }),
    );
  }
  function enterArchive(seriesView) {
    previousShelf.current = { seriesView, y: window.scrollY || 0 };
    setPulled(null);
    setSearch(false);
    setInArchive(true);
    window.scrollTo(0, 0);
  }
  function setSubjectType(id, kind, original) {
    if (
      original !== data ||
      (installed &&
        JSON.stringify(storage(profile, blank)) !== JSON.stringify(data))
    ) {
      return false;
    }
    const subjectTypes = { ...data.subjectTypes };
    if (kind) subjectTypes[id] = kind;
    else delete subjectTypes[id];
    return commit({ ...data, subjectTypes });
  }
  function leaveArchive() {
    archiveView.current.y = window.scrollY;
    setInArchive(false);
    requestAnimationFrame(() => {
      window.scrollTo({
        top: previousShelf.current.y || 0,
        behavior: "instant",
      });
      document
        .querySelector(".archive-trigger")
        ?.focus({ preventScroll: true });
    });
  }
  function locateArchive(item, position) {
    archiveView.current.y = window.scrollY;
    if (position.source) {
      switchSource("series");
      previousShelf.current = {
        seriesView: {
          filter: { list: position.list },
          selection: {
            key: rowKey(item.show, position.source),
            season: item.season.n,
          },
        },
      };
    } else {
      switchSource(position.list, position.target);
      if (position.list === "criterion" && item.film.parentSpine)
        setPanel({ view: "film", memberKey: item.film.memberKey });
    }
  }
  function switchSource(next, target) {
    previousShelf.current = {};
    setInArchive(false);
    setRoom(null);
    setAnniversary(false);
    setPulled(null);
    if (target != null) {
      setSelection((previous) => ({ ...previous, [next]: target }));
      setShelfStep({ key: target, range: true });
    }
    setSeries(next === "series");
    if (next !== "series") setSource(next);
    setJourney(false);
    setSearch(false);
    setBrowsing(false);
    setRaised(false);
    setPanel(null);
    setMessage("");
    window.scrollTo({ top: 0, behavior: "instant" });
    if (target != null) {
      // The opener may have disappeared with the old list or the journey.
      requestAnimationFrame(() => {
        document
          .querySelector(".rail .current")
          ?.focus({ preventScroll: true });
      });
    }
    try {
      settings.setItem(key("catalogueSource"), JSON.stringify(next));
    } catch {
      // The switch still works with session-only preferences.
    }
  }
  function showJourney() {
    setPulled(null);
    setSearch(false);
    setJourney(true);
    window.scrollTo(0, 0);
  }
  function browse(withSearch = false) {
    setJourney(false);
    setSearch(withSearch);
    requestAnimationFrame(() => {
      catalogRef.current?.scrollIntoView({
        behavior: journey || reduce() ? "instant" : "smooth",
      });
      if (withSearch)
        catalogRef.current
          ?.querySelector("input")
          ?.focus({ preventScroll: true });
    });
  }
  function open(view, entry) {
    if (view === "data" && ["guest", "error"].includes(firstSync?.phase))
      firstSync.dismiss();
    setPanel({
      view,
      entry,
      roomFilm: panel?.roomFilm,
      original:
        watchPersonal && ["record", "note", "wish"].includes(view)
          ? data
          : undefined,
      pollFilm:
        panel?.pollFilm ??
        (poll
          ? entry && view === "note"
            ? filmFor(index, entry)
            : film
          : undefined),
      memberKey: entry?.memberKey ?? panel?.memberKey,
      from: panel?.view === "film" ? panel : null,
    });
  }
  function showDirector(target) {
    setRoom({ film: target, origin: panel });
    setPanel(null);
  }
  function directorLink(target) {
    const people = directors.byFilm.get(filmKey(target));
    if (!people?.length) return;
    return <DirectorLink people={people} open={() => showDirector(target)} />;
  }
  function cancel() {
    if (reviewBusy) return;
    if (panel?.parent) {
      if (!panel.parent.panel.roomFilm) select(panel.parent.spine);
      setPanel(panel.parent.panel);
    } else setPanel(panel?.from || null);
  }
  const choose = useCallback(
    (f, entry, query = "") => {
      if (f.poll) {
        select(filmKey(f));
        setPanel({ view: "film", pollFilm: f, entry });
        return;
      }
      select(filmKey(f));
      setPanel({
        view: "film",
        entry,
        query,
        memberKey: f.memberKey,
        parent: f.memberKey && {
          spine: f.parentSpine,
          panel: { view: "film", expanded: true, focusMember: f.memberKey },
        },
      });
    },
    [select],
  );
  function chooseMember(key, query, expanded) {
    const parent = {
      spine: selected,
      panel: { ...panel, query, expanded, focusMember: key },
    };
    if (panel.roomFilm) {
      const work =
        directors.index.byNumber.get(key) ?? directors.index.members.get(key);
      if (work) setPanel({ view: "film", parent, roomFilm: work });
      return;
    }
    if (typeof key === "number") select(key);
    setPanel({
      view: "film",
      parent,
      memberKey: typeof key === "string" ? key : undefined,
    });
  }
  function startSlip(target) {
    choose(target);
    setPanel((current) => ({ ...current, writingSlip: true }));
  }
  function markJob(interest, recordKey) {
    return {
      source,
      room: anniversary ? "anniversary" : !!panel?.roomFilm,
      account: data.account,
      id: subjectId,
      interest,
      key: wishKey,
      title: label(panelFilm),
      year: panelFilm.year,
      recordKey,
    };
  }
  async function sendMark(job) {
    if (!canMark || writing.current || !job.id || !job.account) return;
    writing.current = true;
    setMessage("");
    setMarkStatus({ busy: true, job });
    try {
      const result = await bridge.mark(job.account, job.id, job.interest);
      if (result?.interest !== job.interest)
        throw new Error("请先到豆瓣核对标记。");
      // Apply the receipt to the latest diary, never a pre-request snapshot.
      const latest = storage("personal", () => null);
      if (
        latest?.account !== job.account ||
        latest.bindings[job.id] !== data.bindings[job.id]
      )
        throw new Error("豆瓣已确认，片库绑定有变化，请重新导入。");
      const existingWatch = job.interest === "collect" && !result.changed;
      if (
        !commit(
          markSucceeded(
            latest,
            existingWatch ? { ...job, recordKey: null } : job,
          ),
        )
      )
        throw new Error("豆瓣已确认，请重新导入最新片单。");
      if (result.privacyUnconfirmed) {
        setMarkStatus({
          job,
          noRetry: true,
          error: "豆瓣已标记，但未确认「仅自己可见」。请到条目检查可见范围。",
        });
        return;
      }
      setMarkStatus(null);
      if (existingWatch) {
        notice("豆瓣已有「看过」，未改动原记录。请在导入后核对日期。");
        return;
      }
      const action = {
        wish: "已想看",
        unwish: "已取消想看",
        collect: "已看过",
      }[job.interest];
      notice(tr("《{0}》帧藏与豆瓣均{1}", job.title, tr(action)));
    } catch (error) {
      setMarkStatus({
        job,
        reload: error.code === "reload",
        error: error.message || "请到豆瓣核对标记。",
      });
    } finally {
      writing.current = false;
    }
  }
  function wish() {
    if (writing.current) return;
    if (available && syncEnabled) open("wish");
    else applyWish(false);
  }
  function applyWish(sync, syncOnly = false) {
    if (writing.current) return;
    if (panel?.view === "wish" && panel.original !== data) {
      cancel();
      notice("片库已在其他页面更新，请重新确认想看状态。");
      return;
    }
    if (syncOnly) {
      if (!localWish || !syncEnabled || panel?.view !== "wish") return;
      cancel();
      sendMark(markJob("wish"));
      return;
    }
    const linked = activeLibrary.matchedWishes.find(
      (r) => filmKey(r) === wishKey,
    );
    if (!commit(setWish(data, wishKey, !wished, linked?.id ?? subjectId)))
      return;
    if (panel?.view === "wish") cancel();
    setMarkStatus(null);
    if (sync && available) {
      sendMark(markJob(wished ? "unwish" : "wish"));
    } else {
      const message = wished ? "已移出想看" : "已加入想看";
      notice(
        !canMark
          ? message
          : !available && syncEnabled
            ? message + " · " + unavailable
            : message + " · 仅帧藏",
      );
    }
  }
  function writeSlip(text, original) {
    if (original !== rewatchSlip) {
      notice("夹笺已在其他页面更新，请取消后重新编辑。");
      return false;
    }
    if (!commit(setRewatchSlip(data, wishKey, text))) return false;
    notice(!text ? "夹笺已移除" : original ? "夹笺已更新" : "已为下次重看夹好");
    return true;
  }
  function previewReview(original = data, preferredKey) {
    setPanel({
      view: "review",
      roomFilm: panel.roomFilm,
      pollFilm: panel.pollFilm,
      memberKey: panel.memberKey,
      original,
      preferredKey,
      from:
        panel.view === "film"
          ? panel
          : (panel.from ?? { ...panel, view: "film", entry: undefined }),
    });
  }
  function save(record, remove = false, preview = false) {
    if (writing.current) {
      notice("正在同步上一条标记，请稍后保存。");
      return;
    }
    if (panel.original && panel.original !== data) {
      notice("片库已在其他页面变化，请核对记录后重新打开。");
      return;
    }
    const first = firstWatch(panel.entry, panelEntries.length, remove);
    const local = data.local.filter((r) => r.key !== record.key);
    if (!remove) local.unshift(record);
    const linked = activeLibrary.matchedWishes.find(
      (r) => filmKey(r) === wishKey,
    );
    const next =
      first && wished
        ? setWish(data, wishKey, false, linked?.id ?? subjectId)
        : data;
    // Move a slip only with its new viewing, never when editing a past note.
    const archive = !remove && !panel.entry && !first && record.rewatchSlip;
    const updated = archive ? setRewatchSlip(next, wishKey, "") : next;
    const stored = { ...updated, local };
    if (!commit(stored)) return;
    setMarkStatus(null);
    if (preview && !first && !remove && available) {
      previewReview(stored, record.key);
      return;
    }
    cancel();
    if (first && available && (panel.sync ?? syncEnabled)) {
      sendMark(markJob("collect", record.key));
      return;
    }
    notice(
      remove
        ? "已删除本地记录"
        : panel.entry
          ? "札记已保存"
          : archive
            ? "已追加重看，夹笺已随本次记录归档"
            : panelEntries.length
              ? "已追加一次重看"
              : canMark
                ? "初看已存到帧藏 · 未同步豆瓣"
                : "已记入观影历程",
    );
  }
  function changeProfile(mode, next) {
    const value =
      next ||
      storage(mode, () => (mode === "demo" ? sample(catalog) : blank()));
    if (!commit(value, mode)) return false;
    setMarkStatus(null);
    if (inArchive) {
      setPanel(null);
      notice(mode === "demo" ? "已回到示例数据" : "我的收藏已更新");
      return true;
    }
    if (series) {
      setPanel(null);
      notice(tr("剧集书架已更新，已看过 {0} 部剧", seriesLibrary(value).count));
      return true;
    }
    const result = library(value, index);
    if (!poll) {
      const key =
        result.records[0]?.spine ?? result.records[0]?.parentSpine ?? 147;
      select(key);
      setShelfStep({ key, range: true });
    }
    home();
    notice(
      mode === "demo"
        ? "已回到示例数据"
        : poll
          ? tr(
              "我的片库已更新，榜单已看 {0} 部",
              result.history.size + result.memberHistory.size,
            )
          : tr("我的片库已更新，覆盖 {0} 个 Spine", result.history.size),
    );
    return true;
  }
  function showTonight(film) {
    const key = filmKey(film);
    home();
    setShelfStep({ key, range: true });
    // An unnumbered CC film has no direct slot. Open the actual film,
    // not the box, so its own player and viewing actions are available.
    if (film.memberKey && !film.poll) return choose(film);
    select(key);
    requestAnimationFrame(() =>
      document.querySelector(".rail .current")?.focus({ preventScroll: true }),
    );
  }
  const personal = profile === "personal";
  const feedback = message ? (
    <div role="status" className="toast">
      {tr(message)}
    </div>
  ) : (
    markStatus && (
      <MarkFeedback
        status={markStatus}
        rememberFilm={() => {
          const { source, key, room } = markStatus.job;
          try {
            tab?.setItem(returnFilm, JSON.stringify({ source, key, room }));
          } catch {
            // Still allow the user to refresh when tab storage is disabled.
          }
        }}
        retry={
          syncEnabled &&
          !markStatus.busy &&
          !markStatus.noRetry &&
          data.account === markStatus.job.account &&
          markStatus.job.key === wishKey &&
          subjectId === markStatus.job.id &&
          (markStatus.job.interest === "collect"
            ? data.local.some((r) => r.key === markStatus.job.recordKey)
            : wished === (markStatus.job.interest === "wish") &&
              !panelEntries.length)
            ? () => sendMark(markStatus.job)
            : null
        }
        dismiss={() => setMarkStatus(null)}
      />
    )
  );
  return (
    <PlayerPreference notice={notice}>
      <main
        className={
          inArchive ? "archive-page" : series ? "series-page" : undefined
        }
      >
        {inArchive ? (
          <MyCollection
            family={family}
            data={data}
            index={directors.index}
            films={allLibrary}
            brand={<Wordmark />}
            back={leaveArchive}
            locate={locateArchive}
            view={archiveView}
            saveType={setSubjectType}
            sync={() => open("data")}
            demo={!personal}
          />
        ) : series ? (
          <SeriesShelf
            family={family}
            filmIndex={directors.index}
            films={allLibrary}
            locateArchive={locateArchive}
            saveType={setSubjectType}
            brand={<Wordmark />}
            reviewApi={
              installed && personal && bridge?.readReview && bridge?.writeReview
                ? bridge
                : null
            }
            change={switchSource}
            openArchive={enterArchive}
            initialView={previousShelf.current.seriesView}
            data={data}
            blocked={!!panel}
            openData={() => open("data")}
            save={(next, original) => {
              if (
                original !== data ||
                (installed &&
                  JSON.stringify(storage(profile, blank)) !==
                    JSON.stringify(data))
              ) {
                notice("片库已在其他页面更新，请重新打开本季记录。");
                return false;
              }
              return commit(next);
            }}
          />
        ) : (
          <>
            <header
              className={journey || browsing ? "solid" : raised ? "raised" : ""}
            >
              <div className="brand">
                <button
                  onClick={home}
                  aria-label={tr("帧藏 · Framebound 首页")}
                >
                  <Wordmark />
                </button>
                <CollectionPicker source={source} change={switchSource} />
              </div>
              <nav aria-label={tr("主导航")}>
                <button
                  className="tab"
                  aria-pressed={!journey && !panel && !browsing}
                  onClick={home}
                >
                  {poll ? tr(poll.name) : tr("收藏图谱")}
                </button>
                <button
                  className="tab"
                  aria-pressed={!journey && !panel && browsing}
                  onClick={() => browse()}
                >
                  {poll ? tr("完整排名") : tr("全部片目")}
                </button>
                <button
                  className="tab"
                  aria-pressed={journey}
                  onClick={showJourney}
                >
                  {tr("观影历程")}
                </button>
                <button
                  className="tab archive-trigger"
                  onClick={() => enterArchive()}
                >
                  {tr("我的收藏")}
                </button>
              </nav>
              <div className="tools">
                <button
                  onClick={() => browse(true)}
                  aria-label={tr("搜索")}
                  title={tr("搜索片目  /")}
                >
                  <MagnifyingGlass size={25} />
                </button>
                <AnniversaryTrigger
                  calendar={calendar}
                  open={() => setAnniversary(true)}
                />
                <button
                  className="room-trigger"
                  aria-label={tr("导演放映室")}
                  aria-haspopup="dialog"
                  title={tr("导演放映室 · 查看四份片单收录的导演作品")}
                  onClick={() => showDirector(film)}
                >
                  <FilmSlate size={23} />
                  <span>{tr("导演放映室")}</span>
                </button>
                <button
                  onClick={() => open("tonight")}
                  className="tonight-trigger"
                  aria-label={tr("今晚看什么")}
                  aria-haspopup="dialog"
                  title={tr("随机推荐一部未看电影，也可按范围和片长筛选")}
                >
                  <MoonStars size={23} />
                  <span>{tr("今晚看什么")}</span>
                </button>
                <LanguageMenu />
                {family ? (
                  family.trigger(() => open("data"))
                ) : (
                  <a
                    href="https://movie.douban.com/"
                    {...external}
                    aria-label={tr("返回豆瓣")}
                  >
                    <span>{tr("返回豆瓣")}</span>
                    <ArrowUpRight size={17} />
                  </a>
                )}
              </div>
            </header>
            {journey ? (
              <Journey
                records={collection.records}
                rewatchSlips={data.rewatchSlips}
                startSlip={startSlip}
                index={index}
                demo={!personal}
                choose={choose}
                edit={(entry) => {
                  if (!poll) select(entry.spine ?? entry.parentSpine);
                  open("note", entry);
                }}
                sync={() => open("data")}
                browse={() => browse()}
              />
            ) : (
              <div className={poll ? "stage poll-stage" : "stage"}>
                <Hero
                  film={film}
                  directorLink={directorLink(film)}
                  poll={poll}
                  collection={collection}
                  subject={subjectFor(film, collection.matched, data.bindings)}
                  readSynopsis={
                    !panel && !room && !anniversary && !browsing && !search
                  }
                  entries={entries}
                  rewatchSlip={data.rewatchSlips?.[selected]}
                  wished={pendingWishes.includes(selected)}
                  marking={markStatus?.busy}
                  onWish={wish}
                  open={open}
                />
                {pulled && (
                  <PulledCase
                    key={selected}
                    film={film}
                    entries={entries}
                    collection={collection}
                    rewatchSlip={data.rewatchSlips?.[selected]}
                    wished={pendingWishes.includes(selected)}
                    slot={pulled}
                    dismiss={returnCase}
                    returnMotion={caseMotion}
                    open={open}
                  />
                )}
                <Atlas
                  key={source + profile}
                  catalog={works}
                  slips={slips}
                  openPlanFilm={({ film, entry, boxEntry }) => {
                    // A whole-box mark belongs to the set, not its individual films.
                    const target = boxEntry
                      ? index.byNumber.get(boxEntry.spine)
                      : film;
                    setShelfStep({ key: filmKey(target), range: true });
                    choose(target, entry ?? boxEntry);
                  }}
                  history={history}
                  selected={selected}
                  onStep={setShelfStep}
                  select={select}
                  keyboardEnabled={
                    !panel && !room && !anniversary && !browsing && !search
                  }
                  pulled={!!pulled}
                  pull={(n, slot) => {
                    if (slot === pulled) {
                      returnCase();
                      return;
                    }
                    select(n);
                    setShelfStep({ key: n, range: true });
                    setPulled(slot);
                  }}
                  profile={installed && !data.syncedAt ? "extension" : profile}
                  openData={() => open("data")}
                />
              </div>
            )}
            <div ref={catalogRef} className="catalog-anchor" hidden={journey}>
              <FilmIndex
                key={source + profile}
                selected={selectedWork}
                shelfStep={shelfStep}
                catalog={works}
                index={index}
                collection={collection}
                wishes={pendingWishes}
                choose={choose}
                search={search}
                dismiss={dismissSearch}
              />
            </div>
            {anniversary && (
              <Anniversary
                calendar={calendar}
                index={directors.index}
                demo={!personal}
                choose={(roomFilm, entry) =>
                  setPanel({ view: "film", roomFilm, entry })
                }
                close={() => setAnniversary(false)}
                sync={() => {
                  setAnniversary(false);
                  open("data");
                }}
              />
            )}
            {room && (
              <DirectorRoom
                directors={directors}
                film={room.film}
                collection={allLibrary}
                choose={(roomFilm) => setPanel({ view: "film", roomFilm })}
                close={() => {
                  setPanel(room.origin ?? null);
                  setRoom(null);
                }}
              />
            )}
          </>
        )}
        {panel && (
          <Panel
            key={panel.view + filmKey(panelFilm)}
            title={
              panel.view === "tonight"
                ? tr("今晚看什么")
                : panel.view === "data"
                  ? tr("我的数据")
                  : label(panelFilm)
            }
            source={source}
            busy={reviewBusy}
            returnTo={
              panel.roomFilm &&
              (anniversary ? tr("那年的今天") : tr("导演放映室"))
            }
            locate={panel.view === "film" ? switchSource : undefined}
            close={cancel}
            parent={
              panel.parent &&
              (panel.parent.panel.roomFilm ??
                index.byNumber.get(panel.parent.spine))
            }
            dismiss={() => setPanel(null)}
            film={
              panel.view === "film" || panel.view === "synopsis"
                ? panelFilm
                : null
            }
          >
            {panel.view === "review" ? (
              <ReviewPanel
                api={available ? bridge : null}
                demo={!installed && !personal}
                film={panelFilm}
                account={data.account}
                subjectId={subjectId}
                rows={journalRows(panelEntries)}
                preferredKey={panel.preferredKey}
                stale={panel.original !== data}
                busy={reviewBusy}
                setBusy={setReviewBusy}
                cancel={cancel}
                unavailable={installed ? unavailable : "本地预览不会写入豆瓣。"}
              />
            ) : panel.view === "tonight" ? (
              <Tonight
                index={index}
                currentKey={selectedWork}
                collection={collection}
                plans={slips}
                pick={showTonight}
              />
            ) : panel.view === "synopsis" ? (
              <FullSynopsis entry={panel.entry} />
            ) : panel.view === "data" ? (
              family ? (
                family.panel
              ) : (
                <DataPanel
                  series={series && !inArchive}
                  archive={inArchive}
                  archiveIndex={directors.index}
                  bridge={bridge}
                  firstSync={firstSync}
                  syncControl={
                    !series &&
                    !inArchive &&
                    canMark && (
                      <MarkToggle
                        checked={syncEnabled}
                        onChange={(markDouban) =>
                          commit({ ...data, markDouban })
                        }
                        hint={tr(
                          "默认用于新增、取消想看和记录初看。新标记仅自己可见，不补传历史。",
                        )}
                      />
                    )
                  }
                  profile={profile}
                  data={personal ? data : storage("personal", blank)}
                  catalog={index.films ?? catalog}
                  index={index}
                  collection={collection}
                  commit={(d, original) => {
                    if (installed && original) {
                      const latest = settings.getItem(key("personal"));
                      if (
                        (latest ?? JSON.stringify(blank())) !==
                        JSON.stringify(original)
                      )
                        throw Error(
                          "片库已在其他页面更新，请重新核对后再导入。",
                        );
                    }
                    return changeProfile("personal", d);
                  }}
                  switchProfile={(mode) => changeProfile(mode)}
                />
              )
            ) : panel.view === "wish" ? (
              <WishConfirm
                film={panelFilm}
                wished={wished}
                account={data.account}
                cancel={cancel}
                submit={applyWish}
                syncWish={
                  localWish && syncEnabled ? () => applyWish(true, true) : null
                }
              />
            ) : panel.view === "record" || panel.view === "note" ? (
              <Record
                entry={panel.entry}
                seen={panelEntries.length}
                rewatchSlip={rewatchSlip}
                lastDate={panelEntries[0]?.date}
                film={panelFilm}
                cancel={cancel}
                save={(record, preview) => save(record, false, preview)}
                offerReview={available && panelEntries.length > 0}
                remove={(e) => save(e, true)}
                syncOption={
                  canMark &&
                  firstWatch(panel.entry, panelEntries.length) &&
                  (available ? (
                    <MarkToggle
                      checked={panel.sync ?? syncEnabled}
                      onChange={(sync) => setPanel({ ...panel, sync })}
                      hint={
                        (panel.sync ?? syncEnabled)
                          ? data.account +
                            tr(" · 仅自己可见。观看日期和札记只留在帧藏。")
                          : tr("这次只保存到帧藏。")
                      }
                    />
                  ) : (
                    <p className="hint">{tr(unavailable)}</p>
                  ))
                }
              />
            ) : (
              <Timeline
                index={panel.roomFilm ? directors.index : index}
                directorLink={
                  panel.roomFilm ? undefined : directorLink(panelFilm)
                }
                entries={panelEntries}
                rewatchSlip={rewatchSlip}
                writeSlip={writeSlip}
                review={
                  panelEntries.some((entry) => entry.date) &&
                  !panelFilm.program &&
                  !family &&
                  (installed || !personal)
                    ? () => previewReview()
                    : undefined
                }
                writingSlip={panel.writingSlip}
                setWritingSlip={(writingSlip) =>
                  setPanel({ ...panel, writingSlip })
                }
                collection={activeLibrary}
                programState={panel}
                chooseMember={chooseMember}
                currentKey={panel.entry?.key}
                film={panelFilm}
                edit={(e) => open("note", e)}
                log={() => open("record")}
                wished={wished}
                marking={markStatus?.busy}
                onWish={wish}
              />
            )}
            {feedback}
          </Panel>
        )}
        {!panel && feedback}
        {!panel && !feedback && firstSync && (
          <FirstSync task={firstSync} open={() => open("data")} />
        )}
      </main>
    </PlayerPreference>
  );
}
