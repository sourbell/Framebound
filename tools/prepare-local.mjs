// Personal rating and image caches are intentionally absent from Git.
// Use exclusive creation so a fresh install never overwrites existing data.
import { writeFileSync } from "node:fs";

export const defaults = {
  "imdb-ratings": { ratings: {} },
  "douban-ratings": { ratings: {}, dates: {}, imdbRatings: {}, imdbDates: {} },
  "bfi-ratings": { films: {} },
  "tspdt-ratings": { films: {} },
  "member-thumbnails": {},
};

for (const [name, data] of Object.entries(defaults)) {
  try {
    writeFileSync(new URL(`../src/${name}.json`, import.meta.url), JSON.stringify(data) + "\n", { flag: "wx" });
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
  }
}
