// Node 22+; Python 3's csv module handles the large, multiline quoted CSV
// without adding a runtime dependency or storing the whole download.
// node tools/build-categories.mjs TMDB_movie_dataset_v11.csv
// curl -fLsS '<source in category-projection.mjs>' | node tools/build-categories.mjs -
// node tools/build-categories.mjs --check   (offline)
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { asOf, source, countries, genres, isPoster, project, translate, unique } from './category-projection.mjs'
import catalog from '../public/catalog.json' with { type: 'json' }
import tmdbIds from '../src/tmdb-ids.json' with { type: 'json' }
import { imdbId } from '../src/artwork.js'

const output = new URL('../src/film-categories.json', import.meta.url)

// These editions are absent from the snapshot, lack genres, or are TV
// productions without a TMDB movie record. Use the specific Criterion edition's
// synopsis (https://www.criterion.com/films/{number}), cross-checked with
// https://leathalobaidi.com/projects/criterion-closet/explorer/data/explorer-data.json
// for the older films. Do not replace populated TMDB genres on a future update.
const reviewedGenres = {
  tt0139776: ['喜剧', '纪录片'], // 580 Fishing with John
  tt0070644: ['剧情', '爱情'], // 710 Scenes from a Marriage
  tt0094562: ['喜剧'], // 952 Tanner ’88 — political satire
  tt6725158: ['剧情'], // 626 Fanny and Alexander (television version)
  tt0080196: ['剧情', '犯罪'], // 839 Berlin Alexanderplatz
  tt0469772: ['纪录片'], // 556 Bergman Island (Marie Nyreröd)
  tt0070904: ['科幻', '悬疑'], // 27742 World on a Wire
  tt0092337: ['剧情'], // 28661 Dekalog
  tt0083613: ['西部', '历史'], // 29142 The Ballad of Gregorio Cortez
  tt0068028: ['喜剧', '剧情'], // 29400 Eight Hours Don’t Make a Day
  tt6704972: ['历史', '剧情'], // 34073 The Underground Railroad
  tt27714581: ['剧情'], // 35497 Sentimental Value
  tt36491653: ['惊悚', '剧情'], // 35606 It Was Just an Accident
  tt27847051: ['惊悚', '历史'], // 35607 The Secret Agent
  tt31688586: ['剧情', '喜剧'], // 35769 Nouvelle Vague
  tt14205554: ['动画', '音乐', '奇幻'], // 36058 KPop Demon Hunters
  tt30446847: ['喜剧', '剧情'], // 36010 Jay Kelly
}

const targets = new Map()
const standalone = new Set()
function include(id, tmdb, country) {
  if (!id) return
  const prev = targets.get(id)
  if (prev?.tmdb && tmdb) assert.equal(prev.tmdb, tmdb, 'Conflicting IDs for ' + id)
  targets.set(id, { tmdb: tmdb || prev?.tmdb, country: country || prev?.country })
}
// An independently numbered member is already present in its own right.
// Never inherit credits or genres from an entire set or another member.
for (const film of catalog) {
  if (film.program) {
    for (const part of film.program) if (!part.spine) include(part.imdb, part.tmdb)
  } else {
    const id = imdbId(film)
    if (id) standalone.add(id)
    include(id, tmdbIds[id], film.country)
  }
}

function generate(path) {
  const films = {}
  for (const [id, rawGenres, rawCountries, poster] of project(path, targets)) {
    const entry = {
      genres: unique(translate(rawGenres, genres)),
      countries: unique(translate(rawCountries, countries)),
    }
    // Numbered editions already have their own artwork; a set cover should
    // never stand in for a member's poster or vice versa.
    if (!standalone.has(id) && isPoster(poster)) entry.poster = poster
    if (films[id]) assert.deepEqual(films[id], entry, 'Inconsistent duplicate: ' + id)
    films[id] = entry
  }
  // Criterion reports one country; retain all additional production countries.
  for (const [id, {country}] of targets) {
    if (!country) continue
    const entry = films[id] ??= { genres: [], countries: [] }
    if (!entry.genres.length && reviewedGenres[id]) entry.genres = reviewedGenres[id]
    // One country at two points in time is not a two-country co-production.
    if (country === 'West Germany') entry.countries = entry.countries.filter(c => c !== '德国')
    entry.countries = unique([...translate(country, countries), ...entry.countries])
  }
  return { asOf, source, films: Object.fromEntries(Object.entries(films).sort(([a],[b]) => a.localeCompare(b))) }
}

function check(data) {
  assert.equal(data.source, source)
  assert.equal(data.asOf, asOf)
  const entries = Object.entries(data.films)
  for (const [id, row] of entries) {
    assert(targets.has(id) && /^tt\d+$/.test(id), 'Unexpected IMDb ID: ' + id)
    if ('poster' in row) {
      assert(!standalone.has(id) && targets.get(id).tmdb && isPoster(row.poster), 'Invalid member poster: ' + id)
    }
    for (const [field, table] of [['genres', genres], ['countries', countries]]) {
      const values = row[field]
      assert.deepEqual(values, unique(values))
      assert(values.every(s => Object.values(table).includes(s)), 'Unknown ' + field + ' for ' + id)
    }
  }
  for (const [id, {country}] of targets) {
    if (country) assert(data.films[id]?.countries.includes(countries[country]), 'Missing Criterion country for ' + id)
    if (standalone.has(id)) assert(data.films[id]?.genres.length, 'Missing genre for ' + id)
  }
  const tagged = entries.filter(([, f]) => f.genres.length).length
  const located = entries.filter(([, f]) => f.countries.length).length
  const posters = entries.filter(([, f]) => f.poster).length
  // Guard against a truncated pipe that still contains the best-known films.
  assert(tagged >= 1572 && located >= 1627 && posters >= 371, 'Incomplete CSV or unexpected loss of coverage; review before replacing the index')
  console.log(`${entries.length}/${targets.size} IMDb IDs, ${tagged} with genres, ${located} with countries, ${posters} member posters`)
}
const arg = process.argv[2]
assert(arg, 'Usage: node tools/build-categories.mjs <CSV path | - | --check>')
const data = arg === '--check' ? JSON.parse(readFileSync(output, 'utf8')) : generate(arg)
check(data)
if (arg !== '--check') writeFileSync(output, JSON.stringify(data) + '\n')
