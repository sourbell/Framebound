import { useRef, useState } from "react";
import {
  ArrowRight,
  ArrowLeft,
  UserCircle,
  ArrowUpRight,
} from "@phosphor-icons/react";
import { Entrance } from "./Foyer.jsx";
export { Entrance } from "./Foyer.jsx";
import { active, shelf } from "./runtime.js";
import { accountId } from "./account.js";

export function Choose({ back }) {
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const input = useRef();
  function valid(s) {
    try {
      accountId(s);
      setError("");
      return true;
    } catch (e) {
      setError(e.message);
      return false;
    }
  }
  function enter(person) {
    if (!valid(person)) {
      input.current.focus();
      return;
    }
    try {
      shelf.enter(person);
      location.reload();
    } catch {
      setError("请允许浏览器存储数据后再试。");
    }
  }
  return (
    <Entrance>
      {back && (
        <button className="foyer-back" onClick={back}>
          <ArrowLeft size={18} /> 返回
        </button>
      )}
      <h1>{active ? "切换片库" : "打开你的片库"}</h1>
      <p>同步豆瓣公开的「看过」和「想看」。</p>
      {shelf.members().length > 0 && (
        <div className="foyer-members" aria-label="最近使用">
          {shelf.members().map((id) => (
            <button
              key={id}
              onClick={() => (id === active && back ? back() : enter(id))}
            >
              <UserCircle size={21} />
              <span>{id}</span>
              {id === active ? <small>当前</small> : <ArrowRight size={17} />}
            </button>
          ))}
        </div>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          enter(value);
        }}
        noValidate
      >
        <label htmlFor="person">豆瓣 ID 或个人主页链接</label>
        <input
          ref={input}
          id="person"
          autoCapitalize="none"
          spellCheck={false}
          autoCorrect="off"
          autoComplete="off"
          value={value}
          placeholder="输入 ID，或粘贴完整链接"
          aria-invalid={!!error}
          aria-describedby={error ? "id-error" : "id-tip"}
          onChange={(e) => {
            setValue(e.target.value);
            setError("");
          }}
          onBlur={() => value.trim() && valid(value)}
        />
        {error ? (
          <p id="id-error" role="alert">
            {error}
          </p>
        ) : (
          <p id="id-tip">
            <a
              href="https://www.douban.com/mine/"
              target="_blank"
              rel="noreferrer"
            >
              我的豆瓣
              <ArrowUpRight size={15} />
            </a>
            主页地址中，/people/ 后面就是 ID。
          </p>
        )}
        <button className="family-main">
          打开并同步
          <ArrowRight size={21} />
        </button>
      </form>
      <p className="foyer-local">
        无需登录豆瓣，不会写回豆瓣。片库和札记按 ID
        分开保存，在此浏览器可切换查看。
      </p>
    </Entrance>
  );
}
