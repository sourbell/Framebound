import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import yearEnd from "../src/letterboxd-2026.json" with { type: "json" };

// Only the local extension may overlay private score fields. Catalogue
// identities, order and imprints come from the exact same public edition.
export function personalArchive(mode) {
  if (mode !== "personal") return {};
  const path = new URL("../private/letterboxd/2026.json", import.meta.url);
  if (!existsSync(path)) return {};
  const entries = JSON.parse(readFileSync(path, "utf8"));
  validateArchive(entries);
  return {
    name: "framebound-personal-scores",
    enforce: "pre",
    load(id) {
      if (!id.endsWith("/src/letterboxd-2026.json")) return;
      return JSON.stringify(
        yearEnd.map((row, i) => {
          const original = entries[i];
          assert.equal(row.key, original.key, "Letterboxd edition mismatch");
          assert.equal(row.id, original.id, "Letterboxd ID mismatch");
          if (!row.facts || !original.facts) return row;
          const { imdb, imdbDate, douban, doubanDate } = original.facts;
          return {
            ...row,
            facts: { ...row.facts, imdb, imdbDate, douban, doubanDate },
          };
        }),
      );
    },
  };
}

export function validateArchive(entries) {
  assert.equal(entries.length, 500, "Incomplete Letterboxd archive");
  for (const field of ["key", "id", "path"]) {
    assert.equal(
      new Set(entries.map((r) => r[field])).size,
      500,
      "Duplicate " + field,
    );
  }
  for (const row of entries) {
    assert.match(row.path, /^[a-z0-9-]+$/);
    assert.match(row.id, /^(?:tt\d{7,10}|[1-9]\d*)$/);
    assert(row.key && row.title && row.director && Number.isInteger(row.year));
    assert(
      row.cc === row.key || (!row.cc && row.identity?.tmdb && row.identity.zh),
    );
    if (row.still)
      assert.match(
        row.still,
        /^https:\/\/(?:image\.tmdb\.org|core-cms\.bfi\.org\.uk|images\.metahub\.space|theyshootpictures\.com)\//,
      );
  }
}
