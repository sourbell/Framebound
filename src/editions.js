import tones from "./edition-tones.json" with { type: "json" };

// The spine itself always renders locally, independent of cover availability.
const fallback = [
  "#50717a",
  "#863b2d",
  "#d6b880",
  "#354457",
  "#8f6056",
  "#cba665",
  "#395a52",
  "#b3422a",
  "#6f4a61",
  "#d1c6a2",
];
export function edition(film) {
  const number = film.spine ?? film.parentSpine;
  const [tone, path] = tones[number] ?? [];
  const seed =
    number ?? parseInt(film.poll.id.replace(/^tt/, "").slice(0, 8), 16);
  const color = tone || fallback[seed % fallback.length];
  const [r, g, b] = color
    .slice(1)
    .match(/../g)
    .map((v) => parseInt(v, 16) / 255);
  const linear = (v) =>
    v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  const light = 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
  return {
    color,
    ink: light > 0.18 ? "#141210" : "#fff8e8",
    cover:
      path && !film.memberKey
        ? "https://s3.amazonaws.com/criterion-production/" +
          path +
          "_original.jpg"
        : film.cover,
  };
}
