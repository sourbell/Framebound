import { FilmStrip } from "@phosphor-icons/react";
export function Wordmark() {
  // The userscript embeds the same PNG as a data URL in its favicon.
  const icon =
    document.querySelector('link[rel="icon"]')?.href ?? "/art/icon.png";
  return (
    <strong className="wordmark">
      <span className="wordmark-icon">
        <img src={icon} alt="" draggable="false" />
      </span>
      <span>帧藏</span>
      <span lang="en">Framebound</span>
    </strong>
  );
}
export function Entrance({ children }) {
  return (
    <main className="foyer">
      <div className="foyer-art" aria-hidden="true">
        <img
          alt=""
          referrerPolicy="no-referrer"
          fetchPriority="high"
          onError={(e) => {
            e.currentTarget.hidden = true;
          }}
          src="https://image.tmdb.org/t/p/w1280/ffQFnAUm2Uu4RU0nijpjPRf9TBT.jpg"
        />
      </div>
      <div className="foyer-brand">
        <Wordmark />
        <span>家庭版</span>
      </div>
      <section className="foyer-content">{children}</section>
      <div className="foyer-credit">
        <span lang="en">
          <FilmStrip size={18} />
          In the Mood for Love
        </span>
        <span>花样年华　／　王家卫　2000</span>
      </div>
    </main>
  );
}
