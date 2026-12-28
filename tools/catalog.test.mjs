import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {edition} from '../src/editions.js'
import {alternate, backdrop, thumbnail, titleKey, titleLogo} from '../src/artwork.js'
import titleArt from '../src/title-art.json' with {type: 'json'}
import movieIds from '../src/tmdb-ids.json' with {type:'json'}
import {filmKey,indexCatalog,match,findFilm} from '../src/collection.js'
import {verifiedCover} from './edition-covers.mjs'
import {applyReviewedSubjects} from './reviewed-subjects.mjs'

const rows = JSON.parse(readFileSync(new URL('../public/catalog.json', import.meta.url), 'utf8'))
const at = spine => rows[spine - 1]

test('Box-only identities are distinct, matchable movies, never duplicate a Spine or borrow its cover', () => {
  const index = indexCatalog(rows)
  const parts = [...index.members.values()]
  assert.equal(parts.length, 405)
  const standalone = new Set(Object.values(movieIds))
  for (const [key, expected] of Object.entries({douban:390, imdb:402, tmdb:387})) {
    const ids = parts.map(m=>m[key]).filter(Boolean)
    assert.equal(ids.length, expected)
    assert.equal(new Set(ids).size, expected)
  }
  for (const part of parts) {
    assert.equal(part.spine, undefined)
    assert.equal(edition(part).cover, undefined)
    if (part.imdb) assert.match(part.imdb, /^tt\d+$/)
    if (part.tmdb) {
      assert.ok(Number.isSafeInteger(part.tmdb) && part.tmdb>0 && !standalone.has(part.tmdb))
      assert.ok(part.imdb && !movieIds[part.imdb])
    }
    if (part.douban) assert.equal(match({id:part.douban}, index), part)
    else assert.equal(match({title:part.title,year:part.year},index),part)
  }
  assert.deepEqual(at(1159).program.map(m=>[m.douban,m.tmdb]),[['1307914',10775],['1307106',11647],['1307694',14310]])
  assert.equal(at(480).douban,undefined)
  assert.equal(at(480).program[0].douban,'1298561')
})

test('Homepage title art follows verified movie identities, not spine numbers or names', () => {
  const logos = rows.map(titleLogo).filter(Boolean)
  assert.equal(logos.length, Object.keys(titleArt).length)
  assert.equal(new Set(logos.map(logo => logo.src)).size, logos.length)
  for (const {language, src, srcSet} of logos) {
    assert.match(language, /^[a-z]{2}$/)
    assert.match(src, /^https:\/\/image\.tmdb\.org\/t\/p\/w500\/[a-zA-Z0-9]+\.png$/)
    assert.equal(srcSet, src + ' 1x, ' + src.replace('/w500/', '/w780/') + ' 1.56x')
  }
  assert.equal(titleLogo(at(147)).language, 'zh')
  assert.equal(titleKey(at(5)), 147) // TMDB 147 is not spine 147.
  assert.equal(titleKey(at(147)), 843)
  assert.equal(titleLogo(at(5)).language, 'fr')
  assert.equal(titleLogo(at(298)).language, 'ja') // Japanese lettering mislabelled by the source
  assert.equal(titleLogo({...at(147), url: undefined}), undefined)
  assert.equal(titleLogo({...at(147), kind: 'set'}), undefined)
  assert.equal(titleLogo(at(480)), undefined)
})

test('Chinese-led title art keeps the film identity and distinguishes alternate release titles', () => {
  const chinese = rows.filter(f => titleLogo(f)?.language === 'zh')
  assert.ok(chinese.length >= 162)
  for (const [language, , variant] of Object.values(titleArt)) {
    if (variant !== undefined) {
      assert.equal(variant, 'alias')
      assert.equal(language, 'zh')
    }
  }
  for (const spine of [2, 51, 147, 857, 858, 859, 1350]) {
    assert.equal(titleLogo(at(spine)).language, 'zh')
    assert.equal(titleLogo(at(spine)).alternateTitle, false)
  }
  const film = at(1317)
  assert.equal(film.zh, '普通事故')
  assert.equal(titleKey(film), 1456349)
  assert.equal(titleLogo(film).language, 'zh')
  assert.equal(titleLogo(film).alternateTitle, true)
  assert.match(titleLogo(film).src, /\/hYKhF1MWmbhpwC8pNdjIOkIh2rd\.png$/)
  assert.equal(titleLogo({...film, url: undefined}), undefined)
})

