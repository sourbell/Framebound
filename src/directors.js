import { filmKey, indexCatalog, normalize } from "./collection.js";
import { pollIndex, polls } from "./polls.js";

// These credits either have no bilingual film in common, or appear as part of
// a joint credit (the ordering of the names varies between sources).
const aliases = [
  ["让·谷克多", "让·科克托"],
  ["安杰依·瓦伊达", "安杰伊·瓦伊达"],
  ["彭尼贝克", "D. A. 彭尼贝克"],
  ["大卫·利恩", "大卫·里恩"],
  ["诺埃尔·科沃德", "诺埃尔·考沃德"],
  ["李欧·麦卡瑞", "莱奥·麦卡雷"],
  ["艾腾·伊格言", "阿托姆·伊戈扬"],
  ["格斯·范桑特", "格斯·范·桑特"],
  ["诺亚·鲍姆巴赫", "诺亚·波拜克", "Noah Baumbach"],
  ["迈克·利", "迈克·李"],
  ["大卫·芬奇", "David Fincher"],
  ["成濑己喜男", "Mikio Naruse"],
  ["弗朗西斯·福特·科波拉", "Francis Ford Coppola"],
  ["索菲亚·科波拉", "Sofia Coppola"],
  ["乔纳森·格雷泽", "Jonathan Glazer"],
  ["阿彼察邦·韦拉斯哈古", "Apichatpong Weerasethakul"],
  ["麦可·曼恩", "Michael Mann", "迈克尔·曼"],
  ["麦可·寇蒂斯", "Michael Curtiz", "迈克尔·柯蒂兹"],
  ["肯·罗素", "Ken Russell"],
  ["拉乌尔·沃尔什", "Raoul Walsh"],
  ["雅克·奥迪亚尔", "Jacques Audiard"],
  ["罗伯特·泽米吉斯", "Robert Zemeckis"],
  ["威廉·惠勒", "William Wyler"],
  ["乔治·史蒂文斯", "George Stevens"],
  ["詹姆斯·惠尔", "James Whale"],
  ["威廉·弗莱德金", "William Friedkin"],
  ["凯莉·雷查德", "Kelly Reichardt"],
  ["艾米·海克林", "Amy Heckerling"],
  ["巴里·杰金斯", "Barry Jenkins"],
  ["唐·西格尔", "Don Siegel"],
  ["蒂姆·伯顿", "Tim Burton"],
  ["亚历山大·佩恩", "Alexander Payne"],
  ["肯尼思·洛纳根", "Kenneth Lonergan"],
  ["卡洛斯·雷加达斯", "Carlos Reygadas"],
  ["鲁斯·梅耶", "Russ Meyer"],
  ["罗利·安德森", "Roy Andersson"],
  ["杰西·史考利莫斯基", "Jerzy Skolimowski"],
  ["卡雷·瑞兹", "Karel Reisz"],
  ["威廉·迪亚特尔", "William Dieterle"],
  ["克劳德·夏布洛", "Claude Chabrol"],
  ["亚瑟·佩恩", "Arthur Penn"],
  ["衣笠贞之助", "Teinosuke Kinugasa"],
  ["埃托尔·斯科拉", "Ettore Scola"],
  ["法兰·波西治", "Frank Borzage"],
  ["弗雷德·金尼曼", "Fred Zinnemann"],
  ["斯坦利·多南", "Stanley Donen"],
  ["艾默利·普莱斯柏格", "Emeric Pressburger"],
  ["唐纳·卡莫", "Donald Cammell"],
  ["贝拉·塔尔", "Béla Tarr"],
  ["乔尔·科恩", "Joel Coen"],
  ["伊森·柯恩", "Ethan Coen", "伊桑·科恩"],
  ["爱德华·塞奇威克", "Edward Sedgwick"],
  ["让-皮埃尔·达内", "Jean-Pierre Dardenne"],
  ["吕克·达内", "Luc Dardenne"],
  ["阿尔伯特·梅索斯", "Albert Maysles"],
  ["大卫·梅索斯", "David Maysles"],
  ["夏洛特·泽韦林", "Charlotte Zwerin"],
  ["让·鲁什", "Jean Rouch"],
  ["埃德加·莫兰", "Edgar Morin"],
  ["罗伯特·西奥德梅克", "Robert Siodmak"],
  ["蒂姆·蕙兰", "Tim Whelan"],
  ["拉娜·沃卓斯基", "Lana Wachowski"],
  ["莉莉·沃卓斯基", "Lilly Wachowski"],
  ["罗伯特·克劳斯", "Robert Clouse"],
  ["刘伟强", "Andrew Lau"],
  ["麦兆辉", "Alan Mak"],
  ["贾法尔·帕纳希", "Jafar Panahi"],
  ["张艺谋", "Zhang Yimou"],
  ["贾樟柯", "Jia Zhangke"],
  ["蔡明亮", "Tsai Ming-liang"],
  ["宫崎骏", "Hayao Miyazaki"],
  ["北野武", "Takeshi Kitano"],
  ["朴赞郁", "Park Chan-wook"],
  ["克里斯托弗·诺兰", "Christopher Nolan"],
  ["史蒂文·斯皮尔伯格", "Steven Spielberg"],
  ["伍迪·艾伦", "Woody Allen"],
  ["昆汀·塔伦蒂诺", "Quentin Tarantino"],
  ["詹姆斯·卡梅隆", "James Cameron"],
  ["巴斯特·基顿", "Buster Keaton"],
  ["查理·卓别林", "Charles Chaplin", "Charlie Chaplin"],
  ["卡尔·西奥多·德莱叶", "Carl Th. Dreyer"],
  ["斯坦·布拉哈格", "Stan Brakhage"],
  ["霍利斯·弗兰普顿", "Hollis Frampton"],
  ["让·潘勒维", "Jean Painlevé"],
  ["罗伯特·德鲁", "Robert Drew"],
  ["曼·雷", "Man Ray"],
  ["弗里德里希·威廉·茂瑙", "F.W. Murnau"],
  ["约翰·卡朋特", "John Carpenter"],
  ["赛尔乔·莱昂内", "Sergio Leone"],
  ["大卫·格里菲斯", "D.W. Griffith"],
  ["金·维多", "King Vidor"],
  ["文森特·明奈利", "Vincente Minnelli"],
  ["凯瑟琳·毕格罗", "Kathryn Bigelow"],
  ["乔治·卢卡斯", "George Lucas"],
  ["彼得·杰克逊", "Peter Jackson"],
  ["克林特·伊斯特伍德", "Clint Eastwood"],
  ["王兵", "Wang Bing"],
  ["费穆", "Fei Mu"],
  ["高畑勋", "Isao Takahata"],
  ["大友克洋", "Katsuhiro Otomo"],
  ["杜琪峰", "Johnnie To"],
  ["徐克", "Tsui Hark"],
  ["许鞍华", "Ann Hui"],
  ["李沧东", "Lee Chang-dong"],
  ["滨口龙介", "Ryusuke Hamaguchi"],
  ["陈凯歌", "Chen Kaige"],
  ["今村昌平", "Shohei Imamura"],
  ["Alexander Hammid", "Alexander Hackenschmied"],
  ["Fernando E. Solanas", "Fernando Solanas"],
];

