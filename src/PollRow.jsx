import { CaretRight, CheckCircle } from "@phosphor-icons/react";
import {
  filmKey,
  label,
  pad,
  stamp,
  rankNumber,
  rankLabel,
} from "./collection.js";
import { Artwork } from "./Artwork.jsx";
import { backdrop } from "./artwork.js";

export function PollRow({ film, entry, choose, wished, badge, ranks }) {
  const { poll } = film;
  const rank = rankNumber(poll);
  return (
    <button
      className="poll-row"
      data-work={filmKey(film)}
      onClick={() => choose(film)}
    >
      <span
        className={"poll-rank" + (poll.rank <= 3 ? " accent" : "")}
        data-long={rank.length > 3 ? true : undefined}
        aria-label={rankLabel(poll)}
        title={rankLabel(poll)}
      >
        {rank}
      </span>
      <span className="poll-shot" aria-hidden="true">
        <span>{poll.year}</span>
        <Artwork kind="cover" src={poll.still ?? backdrop(film)} />
      </span>
      <span className="poll-title">
        <strong>{label(film)}</strong>
        {label(film) !== poll.title && <span lang="en">{poll.title}</span>}
        {ranks}
      </span>
      <span className="poll-director">{poll.director}</span>
      <span className="poll-year">{poll.yearLabel ?? poll.year}</span>
      <span className="poll-edition">
        {badge}
        {ranks
          ? ""
          : film.spine
            ? "CC #" + pad(film.spine)
            : film.parentSpine
              ? "CC 套内"
              : ""}
      </span>
      <span className={"poll-seen" + (entry ? " watched" : "")}>
        {entry ? (
          <>
            <span>
              <CheckCircle size={17} weight="fill" /> 已看
            </span>
            <time dateTime={entry.date || undefined}>{stamp(entry.date)}</time>
          </>
        ) : wished ? (
          "想看"
        ) : (
          "未看"
        )}
      </span>
      <CaretRight size={18} />
    </button>
  );
}
