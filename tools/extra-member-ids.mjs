// Per-film IDs only. Wikidata items below use P345 (IMDb), P4947 (TMDB
// movie, not TV/collection) and P4529 (Douban). Other Douban matches were
// checked by IMDb ID + title in the public metadata crosswalk:
// https://github.com/ourbits/PtGen/blob/main/internal_map/douban_imdb_map.json
export default {
  // #1159 Douban uses Arabic numerals. Keep the display typography.
  'Infernal Affairs II': {aliases:['无间道2','Infernal Affairs 2']},
  'Infernal Affairs III': {aliases:['无间道3：终极无间','Infernal Affairs 3']},
  // #1082 No Regret (Marlon Riggs, 1993), TMDB movie snapshot v11.
  'Non, Je Ne Regrette Rien (No Regret)': {tmdb: 281084, imdb: 'tt0137129'},
  // #88 https://www.wikidata.org/wiki/Q1542476 and Q1436866 (not the series Q20051329).
  'Ivan the Terrible, Part I': {tmdb: 9797, douban: '1298182', imdb: 'tt0037824'},
  'Ivan the Terrible, Part II': {tmdb: 43118, douban: '1474367', imdb: 'tt0051790'},

  // #169 https://www.wikidata.org/wiki/Q104883643 and Q7462567.
  // https://movie.douban.com/awards/sundance/3/nominees links Jimi to 1470499.
  // Otis has a 1987 release date in IMDb/Douban; Criterion dates it to 1986.
  'Jimi Plays Monterey': {tmdb: 26028, douban: '1470499', imdb: 'tt0093312'},
  'Shake! Otis at Monterey': {tmdb: 61708, douban: '3720239', imdb: 'tt0093951'},

  // #185 https://www.wikidata.org/wiki/Q2856966 (the short, not Love at Twenty).
  'Antoine and Colette': {tmdb: 256, douban: '3161902', imdb: 'tt1180329'},

  // #360 https://www.wikidata.org/wiki/Q7661117
  // https://cinescout.dunnesquared.dev/movie/44784 links Take 2½ to tt0436811.
  // Douban lists the latter as 2006 rather than the 2005 festival premiere.
  'Symbiopsychotaxiplasm: Take One': {tmdb: 44783, douban: '1876327', imdb: 'tt0296881'},
  'Symbiopsychotaxiplasm: Take 2½': {tmdb: 44784, douban: '2004707', imdb: 'tt0436811'},

  // #480 https://www.wikidata.org/wiki/Q110818465, Q115536959 and Q4659647.
  // The original catalogue used 1298561 for #480, but it is only the first film.
  'The Human Condition I: No Greater Love': {tmdb: 31217, douban: '1298561', imdb: 'tt0053114'},
  'The Human Condition II: Road to Eternity': {tmdb: 34528, douban: '1441038', imdb: 'tt0053115'},
  'The Human Condition III: A Soldier’s Prayer': {tmdb: 34530, douban: '1441039', imdb: 'tt0055233'},

  // #496 https://www.wikidata.org/wiki/Q860425 and Q1068674.
  'Che: Part One — The Argentine': {tmdb: 8881, douban: '1929402', imdb: 'tt0892255'},
  'Che: Part Two — Guerrilla': {tmdb: 8880, douban: '1471508', imdb: 'tt0374569'},

  // #578 https://www.wikidata.org/wiki/Q261817, Q3022144 and Q613216.
  'À propos de Nice': {tmdb: 47831, douban: '1401909', imdb: 'tt0021576'},
  'Taris': {tmdb: 49836, douban: '1401910', imdb: 'tt0022462'},
  'Zéro de conduite': {tmdb: 44494, douban: '1294518', imdb: 'tt0024803'},

  // #1103 https://www.wikidata.org/wiki/Q691478
  'Once Upon a Time in China and America': {tmdb: 10620, douban: '1292843', imdb: 'tt0120530'},

  // #1341 https://www.wikidata.org/wiki/Q3043632, Q7665651, Q3208670 and Q14756870.
  'Mortu nega': {tmdb: 218117, douban: '3122894', imdb: 'tt0095658'},
  'São Paulo, Incorporated': {tmdb: 74360, douban: '1925778', imdb: 'tt0195324'},
  'The Woman with the Knife': {tmdb: 611775, imdb: 'tt0064322'},
  'The Stranger and the Fog': {tmdb: 266230, douban: '3222781', imdb: 'tt0071549'},

  // #1345 https://www.wikidata.org/wiki/Q2046050, Q384408 and Q2426434.
  'He Who Gets Slapped': {tmdb: 27511, douban: '2032216', imdb: 'tt0014972'},
  'The Scarlet Letter': {tmdb: 85638, douban: '2265297', imdb: 'tt0017350'},
  'The Wind': {tmdb: 31416, douban: '1307994', imdb: 'tt0019585'},
}
