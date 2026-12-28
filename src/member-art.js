// Supplements to the catalogue snapshot, keyed by work, not box position.
// These identifiers are for artwork only. They never change diary/player IDs.
const editions = {
  // Criterion films 33630–33634: the five individual Small Axe covers.
  tt10551100: "2e84b05612f5f4c1dd2943052756dba7/dWykm0Oamr3jBE8ZKYtImHGl8dIvUJ",
  tt10551102: "0251471208639b082cbbef0b727a6cfe/E2opjw9SiaISDQ01aFtSiYhyITNFtD",
  tt10551108: "4809f7f384c2976a478b8b38aeaf4384/09TMh9Nm9XH3zXwLVTjY45lNuoMXaT",
  tt10551104: "3cdc16e57fec4db8da9b5607a6554339/ABa1qfdVHGJQy5BWx3zxlZAExgLGsp",
  tt10551106: "4182adf4d5b52077983d684372cc6326/fRYOAsri3mpLyoBQ49EmoE6f4C68rY",
};

// World Cinema Project discs with two titles on one sleeve. Use the single
// film poster matched to BOTH IDs in the TMDB snapshot instead. #685 and #689
// already have individual Criterion covers.
const pairedDiscs = {
  tt0028165: "/8eFVC382rOiJ8C4Tv8myGwAnESx.jpg", // #686 Redes
  tt0070809: "/hB7DdigTp94RBYjJOLC244lRoc9.jpg", // #687 A River Called Titas
  tt0062322: "/uUuxr9C5TAQTfladuNR6F6soACf.jpg", // #688 Dry Summer
  tt0150980: "/xQUKUufYdLjPqTnWRHuUTHsN5On.jpg", // #690 The Housemaid
  tt0077740: "/7wJGOAQGleC7mWJRRN1aCym0oM8.jpg", // #874 Insiang
  tt0269587: "/tRaTxXUkHRqo4HOmzaCuvxXnH3E.jpg", // #875 Mysterious Object at Noon
  tt0102497: "/s2XRw1tMIzxLfFQxXPCbNPdx5Pq.jpg", // #876 Revenge
  tt0022080: "/niPtTQV4zuzWZl4xvKNGJYpHLDu.jpg", // #877 Limite
  tt0261739: "/bGpWiiHLH1ji1lRWC4kIXAZ2b3O.jpg", // #878 Law of the Border
  tt0089866: "/4PwUsMHGFuuqUhLQT9cq3ot1CB.jpg", // #879 Taipei Story
  tt0064609: "/mFceUpxhRuMgnveNkPuV9IOrtOX.jpg", // #1045 Lucía
  tt0045997: "/cD7NFpL6cN0wLCMAySlK7fWm1zO.jpg", // #1046 After the Curfew
  tt0082912: "/zaBtclnYKv2JkgRDQ7OiFtWHm4e.jpg", // #1047 Pixote
  tt0025062: "/mv1gSN5Bz3Btoacx7T5flr9PWcg.jpg", // #1048 Dos monjes
  tt0062285: "/ffvsrK5iYCAqgcA3X9OzspduR13.jpg", // #1049 Soleil Ô
  tt0067649: "/oHMNptbC6LMLCIqpra45FvvAYSq.jpg", // #1050 Downpour
  tt0069214: "/isnDnTWjOE9EJqsKXvCwZQrIkeE.jpg", // #1143 Sambizanga
  tt0176049: "/xv4sRxjfsVsXTMWsyXBVCmhX68U.jpg", // #1144 Prisioneros de la tierra
  tt0318069: "/c91Dtd2bIaKRSvw2xl0TWG4WTNj.jpg", // #1145 Chess of the Wind
  tt0073417: "/egyj3TB1aDEZtVlm5HWOTKKf6TG.jpg", // #1146 Muna moto
  tt0031544: "/2sQ1MnT7sXYTUaC4jWu7eiOUxls.jpg", // #1147 Two Girls on the Street
  tt0311384: "/AugXe0eZOnmJf2LMFT3WdkFao7g.jpg", // #1148 Kalpana
};

export function singleDiscPoster(id, large) {
  if (pairedDiscs[id]) return tmdbPoster(pairedDiscs[id], large);
}

// Matched against the film's TMDB page and IMDb link, outside the CSV snapshot.
const posters = {
  tt2187045: "/glj5l0NA3ikeppSRotytmOEtlmB.jpg",
  tt0130854: "/3pt5w0oXsOJCTXOIgGCY1W8Ekbd.jpg",
  tt0131042: "/fzokn2o5r6b2GQW2FgSILmPxLws.jpg",
  tt0130537: "/rcfFfyIRnK0uIjJ011ym621UqcF.jpg",
  tt0130585: "/cfxL61IWFGIcn2723btrNU6JYi2.jpg",
  tt2187107: "/ofhZillP3PWscG00L4MDra04MOm.jpg",
  tt2186827: "/g3PGSfIpk6pHIyhBH0o1QRgUa0H.jpg",
  tt2187201: "/hh9RslDpNs8Weka1cnOTb6YuKLl.jpg",
  tt2186791: "/wIWcAxtzoAMHqpEy0LSOS08F9C6.jpg",
  // The complete two-part film (TMDB collection 901276), not movie 677 or 685.
  "work:1938:Olympia — Part One: Festival of the Nations / Part Two: Festival of Beauty":
    "/sb3DQiotahTldp2PKfB0buzpSIE.jpg",
};

