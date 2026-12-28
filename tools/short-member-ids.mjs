// Public film metadata only. Keys are Criterion programme titles, not search
// aliases. TMDB IDs are movie records (Wikidata P4947 or Letterboxd movie
// links); never map an episode to the number of its parent television series.
// Douban crosswalk: https://raw.githubusercontent.com/ourbits/PtGen/main/internal_map/douban_imdb_map.json
// Matched on exact IMDb ID, with title and year checks. Absent IDs are omitted.
export default {
  // #1030 https://www.wikidata.org/wiki/Q41148 (films directed by Martin Scorsese)
  // https://letterboxd.com/film/its-not-just-you-murray/ — PtGen's release year
  // differs, but both the full translated title and the IMDb number match.
  'Italianamerican': { tmdb: 91459, douban: '1466199', imdb: 'tt0071680' },
  'American Boy': { tmdb: 33470, douban: '1918064', imdb: 'tt0077157' },
  'The Big Shave': { tmdb: 48714, douban: '1466929', imdb: 'tt0061402' },
  'It’s Not Just You, Murray!': { tmdb: 36893, douban: '1918058', imdb: 'tt0058242' },
  'What’s a Nice Girl Like You Doing in a Place Like This?': { tmdb: 48717, douban: '1918057', imdb: 'tt0057680' },

  // #1291 https://www.wikidata.org/wiki/Q46139 (Man Ray, P57)
  // https://www.wikidata.org/wiki/Q6507581 · Q1334558 · Q3820137 · Q6529775
  'Le retour à la raison': { tmdb: 138752, douban: '1580638', imdb: 'tt0014406' },
  'Emak bakia': { tmdb: 135318, douban: '1580642', imdb: 'tt0125073' },
  'L’étoile de mer': { tmdb: 93520, douban: '1580640', imdb: 'tt0146367' },
  'Les mystères du château du dé': { tmdb: 138750, douban: '1764388', imdb: 'tt0145923' },

  // #808 https://www.wikidata.org/wiki/Q2299721 · Q97958872 · Q576581
  // https://letterboxd.com/film/faces-of-november/
  'Primary': { tmdb: 133, douban: '1941752', imdb: 'tt0054205' },
  'Adventures on the New Frontier': { tmdb: 379895, imdb: 'tt0950780' },
  'Crisis': { tmdb: 162494, douban: '4110339', imdb: 'tt0263238' },
  'Faces of November': { tmdb: 322400, douban: '4219887', imdb: 'tt1727578' },

  // #406 https://www.wikidata.org/wiki/Q97959068 · Q97958923
  // https://letterboxd.com/film/night-journey/ (Alexander Hammid, Martha Graham;
  // dated 1960 by Letterboxd, 1961 by Criterion and 1962 by IMDb).
  'A Dancer’s World': { tmdb: 151381, douban: '3031528', imdb: 'tt1116031' },
  'Appalachian Spring': { tmdb: 258233, douban: '2130872', imdb: 'tt0478971' },
  'Night Journey': { tmdb: 132375, douban: '2130874', imdb: 'tt0422824' },

  // #79 https://www.wikidata.org/wiki/Q352971 (W. C. Fields, P161)
  // Q7737145, Q5879376, Q7756869, Q7733524, Q7715606, Q3222119
  // https://movie.douban.com/subject/1946487/ (The Golf Specialist, 1930)
  'The Golf Specialist': { tmdb: 37358, douban: '1946487', imdb: 'tt0020927' },
  'Pool Sharks': { tmdb: 52276, douban: '1946486', imdb: 'tt0005910' },
  'The Pharmacist': { tmdb: 52282, douban: '1946535', imdb: 'tt0024446' },
  'The Fatal Glass of Beer': { tmdb: 52280, douban: '1946533', imdb: 'tt0022883' },
  'The Barber Shop': { tmdb: 52283, douban: '1946537', imdb: 'tt0023779' },
  'The Dentist': { tmdb: 52279, douban: '1946532', imdb: 'tt0022807' },

  // #737 https://www.wikidata.org/wiki/Q6529244 (Les Blank, P57)
  // Edition, director and identifiers cross-checked with the linked movie pages:
  // https://letterboxd.com/film/the-blues-accordin-to-lightnin-hopkins/
  // https://letterboxd.com/film/god-respects-us-when-we-work-but-loves-us-when-we-dance/
  // https://letterboxd.com/film/spend-it-all/ · https://letterboxd.com/film/a-well-spent-life/
  // https://letterboxd.com/film/yum-yum-yum-a-taste-of-cajun-and-creole-cooking/
  // https://letterboxd.com/film/the-maestro-king-of-the-cowboy-artists/
  // https://letterboxd.com/film/sworn-to-the-drum-a-tribute-to-francisco-aguabella/
  'The Blues Accordin’ to Lightnin’ Hopkins': { tmdb: 185181, imdb: 'tt0064099' },
  'God Respects Us When We Work, but Loves Us When We Dance': { tmdb: 266697, imdb: 'tt0063016' },
  'Spend It All': { tmdb: 163366, douban: '3440067', imdb: 'tt0067782' },
  'A Well Spent Life': { tmdb: 124019, imdb: 'tt0067968' },
  'Dry Wood': { tmdb: 208781, imdb: 'tt0070005' },
  'Hot Pepper': { tmdb: 85633, imdb: 'tt0070193' },
  'Always for Pleasure': { tmdb: 85637, douban: '4248264', imdb: 'tt0077154' },
  'Garlic Is as Good as Ten Mothers': { tmdb: 85642, douban: '4317396', imdb: 'tt0080776' },
  'Sprout Wings and Fly': { tmdb: 259189, imdb: 'tt0086353' },
  'In Heaven There Is No Beer?': { tmdb: 85643, imdb: 'tt0087465' },
  'Gap-Toothed Women': { tmdb: 154032, imdb: 'tt0095199' },
  'Yum, Yum, Yum! A Taste of Cajun and Creole Cooking': { tmdb: 199137, imdb: 'tt0100997' },
  'The Maestro: King of the Cowboy Artists': { tmdb: 85655, imdb: 'tt0113734' },
  'Sworn to the Drum: A Tribute to Francisco Aguabella': { tmdb: 256536, douban: '5110446', imdb: 'tt0114595' },

  // #495 https://www.criterion.com/films/3560-the-golden-age-of-television
  // All eight have specific movie pages for the live TV productions (not remakes).
  // https://letterboxd.com/film/marty-1953/ · https://letterboxd.com/film/patterns-1955/
  // https://letterboxd.com/film/no-time-for-sergeants-1955-1/
  // https://letterboxd.com/film/a-wind-from-the-south-1955/
  // https://letterboxd.com/film/bang-the-drum-slowly-1956/
  // https://letterboxd.com/film/requiem-for-a-heavyweight-1956/
  // https://letterboxd.com/film/the-comedian-1957/
  // https://www.wikidata.org/wiki/Q5243403 · https://letterboxd.com/film/days-of-wine-and-roses-1958/
  'Marty': { tmdb: 409952, douban: '25944662', imdb: 'tt0245266' },
  'Patterns': { tmdb: 979959, imdb: 'tt0622424' },
  'No Time for Sergeants': { tmdb: 406484, douban: '4002481', imdb: 'tt0394965' },
  'A Wind from the South': { tmdb: 406480, imdb: 'tt0320767' },
  'Bang the Drum Slowly': { tmdb: 365498, douban: '4002492', imdb: 'tt0202808' },
  'Requiem for a Heavyweight': { tmdb: 760499, douban: '4002490', imdb: 'tt0049669' },
  'The Comedian': { tmdb: 1091037, douban: '4002502', imdb: 'tt0050259' },
  'Days of Wine and Roses': { tmdb: 365499, douban: '4002509', imdb: 'tt0051523' },

  // #655 https://letterboxd.com/film/rupture/ · https://letterboxd.com/film/happy-anniversary/
  // https://www.criterionchannel.com/films/negs41aW/feeling-good — originally
  // a 1965/66 segment, re-edited as a short in 1971 and reissued in 2010.
  // https://letterboxd.com/film/feeling-good/ · https://www.wikidata.org/wiki/Q28494386
  'Rupture': { tmdb: 188191, douban: '4902950', imdb: 'tt0411819' },
  'Happy Anniversary': { tmdb: 139592, imdb: 'tt0056066' },
  'Feeling Good': { tmdb: 207123, douban: '5375388', imdb: 'tt1708524' },

  // #100 https://www.criterion.com/films/638-beastie-boys-video-anthology
  // https://letterboxd.com/film/shadrach-1989/ · https://www.wikidata.org/wiki/Q112814944
  // Exclude the 59-minute Sabotage compilation (TMDB 547264) and the entire
  // Video Anthology (TMDB 283462) from individual music-video links.
  // https://www.imdb.com/title/tt0167030/ (three-minute video, Spike Jonze)
  // https://www.imdb.com/title/tt6810450/ (Evan Bernard's version of Root Down)
  // Other individual credits: https://www.imdb.com/title/{imdb}/. Ricky’s Theme
  // and Holy Snappers have no independently verified IDs here.
  'Intergalactic': { imdb: 'tt6810564' },
  'Shake Your Rump': { imdb: 'tt12371030' },
  'Gratitude': { imdb: 'tt12371340' },
  'Something’s Got to Give': { imdb: 'tt12371868' },
  'Sure Shot': { imdb: 'tt5043978' },
  'Hey Ladies': { imdb: 'tt12371006' },
  'Looking Down the Barrel of a Gun': { imdb: 'tt12371012' },
  'Body Movin’': { imdb: 'tt9870952' },
  'So What’Cha Want': { imdb: 'tt7594614' },
  'Sabotage': { douban: '1297765', imdb: 'tt0167030' },
  'Shadrach': { tmdb: 1739513, imdb: 'tt2020091' },
  'Three MCs and One DJ': { imdb: 'tt9870982' },
  'Pass the Mic': { imdb: 'tt12371170' },
  'Root Down': { imdb: 'tt6810450' },
  'Netty’s Girl': { imdb: 'tt12371140' },
  'Alive': { imdb: 'tt12371360' },
}