// Jointly directed works need a work-level credit. Never split a box's
// director list between its films by position (e.g. the two Lower Depths).
const memberCredits = {
  tt0050330: "黑泽明",
  tt0027336: "让·雷诺阿",
  tt0038669: "罗伯特·西奥德梅克",
  tt0058262: "唐·西格尔",
  tt0338564: "刘伟强 / 麦兆辉",
  tt0369060: "刘伟强 / 麦兆辉",
  tt0374339: "刘伟强 / 麦兆辉",
};

function credits(credit) {
  if (!credit || /多位导演|未知|^various\b/i.test(credit)) return [];
  if (credit === "The Wachowskis") return ["Lana Wachowski", "Lilly Wachowski"];
  return credit
    .split(/[/、,，&;；]|\band\b/i)
    .map((v) => v.trim())
    .filter(Boolean);
}

export function directorIndex(ccIndex) {
  const editions = [...ccIndex.byNumber.values()];
  const external = new Map();
  const byWork = new Map();
  const names = new Map();

  // Build equivalence classes only from exact work matches with a single
  // credit on both sides. A joint credit must never merge two people.
  function link(values) {
    const shared = new Set(values);
    for (const name of values)
      for (const known of names.get(normalize(name)) ?? []) shared.add(known);
    for (const name of shared) names.set(normalize(name), shared);
  }
  aliases.forEach(link);
  function add(film, credit) {
    const key = filmKey(film);
    const list = credits(credit);
    if (!list.length) return;
    const item = byWork.get(key) ?? { film, names: new Set(), single: null };
    if (list.length === 1) {
      link(item.single ? [item.single, ...list] : list);
      item.single = list[0];
    } else {
      for (const name of list) link([name]);
    }
    for (const name of list) item.names.add(name);
    byWork.set(key, item);
  }
  for (const film of editions)
    if (!film.program && film.kind !== "set") add(film, film.director);
  for (const film of ccIndex.members.values()) {
    const parent = credits(ccIndex.byNumber.get(film.parentSpine)?.director);
    add(
      film,
      film.director ??
        memberCredits[film.imdb] ??
        (parent.length === 1 ? parent[0] : null),
    );
  }
  for (const poll of Object.values(polls)) {
    for (const film of pollIndex(poll, ccIndex).films) {
      const key = filmKey(film);
      const cc = ccIndex.byNumber.get(key) ?? ccIndex.members.get(key);
      if (!cc && !external.has(key)) external.set(key, film);
      // Confirmed alternate spellings are search terms for a single
      // director, not additional co-directors or aliases of the film.
      if (film.poll.directorAliases && credits(film.poll.director).length === 1)
        link([film.poll.director, ...film.poll.directorAliases]);
      add(cc ?? external.get(key), film.poll.director);
    }
  }
  const byFilm = new Map();
  const groups = new Map();
  for (const [key, item] of byWork) {
    const links = new Set(
      [...item.names].map((name) => names.get(normalize(name))),
    );
    const people = [];
    for (const link of links) {
      if (!groups.has(link)) {
        const aliases = [...link];
        const name =
          aliases.find((n) => /\p{Script=Han}/u.test(n)) ?? aliases[0];
        groups.set(link, { id: normalize(name), name, aliases, films: [] });
      }
      const group = groups.get(link);
      group.films.push(item.film);
      people.push(group);
    }
    byFilm.set(key, people);
  }
  for (const group of groups.values())
    group.films.sort((a, b) => a.year - b.year);
  for (const box of editions) {
    if (!box.program?.length) continue;
    const shared = byFilm.get(filmKey(box.program[0]));
    if (
      shared &&
      box.program.every((film) => {
        const people = byFilm.get(filmKey(film));
        return (
          people?.length === shared.length &&
          people.every((g) => shared.includes(g))
        );
      })
    )
      byFilm.set(filmKey(box), shared);
  }
  return {
    groups: [...groups.values()],
    byFilm,
    index: indexCatalog(editions, [...external.values()]),
  };
}
