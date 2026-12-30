import { useState } from "react";
import { PencilSimpleLine } from "@phosphor-icons/react";
import { hosted, library } from "./runtime.js";

export function SubjectNote({ entry }) {
  const [original, edit] = useState(null);
  const [error, setError] = useState("");
  if (!original)
    return (
      <button
        type="button"
        className="family-note-action"
        onClick={() => {
          setError("");
          edit(entry);
        }}
      >
        <PencilSimpleLine size={17} />
        {entry.note ? "编辑札记" : "写札记"}
      </button>
    );
  return (
    <form
      className="family-editor"
      onSubmit={(event) => {
        event.preventDefault();
        try {
          const note = new FormData(event.currentTarget).get("note");
          library.saveNote(original, note);
          edit(null);
          window.dispatchEvent(new Event("family-sync"));
        } catch (e) {
          setError(
            e.name === "QuotaExceededError"
              ? "存储空间不足，未能保存。"
              : e.message,
          );
        }
      }}
    >
      <textarea
        autoFocus
        name="note"
        aria-label={hosted ? "私人札记" : "本机札记"}
        rows={3}
        defaultValue={original.note ?? ""}
        maxLength={4000}
        placeholder="写下当时的感受…"
      />
      <small>
        {hosted ? "同步到你的帧藏账号，不会写回豆瓣。" : "仅保存在此浏览器。"}
        清空后恢复豆瓣原有内容。
      </small>
      {error && <p role="alert">{error}</p>}
      <div>
        <button type="button" onClick={() => edit(null)}>
          取消
        </button>
        <button className="family-main">保存札记</button>
      </div>
    </form>
  );
}
