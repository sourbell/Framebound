// node tools/build-bfi-categories.mjs TMDB_movie_dataset_v11.csv
// node tools/build-bfi-categories.mjs --check  (offline)
// The source and translation tables are shared with build-categories.mjs.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import critics from '../src/bfi-critics-2022.json' with { type: 'json' }
import directors from '../src/bfi-directors-2022.json' with { type: 'json' }
import { countries, genres, isPoster, project, translate, unique } from './category-projection.mjs'

const output = new URL('../src/bfi-categories.json', import.meta.url)
const targets = new Map()
for (const { identity } of [...critics, ...directors]) {
  // CC editions use film-categories.json. Shared poll records carry their
  // full identity only in the critics' list.
  if (!identity) continue
  assert.match(identity.imdb, /^tt\d+$/)
  if (targets.has(identity.imdb)) assert.deepEqual(targets.get(identity.imdb), identity)
  targets.set(identity.imdb, identity)
}

// TV productions have no TMDB movie ID. Region and genre: PtGen subject
// files under https://github.com/ourbits/PtGen/tree/97ccfeda3a885d69baa59dde7a8af5e85ad483e0/douban
// Art: use the complete Godard series and precisely the 2017 Lynch season.
const series = {
  // 33451784 — https://www.themoviedb.org/tv/206647-histoire-s-du-cinema
  tt6677224: { countries: ['法国'], genres: ['纪录片'], poster: '/SXVg75BMV1bDMSnJmcbxq7EsXU.jpg' },
  // 26088510 — https://www.themoviedb.org/tv/1920-twin-peaks/season/3
  tt4093826: { countries: ['美国'], genres: ['剧情', '悬疑', '犯罪'], poster: '/ei7odFMfdnNV9pr5LyfrAAQOFes.jpg' },
}

function generate(path) {
  const films = { ...series }
  for (const [id, rawGenres, rawCountries, poster] of project(path, targets)) {
    assert.equal(poster, targets.get(id).poster, 'Review changed artwork for ' + id)
    const entry = {
      countries: unique(translate(rawCountries, countries)),
      genres: unique(translate(rawGenres, genres)),
    }
    if (films[id]) assert.deepEqual(films[id], entry, 'Inconsistent duplicate: ' + id)
    films[id] = entry
  }
  return Object.fromEntries(Object.entries(films).sort(([a], [b]) => a.localeCompare(b)))
}

function check(films) {
  assert.deepEqual(Object.keys(films).sort(), [...targets.keys()].sort(), 'Incomplete BFI projection')
  for (const [id, row] of Object.entries(films)) {
    const identity = targets.get(id)
    if (series[id]) {
      assert(!identity.tmdb && !identity.poster, 'Review updated series identity: ' + id)
      assert.deepEqual(row, series[id])
    } else {
      assert(identity.tmdb && !('poster' in row), 'Do not duplicate film art: ' + id)
    }
    assert(isPoster(identity.poster ?? row.poster), 'Missing BFI poster: ' + id)
    for (const [field, table] of [['genres', genres], ['countries', countries]]) {
      const values = row[field]
      assert.deepEqual(values, unique(values))
      assert(values.length && values.every(s => Object.values(table).includes(s)), 'Unreviewed ' + field + ': ' + id)
    }
  }
  console.log(targets.size + ' BFI identities with countries, genres and artwork')
}

const arg = process.argv[2]
assert(arg, 'Usage: node tools/build-bfi-categories.mjs <CSV path | - | --check>')
const data = arg === '--check' ? JSON.parse(readFileSync(output, 'utf8')) : generate(arg)
check(data)
if (arg !== '--check') writeFileSync(output, JSON.stringify(data) + '\n')
