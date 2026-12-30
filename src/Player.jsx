import {
  createContext,
  useContext,
  useId,
  useRef,
  useState,
  useEffect,
} from "react";
import {
  CaretDown,
  ArrowUpRight,
  CopySimple,
  Check,
  MagnifyingGlass,
  PlayCircle,
} from "@phosphor-icons/react";
import { appLink, copyValue, defaultLink, playerLinks } from "./players.js";
import { settings } from "./runtime.js";

const PlayerContext = createContext(null);
const preferenceKey = "afterimage.v1.player";

// Rex needs the original click, not a redirect from a new browser tab.
function launchProps(link) {
  return {
    href: appLink(link),
    target: link.player === "Rex" ? undefined : "_blank",
    rel: "noopener noreferrer",
  };
}

export function PlayerPreference({ children, notice }) {
  const [preferred, setPreferred] = useState(() => {
    try {
      return settings.getItem(preferenceKey);
    } catch {
      return null;
    }
  });
  function remember(player) {
    setPreferred(player);
    try {
      settings.setItem(preferenceKey, player);
    } catch {
      // The launch still works with session-only preferences.
    }
  }
  return (
    <PlayerContext.Provider value={{ preferred, remember, notice }}>
      {children}
    </PlayerContext.Provider>
  );
}

export function MemberPlayers({ film }) {
  const { remember } = useContext(PlayerContext);
  const direct = playerLinks(film).filter((link) => link.action === "打开影片");
  if (!direct.length) return null;
  return (
    <span className="member-players">
      {direct.map((link) => (
        <a
          key={link.player}
          {...launchProps(link)}
          aria-label={
            "用 " + link.player + " 打开《" + (film.zh || film.title) + "》"
          }
          onClick={() => remember(link.player)}
        >
          <PlayCircle size={16} />
          {link.player}
        </a>
      ))}
    </span>
  );
}

export function Player({ film }) {
  const { preferred, remember, notice } = useContext(PlayerContext);
  const links = playerLinks(film);
  const main = defaultLink(links, preferred);
  const id = useId();
  const trigger = useRef(null);
  const menu = useRef(null);
  const [feedback, setFeedback] = useState(null);
  useEffect(() => {
    const close = (event) => {
      if (event.type === "scroll" && menu.current?.contains(event.target))
        return;
      menu.current?.hidePopover();
    };
    window.addEventListener("resize", close);
    document.addEventListener("scroll", close, true);
    return () => {
      window.removeEventListener("resize", close);
      document.removeEventListener("scroll", close, true);
    };
  }, []);
  useEffect(() => {
    menu.current?.hidePopover();
    setFeedback(null);
  }, [film.spine, film.memberKey]);
  if (!main) return null;
  const search = main.action === "搜索片名";
  const assisted = links.find((link) => link.query);
  function launch(link) {
    // Start copying while the page still has focus, keeping the native click.
    if (link.query) void copy(link, true);
    menu.current?.hidePopover();
    // Let the browser handle the native click. It cannot confirm app launch.
    if (links.some((other) => other.player !== link.player))
      remember(link.player);
  }
  async function copy(link, opening = false) {
    const value = copyValue(link);
    const label = link.query ? "TMDB 编号" : "应用链接";
    const success = link.query
      ? "已复制 " + value + "，请在 " + link.player + " 中粘贴搜索"
      : "已复制应用链接";
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      if (opening) notice("未能复制，请在 " + link.player + " 中搜索 " + value);
      else setFeedback({ value, label, copied: false });
      return;
    }
    if (opening) notice(success);
    else setFeedback({ value, success, copied: true });
  }

  // The top layer keeps the menu out of the cover animation and scrollable dialog.
  function position(e) {
    if (e.newState !== "open") {
      setFeedback(null);
      return;
    }
    const popup = e.currentTarget;
    const anchor = trigger.current.getBoundingClientRect();
    const width = popup.offsetWidth;
    const height = popup.offsetHeight;
    popup.style.left =
      Math.max(12, Math.min(anchor.right - width, innerWidth - width - 12)) +
      "px";
    popup.style.top =
      (innerHeight - anchor.bottom >= height + 20
        ? anchor.bottom + 8
        : Math.max(12, anchor.top - height - 8)) + "px";
  }

  return (
    <div className="player-chooser" ref={trigger}>
      <a
        {...launchProps(main)}
        className="player-open"
        title={
          main.query
            ? "复制 TMDB 编号 " +
              main.query +
              " 并打开 " +
              main.player +
              "，请在应用中粘贴搜索"
            : undefined
        }
        onClick={() => launch(main)}
      >
        {search || main.query ? <MagnifyingGlass /> : <PlayCircle size={21} />}
        {main.query
          ? "复制编号并打开 " + main.player
          : main.action === "定位单集"
            ? "用 " + main.player + " 定位单集"
            : search
              ? "在 Rex 中搜索"
              : "用 " + main.player + " 打开"}
      </a>
      <button
        type="button"
        popoverTarget={id}
        aria-label="选择播放器和打开方式"
        title="选择播放器和打开方式"
      >
        <CaretDown size={16} />
      </button>
      <div
        id={id}
        ref={menu}
        popover="auto"
        className="player-options"
        onToggle={position}
        role="group"
        aria-label="打开方式"
      >
        {links.map((link) => {
          const { player, action, href } = link;
          const copyLabel = link.query
            ? "复制 " + player + " 的 TMDB 编号 " + link.query
            : "复制 " + player + " " + action + "链接";
          return (
            <div key={href} className="player-action">
              <a {...launchProps(link)} onClick={() => launch(link)}>
                {action === "搜索片名" || link.query ? (
                  <MagnifyingGlass size={18} />
                ) : (
                  <ArrowUpRight size={18} />
                )}
                <strong>{player}</strong>
                <span>{action}</span>
              </a>
              <button
                type="button"
                title={copyLabel}
                aria-label={copyLabel}
                onClick={() => copy(link)}
              >
                {feedback?.copied && feedback.value === copyValue(link) ? (
                  <Check size={18} />
                ) : (
                  <CopySimple size={18} />
                )}
              </button>
            </div>
          );
        })}
        <div className="player-tip" role="status">
          {!feedback ? (
            assisted ? (
              assisted.player + "：在「影视」搜索中粘贴 " + assisted.query
            ) : (
              "打不开？点右侧图标复制应用链接"
            )
          ) : feedback.copied ? (
            feedback.success
          ) : (
            <input
              readOnly
              value={feedback.value}
              aria-label={"请手动复制" + feedback.label}
              onFocus={(e) => e.target.select()}
              onClick={(e) => e.target.select()}
            />
          )}
        </div>
      </div>
    </div>
  );
}