test('Title-art coverage includes the catalogue, keeps TV IDs separate and skips composite editions', () => {
  const eligible = rows.map(titleKey).filter(Boolean)
  assert.equal(eligible.filter(k => typeof k === 'string').length, 9)
  assert.equal(new Set(eligible).size, eligible.length)
  assert.equal(titleKey(at(262)), 'tv-33153')
  assert.equal(titleKey(at(263)), 5961)
  for (const film of rows.filter(f => f.kind === 'set' || [480, 496].includes(f.spine))) {
    assert.equal(titleKey(film), undefined)
    assert.equal(titleLogo(film), undefined)
  }
  assert.equal(titleLogo(at(116)).language, 'ja')
  assert.notEqual(titleLogo(at(262)).src, titleLogo(at(263)).src)
  assert.equal(titleLogo(at(879)).language, 'en') // English-dominant bilingual logo
  assert.equal(titleLogo(at(972)).language, 'zh')
  assert.ok(Object.keys(titleArt).length > eligible.length * 2 / 3)
})

test('Each title gets its own edition and backdrop, never a shared mood image', () => {
  const examples = [5, 17, 51].map(at)
  assert.equal(new Set(examples.map(f => thumbnail(edition(f).cover))).size, 3)
  assert.deepEqual(examples.map(backdrop), ['63HcRYJI4LKeo8sINlL71ZtlUFY','agwkvkJTJrpRlheTn1Qe1qEgJh4','ziRWOYnl6e2JUaHYmFLR1kfcECM'].map(id =>
    'https://image.tmdb.org/t/p/w1280/' + id + '.jpg'))
  const images = rows.map(backdrop).filter(Boolean)
  assert.equal(images.length, 1258)
  assert.equal(new Set(images).size, images.length)
  assert.equal(backdrop(at(66)), undefined)
  assert.equal(backdrop(at(496)), undefined)
  assert.equal(backdrop({...at(1), url: undefined}), undefined)
  assert.equal(backdrop({...at(1), url: at(66).url}), undefined)
  assert.match(backdrop(at(911)), /v3q0Dtz7DxIhYBeObhejfZ6gAyR/)
  assert.match(backdrop(at(944)), /wXzqtoBaQONFDgsHkeSZ2TuELoi/)
  assert.notEqual(backdrop(at(262)), backdrop(at(263)))
  const thumbs = rows.map(f => thumbnail(edition(f).cover)).filter(Boolean)
  assert.equal(thumbs.length, 1353)
  assert.equal(new Set(thumbs).size, thumbs.length)
  assert.equal(thumbnail(edition(at(212)).cover), undefined)
  assert.match(thumbnail(edition(at(1)).cover), /_small\.jpg$/)
  assert.equal(alternate(edition(at(5)).cover, 'cover'), edition(at(5)).cover)
  assert.equal(alternate(backdrop(at(1)), 'backdrop'), backdrop(at(1)).replace('image.tmdb.org', 'media.themoviedb.org'))
  assert.equal(alternate(backdrop(at(262)), 'backdrop'), undefined)
  for (const img of images) assert.match(img, /^https:\/\/(images\.metahub\.space\/background\/medium\/tt\d+\/img|image\.tmdb\.org\/t\/p\/w1280\/[a-zA-Z0-9]+\.jpg)$/)
})

