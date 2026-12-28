import { useEffect, useState } from "react";
import { ArrowUpRight } from "@phosphor-icons/react";
import { createReader, previewText } from "./synopsis.js";
import { Reconnect } from "./DoubanControls.jsx";

const bridge = window.criterionBridge;
const reader =
  bridge?.synopsis &&
  createReader(bridge.synopsis, {
    getItem: (key) => localStorage.getItem(key),
    setItem: (key, value) => localStorage.setItem(key, value),
  });

export function Synopsis({ id, active, open }) {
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
        aria-label="展开豆瓣简介"
        aria-haspopup="dialog"
        onClick={() => open("synopsis", { id, text })}
      >
        <span>{previewText(text)}</span>
        <span className="read-more">展开</span>
      </button>
    );
  return (
    <div className="synopsis synopsis-status" role="status">
      {problem === "reload" ? (
        <>
          与豆瓣页面的连接已断开。
          <Reconnect />
        </>
      ) : problem === "blocked" ? (
        "豆瓣暂时限制了访问，已暂停读取简介。"
      ) : problem ? (
        <>
          豆瓣简介暂时无法加载
          <button
            className="underline"
            onClick={() => {
              setProblem(null);
              retry((n) => n + 1);
            }}
          >
            重试
          </button>
        </>
      ) : text === "" ? (
        "豆瓣暂无简介"
      ) : (
        "正在读取豆瓣简介…"
      )}
    </div>
  );
}

export function FullSynopsis({ entry }) {
  return (
    <div className="full-synopsis">
      <a
        href={"https://movie.douban.com/subject/" + entry.id + "/"}
        target="_blank"
        rel="noopener noreferrer"
      >
        豆瓣电影 · 剧情简介 <ArrowUpRight size={16} />
      </a>
      {entry.text.split("\n").map((paragraph, i) => (
        <p key={i}>{paragraph}</p>
      ))}
    </div>
  );
}
