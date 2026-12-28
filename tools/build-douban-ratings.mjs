// Personal, non-commercial use only. No requests to Douban and no account data.
// Read a pinned public PtGen tarball (or a local copy) without extracting files:
//   node tools/build-douban-ratings.mjs [PtGen.tar.gz]
// When updating, review the commit's README date (CET) and Douban record count.
import assert from 'node:assert/strict'
import { createReadStream, writeFileSync } from 'node:fs'
import { Readable } from 'node:stream'
import { createGunzip } from 'node:zlib'
import catalog from '../public/catalog.json' with { type: 'json' }
import { imdbId } from '../src/artwork.js'

const commit = '97ccfeda3a885d69baa59dde7a8af5e85ad483e0'
const source = 'https://github.com/ourbits/PtGen/tree/' + commit
const archive = 'https://codeload.github.com/ourbits/PtGen/tar.gz/' + commit
const asOf = '2026-12-27'
// The README counts 522,809 database rows; only 521,581 unique numeric
// Douban subject files are actually present in this release's git archive.
const expected = 521581
const subjects = new Map()
const subjectYears = new Map()
const unmatched = new Map()
const linked = new Set()
for (const film of catalog) {
  const works = film.program
    ? film.program.filter(work => !work.spine)
    : [{ ...film, imdb: imdbId(film) }]
  for (const { douban, imdb, year } of works) {
    if (douban) {
      assert.match(douban, /^\d+$/)
      assert(!subjects.has(douban) || subjects.get(douban) === imdb, 'Conflicting catalogue subject ' + douban)
      subjects.set(douban, imdb)
      subjectYears.set(douban, year)
      if (imdb) linked.add(imdb)
    } else if (imdb) {
      unmatched.set(imdb, unmatched.has(imdb) && unmatched.get(imdb) !== year ? null : year)
    }
  }
}
for (const id of linked) unmatched.delete(id)

const ratings = {}, dates = {}, imdbRatings = {}, imdbDates = {}
const candidates = new Map()
const conflicts = []
let processed = 0

function consider(id, body) {
  const direct = subjects.has(id)
  // For unrelated records inspect only the IMDb field before parsing the JSON.
  if (!direct && !unmatched.has(body.match(/"imdb_id"\s*:\s*"(tt\d+)"/)?.[1])) return
  const row = JSON.parse(body)
  // A few older entries (e.g. Blue Velvet) omit both sid and imdb_id.
  // Require the known file name and catalogue year for those entries.
  if (!row || (row.sid != null && String(row.sid) !== id) ||
      (row.site && row.site !== 'douban') ||
      (row.sid == null && !row.imdb_id && Number(row.year) !== subjectYears.get(id))) return
  const imdb = row.imdb_id
  if (direct && subjects.get(id) && imdb && imdb !== subjects.get(id)) {
    conflicts.push(id)
    return
  }
  if (!direct) {
    if (!unmatched.has(imdb)) return
    // Ambiguous remaps must not attach a public rating to the wrong version.
    if (candidates.has(imdb) || Number(row.year) !== unmatched.get(imdb)) {
      candidates.set(imdb, null)
      return
    }
    candidates.set(imdb, id)
  }
  const score = Number(row.douban_rating_average)
  const date = String(row.update_at ?? '').slice(0, 10)
  if (!(score >= 1 && score <= 10 && Number(row.douban_votes) > 0)) return
  if (!/^\d{4}-\d\d-\d\d$/.test(date) || !Number.isFinite(Date.parse(date)) || date > asOf) return
  if (direct) {
    ratings[id] = score
    dates[id] = date
  } else {
    imdbRatings[imdb] = score
    imdbDates[imdb] = date
  }
}

// GitHub tar entries are padded to 512 bytes. Only read douban/*.json;
// no biographies, unrelated databases or entire archive are stored on disk.
async function* files(stream) {
  let buffer = Buffer.alloc(0)
  for await (const chunk of stream) {
    buffer = buffer.length ? Buffer.concat([buffer, chunk]) : chunk
    while (buffer.length >= 512) {
      const name = buffer.toString('utf8', 0, 100).split('\0')[0]
      if (!name) return
      const size = parseInt(buffer.toString('ascii', 124, 136), 8)
      assert(Number.isSafeInteger(size) && size >= 0 && size < 100_000_000)
      const next = 512 + Math.ceil(size / 512) * 512
      if (buffer.length < next) break
      const match = /^PtGen-([0-9a-f]{40})\/douban\/(\d+)\.json$/.exec(name)
      if (processed && !name.startsWith('PtGen-' + commit + '/douban/')) return
      if (match) {
        assert.equal(match[1], commit)
        yield [match[2], buffer.toString('utf8', 512, 512 + size)]
      }
      buffer = buffer.subarray(next)
    }
  }
}

async function download() {
  const response = await fetch(archive)
  assert(response.ok, 'Could not open public archive: ' + response.status)
  return Readable.fromWeb(response.body)
}
const input = process.argv[2] ? createReadStream(process.argv[2]) : await download()
const unzip = createGunzip({ chunkSize: 128 * 1024 })
input.on('error', error => unzip.destroy(error))
try {
  for await (const [id, body] of files(input.pipe(unzip))) {
    consider(id, body)
    processed++
    if (processed % 100000 === 0) console.log(processed, 'subjects read')
  }
} finally {
  input.destroy()
}
assert.equal(processed, expected, 'Incomplete PtGen snapshot')
for (const [imdb, id] of candidates) {
  if (id === null) {
    delete imdbRatings[imdb]
    delete imdbDates[imdb]
  }
}
assert(Object.keys(ratings).length > subjects.size * 0.7, 'Insufficient verified ratings; check upstream schema')
writeFileSync(new URL('../src/douban-ratings.json', import.meta.url),
  JSON.stringify({ asOf, source, ratings, dates, imdbRatings, imdbDates }, null, 2) + '\n')
console.log({ asOf, direct: Object.keys(ratings).length, fallback: Object.keys(imdbRatings).length, conflicts })
