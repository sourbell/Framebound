// Spine #900. Keys are the Criterion titles, with year on ambiguous titles.
// Source: https://huggingface.co/datasets/ada-datadruids/full_tmdb_movies_dataset
// Checked the title, the film or edition year and running time against:
// https://www.criterion.com/films/29360-100-years-of-olympic-films-1912-2012
// Douban IDs: exact IMDb matches in https://github.com/ourbits/PtGen/blob/main/internal_map/douban_imdb_map.json
// and Wikidata P4529 via P345 / P4947. The event, release and restoration years
// may differ. For Nagano 1998 and Olympic Glory use the TMDB title/runtime:
// the two festival films are distinct despite conflicting Wikidata labels.
// The 1912 Stockholm restoration is dated 2016 by Criterion and 2017 by TMDB.
// Tokyo Olympiad and Visions of Eight have independent spines (#155 and #1081).
// Olympia is counted as one work but has two movie IDs (677 and 685).
// Do not associate a partial viewing or either film's ID with the whole work.
export default {
  "The Games of the V Olympiad Stockholm, 1912": { tmdb: 470385, imdb: "tt7241484", douban: "27113577" },
  "The Olympic Games Held at Chamonix in 1924": { tmdb: 470824, imdb: "tt7262026", douban: "27123695" },
  "The Olympic Games as They Were Practiced in Ancient Greece": { tmdb: 470826, imdb: "tt7266916" },
  "The Olympic Games in Paris 1924": { tmdb: 470830, imdb: "tt0255274" },
  "The White Stadium": { tmdb: 270944, imdb: "tt0194523" },
  "The IX Olympiad in Amsterdam": { tmdb: 470833, imdb: "tt7266936", douban: "27170769" },
  "The Olympic Games, Amsterdam 1928": { tmdb: 470835, imdb: "tt0255441" },
  "Youth of the World": { tmdb: 424648, imdb: "tt0247443", douban: "3532506" },
  "Fight Without Hate": { tmdb: 471010, imdb: "tt7254920" },
  "XIVth Olympiad: The Glory of Sport": { tmdb: 471011, imdb: "tt0221719", douban: "5084125" },
  "The VI Olympic Winter Games, Oslo 1952": { tmdb: 471013, imdb: "tt0217126", douban: "27170771" },
  "Where the World Meets": { tmdb: 471015, imdb: "tt0121444", douban: "5108766" },
  "Gold and Glory": { tmdb: 471016, imdb: "tt0089282", douban: "5048753" },
  "Memories of the Olympic Summer of 1952": { tmdb: 471017, imdb: "tt0345678", douban: "5121073" },
  "White Vertigo": { tmdb: 471018, imdb: "tt0049916" },
  "Olympic Games, 1956": { tmdb: 471019, imdb: "tt0255438" },
  "The Melbourne Rendez-vous": { tmdb: 320284, imdb: "tt0165926" },
  "Alain Mimoun": { tmdb: 471020, imdb: "tt7242416" },
  "The Horse in Focus": { tmdb: 471021, imdb: "tt7262382" },
  "People, Hopes, Medals": { tmdb: 471022, imdb: "tt1985144", douban: "27170781" },
  "The Grand Olympics": { tmdb: 149281, imdb: "tt0054940", douban: "5059519" },
  "IX Olympic Winter Games, Innsbruck 1964": { tmdb: 471031, imdb: "tt0226800", douban: "26338427" },
  "Sensation of the Century": { tmdb: 471032, imdb: "tt7262782", douban: "27170783" },
  "13 Days in France": { tmdb: 268655, imdb: "tt0189330", douban: "4263931" },
  "Snows of Grenoble": { tmdb: 471033, imdb: "tt1619032" },
  "The Olympics in Mexico": { tmdb: 118881, imdb: "tt0064756", douban: "2995423" },
  "Sapporo Winter Olympics": { tmdb: 444974, imdb: "tt0069222", douban: "5055146" },
  "White Rock|1977": { tmdb: 379363, imdb: "tt0076916", douban: "24875147" },
  "Games of the XXI Olympiad": { tmdb: 446757, imdb: "tt0202928", douban: "5088825" },
  "Olympic Spirit|1980": { tmdb: 471035, imdb: "tt7266258", douban: "27170784" },
  "O Sport, You Are Peace!": { tmdb: 335172, imdb: "tt0151789", douban: "24842936" },
  "A Turning Point|1984": { tmdb: 471036, imdb: "tt7266388", douban: "27170786" },
  "16 Days of Glory": { tmdb: 376400, imdb: "tt0090559", douban: "5048345" },
  "Calgary ’88: 16 Days of Glory": { tmdb: 471038, imdb: "tt0097005" },
  "Seoul 1988": { tmdb: 471042, imdb: "tt15146486" },
  "Hand in Hand|1989": { tmdb: 471043, imdb: "tt7266728", douban: "27170787" },
  "Beyond All Barriers|1989": { tmdb: 471044, imdb: "tt7266776", douban: "27170788" },
  "One Light, One World": { tmdb: 471045, imdb: "tt7266800" },
  "Marathon|1993": { tmdb: 463104, imdb: "tt0185456", douban: "3071119" },
  "Lillehammer ’94: 16 Days of Glory": { tmdb: 471047, imdb: "tt0230461", douban: "5147420" },
  "Atlanta’s Olympic Glory": { tmdb: 471048, imdb: "tt0117237", douban: "5109763" },
  "Nagano ’98 Olympics: Stories of Honor and Glory": { tmdb: 471049, imdb: "tt0230560", douban: "5147378" },
  "Olympic Glory|1999": { tmdb: 471050, imdb: "tt0186420", douban: "5093156" },
  "Sydney 2000: Stories of Olympic Glory": { tmdb: 471051, imdb: "tt0811097", douban: "5205334" },
  "Salt Lake City 2002: Bud Greenspan’s Stories of Olympic Glory": { tmdb: 55454, imdb: "tt0414472", douban: "5227810" },
  "Bud Greenspan’s Athens 2004: Stories of Olympic Glory": { tmdb: 471056, imdb: "tt7257948", douban: "25747956" },
  "Bud Greenspan’s Torino 2006: Stories of Olympic Glory": { tmdb: 471057, imdb: "tt1312953", douban: "5179269" },
  "The Everlasting Flame|2010": { tmdb: 471058, imdb: "tt1491616", douban: "4016665" },
  "Bud Greenspan Presents Vancouver 2010: Stories of Olympic Glory": { tmdb: 471059, imdb: "tt1823265" },
  "First|2012": { tmdb: 145656, imdb: "tt2291230", douban: "25747883" },
};
