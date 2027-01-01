import { useText } from "./Language.jsx";
import { useLayoutEffect, useRef, useState } from "react";
import { BookmarkSimple, TrashSimple } from "@phosphor-icons/react";
import "./rewatch-slip.css";

export function SlipText({ text, children }) {
  const tr = useText();
  return (
    <>
      <div className="slip-heading">
        <BookmarkSimple weight="fill" size={18} />
        {tr("重看夹笺")}
        {children}
      </div>
      <p>{text}</p>
    </>
  );
}

export function SlipEditor({ value, write, close }) {
  const tr = useText();
  const [original] = useState(value);
  const [draft, setDraft] = useState(value);
  const [confirm, setConfirm] = useState(false);
  const input = useRef(null);
  useLayoutEffect(() => {
    // Opening the parent dialog takes focus after the children mount.
    const frame = requestAnimationFrame(() => input.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, []);
  function keep(text) {
    if (write(text, original)) close();
  }
  return (
    <form
      className="rewatch-slip slip-card slip-editor"
      onSubmit={(e) => {
        e.preventDefault();
        if (draft.trim()) keep(draft.trim());
      }}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing) return;
        if (e.key === "Escape") {
          e.preventDefault();
          close();
        }
      }}
    >
      <label className="slip-heading" htmlFor="rewatch-slip">
        <BookmarkSimple weight="fill" size={18} />
        {tr("留给下次重看的自己")}
        <small>{draft.length} / 120</small>
      </label>
      <textarea
        id="rewatch-slip"
        aria-label={tr("重看夹笺")}
        ref={input}
        maxLength={120}
        placeholder={tr("比如，下次只听听楼梯间的脚步声。")}
        value={draft}
        onChange={(e) => {
          setDraft(e.target.value);
          setConfirm(false);
        }}
      />
      <div className="slip-controls">
        {original ? (
          <button
            type="button"
            className="slip-remove"
            onClick={() => (confirm ? keep("") : setConfirm(true))}
          >
            <TrashSimple size={16} />
            {confirm ? tr("确认移除") : tr("移除")}
          </button>
        ) : (
          <small>{tr("仅自己可见，不同步豆瓣")}</small>
        )}
        <button type="button" className="slip-cancel" onClick={close}>
          {tr("取消")}
        </button>
        <button
          type="submit"
          className="slip-save primary"
          disabled={!draft.trim() || draft.trim() === original}
        >
          {original ? tr("保存修改") : tr("夹好")}
        </button>
      </div>
    </form>
  );
}
