import { Artwork } from "./Artwork.jsx";
import { coverArt } from "./catalogue.js";
import { pad } from "./collection.js";

export function Thumbnail({ film }) {
  const { color, ink, cover, kind, local } = coverArt(film);
  const frame = kind === "影片静帧";
  const slip = frame || (!cover && film.poll?.brand === "TSPDT");
  return (
    <span
      className="row-cover"
      aria-hidden="true"
      data-poster={film.memberKey ? "" : undefined}
      data-slip={slip || undefined}
      data-frame={frame || undefined}
      data-spine={
        film.memberKey ? (film.poll?.year ?? film.year) : pad(film.spine)
      }
      style={{ "--paper-tone": color, "--print": ink }}
    >
      {cover && <Artwork key={cover} src={cover} local={local} kind="cover" />}
      {slip && (
        <>
          {!cover && <Artwork src={film.poll.still} kind="cover" />}
          <span className="slip-title">{film.poll?.title ?? film.title}</span>
          <span className="slip-year">
            {film.poll?.year ?? film.year}
            {frame && film.parentSpine === 100 && <span>BEASTIE BOYS</span>}
          </span>
        </>
      )}
    </span>
  );
}
