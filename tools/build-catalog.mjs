// Run with Node 22+, curl and ICU's uconv. No API credentials or user data needed.
import { readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
import releases from './new-releases.mjs'
import { verifiedCover } from './edition-covers.mjs'
import { subtitles } from './localizations.mjs'
import { programs, translations } from './box-programs.mjs'
import criterionMovies from './criterion-member-ids.mjs'
import extraMovies from './extra-member-ids.mjs'
import shortMovies from './short-member-ids.mjs'
import olympicMovies from './olympic-member-ids.mjs'
import artMovies from './art-member-ids.mjs'
import subjectsByTitle from './subject-member-ids.mjs'
import { applyReviewedSubjects } from './reviewed-subjects.mjs'

const sparql = "SELECT DISTINCT ?criterion ?imdb ?douban ?cn ?zh ?directorCn ?directorZh ?directorEn ?title ?original ?year WHERE { ?movie wdt:P9584 ?criterion . OPTIONAL { ?movie wdt:P345 ?imdb } OPTIONAL { ?movie wdt:P4529 ?douban } OPTIONAL { ?movie rdfs:label ?cn FILTER(lang(?cn)=\"zh-cn\") } OPTIONAL { ?movie rdfs:label ?zh FILTER(lang(?zh)=\"zh\") } OPTIONAL { ?movie rdfs:label ?title FILTER(lang(?title)=\"en\") } OPTIONAL { ?movie wdt:P1476 ?original } OPTIONAL { ?movie wdt:P577 ?released . BIND(YEAR(?released) AS ?year) } OPTIONAL { ?movie wdt:P57 ?director . OPTIONAL { ?director rdfs:label ?directorEn FILTER(lang(?directorEn)=\"en\") } OPTIONAL { ?director rdfs:label ?directorCn FILTER(lang(?directorCn)=\"zh-cn\") } OPTIONAL { ?director rdfs:label ?directorZh FILTER(lang(?directorZh)=\"zh\") } } }"
const sources = {
  fullinfo: 'https://leathalobaidi.com/projects/criterion-closet/explorer/data/explorer-data.json',
  gist: 'https://gist.githubusercontent.com/whileseated/f72cb787b81cf49b0ea99cbfc3a01064/raw/Criterion-Collection_1-1190.csv',
  wd4: 'https://query.wikidata.org/sparql?query=' + encodeURIComponent(sparql) + '&format=json',
  westen: 'https://closetpicks.westenb.org/exports/films.json',
}
function source(name) {
  return process.argv[2] ? readFileSync(process.argv[2] + '/' + name, 'utf8')
    : execFileSync('curl', ['-fLsS', '--max-time', '75', sources[name]], { encoding:'utf8', maxBuffer: 10_000_000 })
}
const { items, version, setMembers } = JSON.parse(source('fullinfo'))
assert.equal(version, '2026-09-12', 'Review upstream catalogue changes before refreshing.')
const index = new Map(items.map(r => [r.id, r]))
const covers = new Map(JSON.parse(source('westen')).data.map(r => [r.criterion_url, r]))
function posterFor(row) {
  const official = verifiedCover(row)
  if (official) return official
  const candidate = covers.get(row.url)
  if (!candidate || (candidate.criterion_spine_number && candidate.criterion_spine_number !== +row.spine)) return
  const {poster_url} = candidate
  if (/^https:\/\/(?:s3\.amazonaws\.com\/criterion-production|images\.criterion\.com|image\.tmdb\.org)\//.test(poster_url)) return poster_url
}
const data = JSON.parse(source('wd4')).results.bindings.map(row =>
  Object.fromEntries(Object.entries(row).map(([k,v]) => [k, v.value])))
const simplified = JSON.parse(execFileSync(process.env.UCONV || 'uconv', ['-x', 'Traditional-Simplified'], {
  input: JSON.stringify(data.map(({zh,cn,directorCn,directorZh})=>[cn||zh||'',directorCn||directorZh||''])),
  encoding: 'utf8', maxBuffer: 5_000_000,
}))
data.forEach((row,i) => { [row.name,row.director] = simplified[i] })
const wikiByFilm = Map.groupBy(data, r => r.criterion)
const key = (name='') => name.normalize('NFKD').replace(/[^a-z0-9]+/gi,'').toLowerCase()
const directorNames = new Map(data.filter(r=>r.directorEn && r.director).map(r=>[key(r.directorEn),r.director]))
directorNames.set(key('Masahiro Shinoda'),'筱田正浩')
directorNames.set(key('Hiroshi Inagaki'),'稻垣浩')
directorNames.set(key('Sergei Eisenstein'),'谢尔盖·爱森斯坦')
directorNames.set(key('David Maysles'),'大卫·梅索斯')
directorNames.set(key('Albert Maysles'),'阿尔伯特·梅索斯')
const directorsOfSets = {
  100:'多位导演', 684:'多位导演', 686:'埃米利奥·戈麦斯·穆里尔 / 弗雷德·金尼曼',
  66:'让·科克托', 86:'谢尔盖·爱森斯坦', 167:'D. A. 彭尼贝克', 185:'弗朗索瓦·特吕弗',
  239:'让·雷诺阿 / 黑泽明', 282:'安杰伊·瓦伊达', 327:'路易·马勒', 392:'敕使河原宏',
  524:'小津安二郎', 578:'让·维果', 603:'大卫·里恩 / 诺埃尔·考沃德', 655:'皮埃尔·埃泰',
  1172:'玛格丽特·杜拉斯', 1203:'香特尔·阿克曼', 1207:'杜琪峰 / 程小东', 1257:'克劳德·贝里',
  1159:'刘伟强 / 麦兆辉', 1275:'杨德昌', 1307:'约翰·辛格顿', 1322:'迈克·米尔斯', 1326:'莱奥·卡拉克斯',
}
const historicalYears = new Map(source('gist').split(/\r?\n/).slice(1).map(row =>
  [Number.parseInt(row),Number.parseInt(row.slice(row.lastIndexOf(',')+1))]))
const boxYears = {327:1971,1207:1993,1236:1943,1257:1986,1275:1994,1296:1975,1307:1991,1322:2010,1326:1984}
const names = {
  3:'贵妇失踪记', 4:'阿玛柯德', 11:'第七封印', 34:'安德烈·卢布廖夫', 73:'五至七时的克莱奥',
  104:'心中天网岛', 147:'花样年华', 212:'英格玛·伯格曼拍电影', 217:'东京物语',
  262:'芬妮与亚历山大（电视版）', 263:'芬妮与亚历山大（电影版）', 372:'河上桑德斯', 453:'重庆森林', 690:'女佣',
  701:'假面', 879:'青梅竹马', 888:'潜行者', 911:'英雄', 944:'冷水',
}
const directors = { 1:'让·雷诺阿', 2:'黑泽明', 147:'王家卫', 212:'维尔戈特·斯耶曼', 911:'萨蒂亚吉特·雷伊', 944:'奥利维耶·阿萨亚斯' }
// TSPDT 2026 IMDb links independently matched to the same subject by
// PtGen and MovieLens-Douban. Never replace a conflicting Wikidata result.
const verifiedSubjects = {
  35: '1293213', // tt0046911 Diabolique
  99: '1419271', // tt0065780 Gimme Shelter
  123: '1419111', // tt0073076 Grey Gardens
  149: '1299485', // tt0059229 Juliet of the Spirits
  174: '1401588', // tt0057869 Band of Outsiders
  197: '1298270', // tt0048434 Night and Fog
  204: '1298655', // tt0079095 The Marriage of Maria Braun
  231: '1441134', // tt0023563 The Testament of Dr. Mabuse
  243: '1293074', // tt0046998 French Cancan
  270: '1417947', // tt0043386 Casque d’or
  277: '1292792', // tt0102494 My Own Private Idaho
  289: '1297797', // tt0110057 Hoop Dreams
  431: '1293444', // tt0033152 The Thief of Bagdad
  640: '1298202', // tt0085809 Koyaanisqatsi
  740: '1293230', // tt0068278 The Bitter Tears of Petra von Kant
  753: '1296388', // tt0096257 The Thin Blue Line
  799: '1293270', // tt0012349 The Kid
  814: '1293306', // tt0069687 Alice in the Cities
  816: '1437023', // tt0073152 Kings of the Road
  837: '1301252', // tt0092337 Dekalog
  917: '1297918', // tt0028597 The Awful Truth
  1098: '1296591', // tt0064118 The Damned
  1239: '1299608', // tt0023427 Scarface
  1289: '1401598', // tt0045361 Él
  1336: '1440106', // tt0058642 Shadows of Forgotten Ancestors
  1339: '1422951', // tt0427312 Grizzly Man
}
const sets = new Set([79,88,100,169,184,360,406,468,495,517,607,737,808,900,1030,1291])
const clean = value => value?.replace(/\s*[(（](?:\d{4}年?)?(?:中国|日本|香港|韩国|美国|法国|英国|意大利|德国|印度|瑞典|俄国|台湾|苏联|加拿大|西班牙)?(?:电影|纪录片|电视剧|影视作品|短片|电视电影|动画电影|年)?[)）]$/u,'').trim()
const unique = values => [...new Set(values.filter(Boolean))]
function entry(row) {
  const spine = +row.spine
  const isSet = row.kind === 'set' || sets.has(spine)
  const members = (setMembers[row.id] || []).map(id=>index.get(id)).filter(Boolean)
  const year = row.year || boxYears[spine] || historicalYears.get(spine) || Math.min(...members.map(m=>m.year).filter(Boolean))
  const title = spine === 88 ? 'Ivan the Terrible, Parts I & II' : row.title
  // Different films share these English titles. Do not import their erroneous external IDs.
  const related = isSet || !row.id.startsWith('films:') || [911,944].includes(spine) ? [] : wikiByFilm.get(row.id.split(':')[1]) || []
  const first = related[0]
  const candidate = clean(first?.name)
  const zh = row.zh || names[spine] || subtitles[spine] || (/\p{Script=Han}/u.test(candidate) ? candidate : undefined)
  const originalDirector = row.director || unique(members.map(m=>m.director)).join(' / ')
  const localDirector = unique(originalDirector.split(/, (?:and )?| and | \/ /).map(name => directorNames.get(key(name)) || name)).join(' / ')
  const director = directors[spine] || directorsOfSets[spine] || (isSet && localDirector.length>46 ? '多位导演' : localDirector) || '多位导演'
  const subjects = unique(related.map(w=>w.douban))
  // #480 has the subject ID of part I, not the complete trilogy.
  if (verifiedSubjects[spine]) assert(subjects.every(id => id === verifiedSubjects[spine]), 'Recheck subject #' + spine)
  const douban = programs[spine] ? undefined : spine === 911 ? '3000127' : subjects.length === 1 ? subjects[0] : verifiedSubjects[spine]
  const aliases = unique(related.flatMap(w=>spine===19 ? [w.original,w.title] : [w.original,w.title,clean(w.cn),clean(w.zh),clean(w.name)]))
    .filter(t=>t!==title && t!==zh)
  return {
    spine, title, zh, director, year, country:row.country||undefined, url:row.url||undefined, releaseDate:row.releaseDate,
    douban, aliases:aliases.length ? aliases : undefined, kind:isSet ? 'set' : undefined, cover:posterFor(row),
  }
}
const results = items.filter(row=>row.spine && row.id!=='films:354').map(entry)
// #212 is not in the online catalogue. This documentary had its own historical spine.
results.push(entry({id:'history:212', spine:212, title:'Ingmar Bergman Makes a Movie', year:1963, country:'Sweden'}))
results.push(...releases.map(entry))
results.sort((a,b)=>a.spine-b.spine)
const seen = new Set()
assert.equal(results.length,1354)
for (const [i,r] of results.entries()) {
  assert.equal(r.spine, i+1)
  assert(r.title && r.zh && r.director && Number.isInteger(r.year) && r.year>1880 && r.year<=2026, 'Invalid entry #' + r.spine)
  if (r.url) assert(/^https:\/\/www\.criterion\.com\/(films|boxsets)\/\d+/.test(r.url))
  if (r.releaseDate) assert(/^\d{4}-\d{2}-\d{2}$/.test(r.releaseDate))
  if(r.douban) {
    assert(!seen.has(r.douban) && /^\d+$/.test(r.douban), 'Check duplicate or invalid Douban ID #' + r.spine)
    seen.add(r.douban)
  }
}
assert.equal(results[146].douban,'1291557')
assert.equal(results[1].douban,'1295399')
// Membership is edition-specific. Don't create synthetic Spines or add
// programme titles to the aliases used for matching the whole edition.
const standalone = new Map(results.filter(f => f.url && !f.kind).map(f => [f.url, f]))
function member(item) {
  if (Array.isArray(item)) {
    const [title, year, zh, url] = item
    // These two Olympic films also have standalone releases.
    const spine = title === 'Tokyo Olympiad' ? 155 : title === 'Visions of Eight' ? 1081 : undefined
    if (spine) assert.deepEqual([results[spine-1].title,results[spine-1].year], [title,year])
    return {title, year, zh, url, spine}
  }
  const source = index.get('films:' + item)
  assert(source?.year && source.url.includes('/films/' + item + '-'), 'Missing Criterion film ' + item)
  const {title, year, url} = source
  const single = standalone.get(url)
  if (single) return {title, year, zh:single.zh, spine:single.spine}
  const wiki = wikiByFilm.get(String(item)) || []
  const zh = translations[item] || clean(wiki[0]?.name)?.replaceAll('哥吉拉','哥斯拉')
  const ids = unique(wiki.map(r => r.douban))
  const douban = ids.length === 1 && !seen.has(ids[0]) ? ids[0] : undefined
  return {title, year, zh, url, douban}
}
const crosswalks = [extraMovies, shortMovies, olympicMovies, artMovies, subjectsByTitle]
const usedIds = {douban: new Map(), imdb:new Map(), tmdb:new Map()}
function withMovieIds(item) {
  const part = member(item)
  if (part.spine) return part
  const key = part.title + '|' + part.year
  const movie = typeof item === 'number' && criterionMovies[item]
  if (movie) {
    const [imdb, tmdb] = movie
    assert(wikiByFilm.get(String(item))?.some(w=>w.imdb === imdb), 'Review Criterion mapping: ' + key)
    Object.assign(part, {imdb, tmdb})
  }
  for (const ids of crosswalks) {
    const extra = ids[key] || ids[part.title]
    if (!extra) continue
    for (const field of ['imdb', 'tmdb']) {
      if (part[field] && extra[field]) assert.equal(part[field], extra[field], 'Conflicting ' + field + ': ' + key)
    }
    Object.assign(part, extra)
  }
  if (part.douban) assert(!seen.has(part.douban), 'Subject already has a Spine: ' + key)
  for (const [field, map] of Object.entries(usedIds)) {
    const id = part[field]
    if (!id) continue
    assert(!map.has(id) || map.get(id) === key, 'Duplicate ' + field + ': ' + key + ' and ' + map.get(id))
    map.set(id, key)
  }
  return part
}
for (const row of results) {
  const program = programs[row.spine]
  if (row.kind === 'set') assert(program?.length, 'Review programme for #' + row.spine)
  if (program) row.program = program.map(withMovieIds)
}
applyReviewedSubjects(results)
const partSubjects = new Set(results.flatMap(f => f.program ?? []).map(p => p.douban).filter(Boolean))
console.log('Unnumbered films:', {douban:partSubjects.size, imdb:usedIds.imdb.size, tmdb:usedIds.tmdb.size})
writeFileSync(new URL('../public/catalog.json',import.meta.url),'[\n'+results.map(row=>JSON.stringify(row)).join(',\n')+'\n]\n')
console.log({spines:results.length, douban:results.filter(r=>r.douban).length, chinese:results.filter(r=>r.zh).length, sets:results.filter(r=>r.kind==='set').length})
