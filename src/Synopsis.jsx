import { useText } from "./Language.jsx";
import { useEffect, useState } from "react";
import { ArrowUpRight } from "@phosphor-icons/react";
import { createReader, previewText } from "./synopsis.js";
import { Reconnect } from "./DoubanControls.jsx";

import { bridge, settings } from "./runtime.js";

const reader = bridge?.synopsis && createReader(bridge.synopsis, settings);

export function Synopsis({ id, active, open }) {
  const tr = useText();
  const [text, setText] = useState(() => reader?.peek(id)?.text);
  const [problem, setProblem] = useState(null);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    if (!active || !reader || reader.peek(id)?.fresh) {
      const hit = reader?.peek(id);
      if (hit) setText(hit.text);
      return;
    }
    const controller = new AbortController();
    const { signal } = controller;
    const timer = setTimeout(
      async () => {
        try {
          const value = await reader.read(id, signal);
          if (!signal.aborted) {
            setText(value);
            setProblem(null);
          }
        } catch (error) {
          if (!signal.aborted) setProblem(error.code || "network");
        }
      },
      attempt ? 0 : 550,
    );
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [id, active, attempt]);

  if (!reader) return null;
  if (text)
    return (
      <button
        className="synopsis"
        aria-label={tr("展开豆瓣简介")}
        aria-haspopup="dialog"
        onClick={() => open("synopsis", { id, text })}
      >
        <span>{previewText(text)}</span>
        <span className="read-more">{tr("展开")}</span>
      </button>
    );
  return (
    <div className="synopsis synopsis-status" role="status">
      {problem === "reload" ? (
        <>
          {tr("与豆瓣页面的连接已断开。")}
          <Reconnect />
        </>
      ) : problem === "blocked" ? (
        tr("豆瓣暂时限制了访问，已暂停读取简介。")
      ) : problem ? (
        <>
          {tr("豆瓣简介暂时无法加载")}
          <button
            className="underline"
            onClick={() => {
              setProblem(null);
              retry((n) => n + 1);
            }}
          >
            {tr("重试")}
          </button>
        </>
      ) : text === "" ? (
        tr("豆瓣暂无简介")
      ) : (
        tr("正在读取豆瓣简介…")
      )}
    </div>
  );
}

export function FullSynopsis({ entry }) {
  const tr = useText();
  return (
    <div className="full-synopsis">
      <a
        href={"https://movie.douban.com/subject/" + entry.id + "/"}
        target="_blank"
        rel="noopener noreferrer"
      >
        {tr("豆瓣电影 · 剧情简介")} <ArrowUpRight size={16} />
      </a>
      {entry.text.split("\n").map((paragraph, i) => (
        <p key={i}>{paragraph}</p>
      ))}
    </div>
  );
}
