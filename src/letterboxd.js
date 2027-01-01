// A position belongs to this edition of the list, never to a viewing or a wish.
export const letterboxdSource = "letterboxd-2026";

export function letterboxdPoll(entries) {
  return {
    brand: "Letterboxd",
    label: "Letterboxd",
    name: "Top 500",
    year: 2026,
    edition: "2026 年末版",
    noteText: "2026 年末版 · 名次以 12 月 31 日的官方存档为准。",
    exclusive: true,
    heading: ["The Letterboxd Top 500", "— 2026"],
    top: 100,
    paged: true,
    url: "https://letterboxd.com/official/list/the-letterboxd-top-500-as-of-2026/",
    archive: {
      name: "Sternpaul",
      url: "https://github.com/Sternpaul/letterboxd-lists/blob/2950545bcc693e220c7354550128b6e4d6b24d68/public/the-letterboxd-top-500-as-of-2026.json",
    },
    rows: entries.map(({ path, ...entry }, index) => ({
      ...entry,
      rank: index + 1,
      tied: false,
      slug: path,
      url: "https://letterboxd.com/film/" + path + "/",
    })),
  };
}
