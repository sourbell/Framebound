// Supplementary Douban IDs for unnumbered works, keyed by Criterion title.
// Joined Criterion film IDs (Wikidata P9584) to IMDb (P345), then verified
// each subject against its title, year and IMDb in the public crosswalk:
// https://github.com/ourbits/PtGen/blob/main/internal_map/douban_imdb_map.json
// Year labels can differ by one for festival and theatrical releases.
export default {
  // TSPDT IMDb IDs cross-checked against the MovieLens-Douban records.
  'Xala|1975': {douban: '1962586'}, // tt0073915
  'Mothlight|1963': {douban: '1463715'}, // tt0057324
  'Paul Robeson: Tribute to an Artist': {douban: '1924241'}, // #369 tt0079704
  'La Jetée': {douban: '1306626'}, // #387 tt0056119
  'Sans Soleil': {douban: '1401901'}, // #387 tt0084628
  // https://www.criterion.com/films/30209-king-kong-vs-godzilla lists 1963.
  // The 1962 Japanese cut is a supplement and maps to 1463226 (tt13364334).
  'King Kong vs. Godzilla': {douban: '36184316'}, // #1000 tt0056142
  'Black Is . . . Black Ain’t': {douban: '5342781'}, // #1082 tt0109285
  'The Seventh Continent': {douban: '1437410'}, // #1163 tt0098327
  'Benny’s Video': {douban: '1401584'}, // #1163 tt0103793
  'India Song': {douban: '1298347'}, // #1172 tt0073166
  'Mangrove': {douban: '35207744'}, // #1177 tt10551100
  'Lovers Rock': {douban: '35191268'}, // #1177 tt10551102
  'Red, White and Blue': {douban: '35207749'}, // #1177 tt10551108
  'Education': {douban: '35207747'}, // #1177 tt10551106
  'The Tall T': {douban: '3145443'}, // #1186 tt0051047
  'Decision at Sundown': {douban: '3240335'}, // #1186 tt0050296
  'Buchanan Rides Alone': {douban: '1297901'}, // #1186 tt0051437
  'The Red Balloon': {douban: '1326038'}, // #1200 tt0048980
  'News from Home': {douban: '1902009'}, // #1203 tt0076452
  'Emitaï': {douban: '1962584'}, // #1217 tt0067048
  'Ceddo': {douban: '1962587'}, // #1217 tt0077309
  'Brief Encounters': {douban: '3269446'}, // #1229 tt0061883
  'The Long Farewell': {douban: '1299857'}, // #1229 tt0092905
  'Chronicle of the Years of Fire': {douban: '1471796'}, // #1296 tt0072782
  'The Fall of Otrar': {douban: '3610137'}, // #1296 tt0104224
  '20th Century Women': {douban: '26389928'}, // #1322 tt4385888
}