// Single-work IMDb primary images. Never load an audio/video embed.
const videos = {
  tt6810564: "MV5BNjJiZGI0MzctNTkyYi00NDc2LTlmNWUtM2RiMmFlNmE3ODc5XkEyXkFqcGc@",
  tt12371030:
    "MV5BMjc3MDBjOGYtYTJhMC00NzA5LTk3MGItYWRjNmE0ZmQwY2U2XkEyXkFqcGc@",
  tt12371340:
    "MV5BYzY1YzAwY2MtZjQ3OC00MjIxLWJiMjgtNzU1MmY1NDFhMDU0XkEyXkFqcGc@",
  tt5043978: "MV5BNWViYTczY2UtZmUyNy00MzYxLWIyY2MtMmUwMDBmN2U1NmM5XkEyXkFqcGc@",
  tt12371006:
    "MV5BNzA2NWE4Y2ItYzg2Yi00YTFlLWI4ZTktYWYxNGQzZTA3MDEwXkEyXkFqcGc@",
  tt12371012:
    "MV5BZTgzMmQwZmQtMjgxYS00Y2Y4LTk0YTEtNTdkMTg5Yjc1ZjMxXkEyXkFqcGc@",
  tt9870952: "MV5BMWZiNWUzNWMtZjNjNi00OGFjLWEwZjEtMjMwYjkzNjZiNzVlXkEyXkFqcGc@",
  tt7594614: "MV5BNTM4YjYyODItZjA5Yy00OWFlLTlhNjYtMWYzODhjMjJlZDA5XkEyXkFqcGc@",
  tt0167030: "MV5BMTI4NTYyMDEyOF5BMl5BanBnXkFtZTcwOTc1MzYyMQ@@",
  tt2020091: "MV5BNTRkZWM2NzAtZjA4NC00N2JmLTg1MDUtOGQwNWMwNjcwNDVhXkEyXkFqcGc@",
  tt9870982: "MV5BNmY1ZWNlYWMtYTdkMC00YjY0LWExNDYtMDMwZDM3YTc3N2ZkXkEyXkFqcGc@",
  "work:1994:Ricky’s Theme":
    "MV5BOTMxYTg2ZmEtNmYxZS00MGUyLTk3MGUtYTkwMDY3NjQ0YjZkXkEyXkFqcGc@",
  tt12371170:
    "MV5BY2E1MWY3OTctYzkwOC00YTc2LThmYzYtZmI3YmY3MTczMjFhXkEyXkFqcGc@",
  "work:1981:Holy Snappers":
    "MV5BMDJiODM0MDMtMDBmZC00OWE0LTljYWItN2M4NWY1ZDk1NjY3XkEyXkFqcGc@",
  tt6810450: "MV5BOGI3MjNjZDctODU1My00ZWMxLThkMzQtMzE1MTI5Y2Y0ZDc3XkEyXkFqcGc@",
  tt12371140:
    "MV5BNWI0ZjllNjYtODIxZS00MDVlLWFkMWEtZDkyMDk0MTYxOGVhXkEyXkFqcGc@",
  tt12371360:
    "MV5BNDM4MWMwYmQtMmU0Zi00MjQ5LThkNmMtODAyM2YzNGU2YTdhXkEyXkFqcGc@",
};

export function memberArt(film, poster, large) {
  const id = film.imdb ?? film.memberKey;
  if (editions[id])
    return {
      cover:
        "https://images.criterion.com/films/" + editions[id] + "_large.jpg",
    };
  if (id === "tt2186935")
    return {
      cover:
        "https://a.ltrbxd.com/resized/film-poster/1/2/3/2/5/2/123252-magellan-at-the-gates-of-death-part-i-the-red-gate-i-0-0-600-0-900-crop.jpg?v=e22c28458f",
      kind: "电影海报",
    };
  if (id === "tt12371868")
    return {
      cover: "https://i.ytimg.com/vi/teQqelBTw7g/maxresdefault.jpg",
      kind: "影片静帧",
    };
  if (videos[id])
    return {
      cover:
        "https://m.media-amazon.com/images/M/" +
        videos[id] +
        "._V1_" +
        (large ? "" : "UX500_") +
        ".jpg",
      kind: ["tt9870952", "tt0167030"].includes(id) ? "电影海报" : "影片静帧",
    };
  const path = poster ?? posters[id];
  if (!path) return { cover: undefined };
  return tmdbPoster(path, large);
}

function tmdbPoster(path, large) {
  return {
    cover: "https://image.tmdb.org/t/p/" + (large ? "w500" : "w342") + path,
    kind: "电影海报",
  };
}
