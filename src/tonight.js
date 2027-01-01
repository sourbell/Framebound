import { day, filmKey, memberViewing } from "./collection.js";
import minutes from "./film-minutes.json" with { type: "json" };

// Keep the same identity across a numbered edition, a box and a tied rank.
// A whole-box viewing rules out recommendations, not individual diary entries.
export function tonightPool(index, collection, plans, today = day()) {
  const wishes = new Set(collection.wishes);
  const remaining = new Map();
  for (const group of plans)
    for (const item of group.remaining) {
      const key = filmKey(item.film);
      if (!item.upcoming && !remaining.has(key)) remaining.set(key, group);
    }
  const seenInBox = new Set();
  for (const spine of collection.history.keys())
    for (const part of index.byNumber.get(spine)?.program ?? [])
      seenInBox.add(filmKey(part));

  const films = index.films ?? [
    ...index.byNumber.values(),
    ...index.members.values(),
  ];
  const choices = [];
  for (const film of films) {
    const key = filmKey(film);
    if (
      film.program ||
      film.kind === "set" ||
      seenInBox.has(key) ||
      memberViewing(film, collection)
    )
      continue;
    if (
      !index.poll &&
      (film.releaseDate > today ||
        index.byNumber.get(film.parentSpine)?.releaseDate > today)
    )
      continue;
    choices.push({
      film,
      minutes: film.poll?.minutes ?? minutes[key],
      wished: wishes.has(key),
      plan: remaining.get(key),
    });
  }
  return choices;
}

export function candidates(pool, scope, limit) {
  return pool.filter(
    ({ wished, plan, minutes }) =>
      (scope === "all" || (scope === "wishes" ? wished : plan)) &&
      (!limit || minutes <= limit),
  );
}

// Shuffle a copy once per screening. Filtering this order preserves a full
// no-repeat cycle, including when there are exactly two possible choices.
export function shuffle(pool, currentKey) {
  const deck = [...pool];
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  // Surprise me with a different film first, but keep the current one
  // available for later draws and for filters where it may be the only match.
  if (
    deck.length > 1 &&
    currentKey != null &&
    filmKey(deck[0].film) === currentKey
  )
    [deck[0], deck[1]] = [deck[1], deck[0]];
  return deck;
}

const clock = (date) =>
  [date.getHours(), date.getMinutes()]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");

export function showtime(now, duration) {
  const end = new Date(now.getTime() + duration * 60000);
  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  const prefix =
    day(end) === day(now)
      ? ""
      : day(end) === day(tomorrow)
        ? "次日 "
        : day(end).slice(5) + " ";
  return { start: clock(now), finish: prefix + clock(end) };
}
