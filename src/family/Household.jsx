import React, { useState, useEffect, useRef } from "react";
import { cloud } from "./cloud.js";
import { App } from "../App.jsx";
import { indexCatalog } from "../collection.js";
import { directorIndex } from "../directors.js";
import {
  active,
  library,
  loadCatalog,
  onChange,
  error,
  shelf,
  hosted,
} from "./runtime.js";
import { usePosterLibrary, Print, Picker, coverMatch } from "./Posters.jsx";
import { refreshShelf, callHome, rememberAttempt } from "./refresh.js";
import { Choose, Entrance } from "./Entrance.jsx";
import { Notice, Trigger, Status } from "./Status.jsx";
import { SubjectNote } from "./SubjectNote.jsx";

const getIndex = async () =>
  directorIndex(indexCatalog(await loadCatalog())).index;
function Household() {
  const [data, setData] = useState(() => library.read());
  usePosterLibrary(data);
  const [job, setJob] = useState({ state: data.syncedAt ? "done" : "reading" });
  const [choosing, setChoosing] = useState(false);
  const [browsing, setBrowsing] = useState(false);
  const running = useRef();

  function report(status) {
    if (status.state === "done") window.dispatchEvent(new Event("family-sync"));
    setJob(status);
  }
  function begin(force) {
    running.current?.abort();
    const source = new AbortController();
    running.current = source;
    if (force) setJob({ state: "reading" });
    refreshShelf(library, {
      force,
      getIndex,
      report,
      signal: source.signal,
      hosted,
    });
  }
  useEffect(() => {
    const unsubscribe = onChange("afterimage.v1.personal", () =>
      setData(library.read()),
    );
    let live = true;
    // A saved-library link is a read-only visit to the last complete sync.
    // Explicit refresh still works; ordinary visits keep automatic sync.
    if (!data.syncedAt || location.hash !== "#saved")
      Promise.resolve().then(() => live && begin(false));
    return () => {
      live = false;
      running.current?.abort();
      unsubscribe();
    };
  }, []);
  async function stop() {
    running.current?.abort();
    const source = new AbortController();
    running.current = source;
    try {
      if (!hosted)
        await callHome("stop", { account: active, signal: source.signal });
      if (source.signal.aborted) return;
      const status = { state: "stopped", at: Date.now() };
      rememberAttempt(library, status);
      report(status);
    } catch {
      if (!source.signal.aborted)
        report({
          state: "error",
          error: "无法确认任务已停止，请检查本机服务。",
        });
    }
  }
  function decide(accept) {
    try {
      if (accept) library.accept(job.snapshot, job.index, true);
      const last = { state: accept ? "done" : "stopped", at: Date.now() };
      rememberAttempt(library, last);
      report(last);
    } catch (e) {
      report({ state: "error", error: e.message });
    }
  }
  if (choosing) return <Choose back={() => setChoosing(false)} />;
  const actions = {
    job,
    data,
    choose: () => setChoosing(true),
    refresh: () => begin(true),
    stop,
    decide,
  };
  if (!data.syncedAt && !browsing)
    return (
      <Entrance>
        <Status {...actions} browse={() => setBrowsing(true)} />
      </Entrance>
    );
  return (
    <App
      family={{
        startInArchive: !browsing,
        cloud: !!cloud,
        initialView: cloud ? { ...cloud.view } : undefined,
        saveView: cloud?.saveView,
        Print,
        Picker,
        coverMatch,
        panel: <Status {...actions} />,
        note: (entry) => <SubjectNote entry={entry} />,
        trigger: (open) => <Trigger open={open} job={job} />,
        notice: (open) => <Notice open={open} job={job} data={data} />,
      }}
    />
  );
}
export function Family() {
  const [recover, setRecover] = useState(false);
  if (recover) return <Choose />;
  let reason = error;
  if (library) {
    try {
      library.read();
    } catch {
      reason = "无法核对当前 ID 的片库。已停止读取，原始记录没有更改。";
    }
  }
  if (reason)
    return (
      <Entrance>
        <h1>片库暂时打不开</h1>
        <p role="alert">{reason}</p>
        <div className="family-actions">
          <button className="family-main" onClick={() => location.reload()}>
            重新打开
          </button>
          {shelf && <button onClick={() => setRecover(true)}>切换片库</button>}
        </div>
      </Entrance>
    );
  return active ? <Household /> : <Choose />;
}