test('Sleeves keep their edition colour and readable ink with or without an online cover', () => {
  assert.equal(edition(at(2)).color, '#010101')
  assert.equal(edition(at(2)).cover, at(2).cover)
  assert.equal(edition(at(147)).color, '#653614')
  assert.match(edition(at(108)).cover, /criterion-production\/films\/07f4eeb7/)
  assert.equal(edition(at(212)).cover, undefined)
  assert.equal(edition(at(1350)).color, edition({spine:1350}).color)
  for (const film of rows) {
    const {color, ink, cover} = edition(film)
    assert.match(color, /^#[0-9a-f]{6}$/i)
    assert.notEqual(ink, color)
    if (cover && cover !== film.cover) {
      assert.match(cover, /^https:\/\/s3\.amazonaws\.com\/criterion-production\/(films|product_images|release_boxshots)\/[A-Za-z0-9_/-]+_original\.jpg$/)
    }
  }
})

test('New releases and recovered editions use matching official art, not a title or list position', () => {
  assert.deepEqual(rows.filter(f => !edition(f).cover).map(f => f.spine), [212])
  for (const film of rows.filter(f => [876, 1159].includes(f.spine) || f.spine >= 1329)) {
    const {cover} = edition(film)
    assert.equal(cover, verifiedCover(film))
    assert.equal(verifiedCover({...film, url: at(1).url}), undefined)
    assert.equal(verifiedCover({...film, spine: 1}), undefined)
    const prefix = film.kind === 'set' ? 'product_images/' : 'films/'
    assert.ok(cover.startsWith('https://images.criterion.com/' + prefix))
    assert.match(cover, /_large\.jpg$/)
    assert.equal(thumbnail(cover), cover.replace(/_large\.jpg$/, '_small.jpg'))
    assert.equal(alternate(cover, 'cover'), cover)
  }
  assert.match(edition(at(1350)).cover, /ccdc77fc2dadda23bd4f00d130555696/)
  assert.match(edition(at(1354)).cover, /fa9fa64724308ccff70f6da6492937bc/)
})

test('Unique ordered spine numbers, editorial labels and valid sources', () => {
  assert.equal(rows.length, 1354)
  for (const [i, film] of rows.entries()) {
    assert.equal(film.spine, i + 1)
    assert.ok(film.title && film.zh && film.director && Number.isInteger(film.year))
    if (film.spine !== 212) assert.match(film.url, /^https:\/\/www\.criterion\.com\/(films|boxsets)\/\d+/)
    if (film.cover) assert.match(film.cover, /^https:\/\/(s3\.amazonaws\.com\/criterion-production|images\.criterion\.com|image\.tmdb\.org)\//)
    if (film.aliases) assert.equal(new Set(film.aliases).size, film.aliases.length)
    if (film.spine > 1340) assert.match(film.releaseDate,/^2027-0[123]-\d\d$/)
  }
})

test('No reused Douban IDs, accidental box-set matches or known title collisions', () => {
  const ids = rows.filter(row=>row.douban).map(row=>row.douban)
  assert.equal(new Set(ids).size, ids.length)
  assert.ok(ids.length >= 1090 && ids.every(id => /^\d+$/.test(id)))
  assert.equal(at(88).kind, 'set')
  assert.ok(rows.filter(row=>row.kind==='set').every(row=>!row.douban))
  assert.notEqual(at(911).douban, '5225657')
  assert.equal(at(944).douban, '1300411')
  assert.equal(at(212).url, undefined)
})

test('CC direct subjects are unique across all single works and stable across reissues', () => {
  const index = indexCatalog(rows)
  const singles = rows.filter(f => !f.program)
  assert.deepEqual(singles.filter(f => !f.douban).map(f => f.spine), [])
  assert.equal(at(1352).douban, '3089572')
  assert.ok(findFilm(at(1352), '同行枪手') && findFilm(at(1352), '父子枭雄'))
  assert.equal(at(262).douban, '33477260')
  assert.equal(at(263).douban, '1292784')
  assert.equal(at(940).douban, '5050536')
  const works = [...singles, ...index.members.values()].filter(f => f.douban)
  assert.equal(index.byId.size, works.length)
  for (const f of works) {
    assert.match(f.douban, /^[1-9]\d+$/)
    assert.equal(match({id:f.douban}, index), f)
  }
  for (const row of rows.filter(f => f.program)) {
    assert.equal(row.douban, undefined)
    for (const part of row.program.filter(p => !p.spine)) {
      assert.equal(part.douban, index.members.get(filmKey(part)).douban)
    }
  }
  assert.equal(index.byId.get('1478040').year, 1960)
  assert.equal(index.byId.get('1722577').year, 1972)
  assert.equal(index.byId.has('1297424'), false)
  assert.equal(index.byId.has('1299633'), false)
})

test('reapplying reviewed subjects is stable, and conflicting upstream IDs stop the build', () => {
  const copy = structuredClone(rows)
  delete copy[1351].douban
  assert.deepEqual(applyReviewedSubjects(copy), rows)
  copy[1351].douban = '1291557'
  assert.throws(() => applyReviewedSubjects(copy), /Recheck Gunman/)
})

test('Reference films have Chinese names, correct directors and verified links', () => {
  for(const [spine, title, zh, director, douban] of [
    [1,'Grand Illusion','大幻影','让·雷诺阿','1294808'],
    [2,'Seven Samurai','七武士','黑泽明','1295399'],
    [147,'In the Mood for Love','花样年华','王家卫','1291557'],
    [690,'The Housemaid','女佣','金绮泳','1401523'],
    [1346,'Kung Fu Hustle','功夫','周星驰','1291543'],
  ]) {
    const r = at(spine)
    assert.deepEqual([r.title,r.zh,r.director,r.douban],[title,zh,director,douban])
  }
  assert.ok(at(690).aliases.includes('下女'))
  assert.ok(at(2).aliases.includes('七人の侍'))
})

test('Only sets and the two multipart editions have programmes; members preserve catalogue identities', () => {
  assert.equal(rows.filter(f => f.kind === 'set').length, 95)
  const catalogueIds = new Set(rows.map(f => f.douban).filter(Boolean))
  for (const film of rows) {
    const context = '#' + film.spine
    if (film.kind !== 'set' && ![480, 496].includes(film.spine)) {
      assert.equal(film.program, undefined, context)
      continue
    }
    assert.ok(Array.isArray(film.program) && film.program.length >= 2, context)
    const identities = new Set()
    for (const member of film.program) {
      const {title, year, spine, url, douban} = member
      assert.ok(typeof title === 'string' && title.trim() && Number.isInteger(year), context)
      const key = title.trim() + ' (' + year + ')'
      const item = context + ': ' + key
      assert.ok(!identities.has(key), item)
      identities.add(key)
      if (spine !== undefined) {
        const target = at(spine)
        assert.ok(target && target.spine === spine && target.kind !== 'set', item)
        assert.deepEqual([title, year], [target.title, target.year], item)
        assert.equal(url, undefined, item)
        assert.equal(douban, undefined, item)
      } else {
        if (url !== undefined) assert.match(url, /^https:\/\/www\.criterion\.com\/films\/\d+(?:-[a-z0-9-]+)?$/, item)
        if (douban !== undefined) {
          assert.match(douban, /^\d+$/, item)
          assert.ok(!catalogueIds.has(douban), item)
        }
      }
    }
  }
})

test('Programmes preserve film order, unnumbered works, nested volumes and same-title shorts', () => {
  const program = spine => at(spine).program
  assert.deepEqual(program(856).map(m => m.spine), [857, 858, 859])
  assert.equal(program(1159).length, 3)
  assert.equal(program(1159)[0].douban, '1307914')
  assert.ok(program(1159).every(m => !m.spine && m.url && m.douban))
  assert.equal(program(679).length, 25)
  assert.equal(program(900).length, 53)
  assert.deepEqual(program(518), [...program(184), ...program(517)])
  assert.equal(program(185).length, 5)
  assert.equal(program(185)[0].spine, 5)
  assert.equal(program(185)[1].title, 'Antoine and Colette')
  assert.equal(program(185)[1].spine, undefined)
  assert.equal(program(1341).length, 4)
  assert.equal(program(1341)[0].title, 'Mortu nega')
  assert.equal(program(1345).length, 3)
  assert.equal(program(1345).at(-1).title, 'The Wind')
  assert.equal(program(468).length, 23)
  assert.deepEqual(program(468).filter(m => m.title === 'Sea Urchins').map(m => m.year).sort(), [1928, 1954])
})
