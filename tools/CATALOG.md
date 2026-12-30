# Spine 离线索引

公开仓库仅包含目录及图片引用。下文评分覆盖和离线缩略图数量为个人版维护记录，所有评分快照和缩略图缓存均未提交。直接运行维护脚本之前，请先运行 `node tools/prepare-local.mjs` 补齐空索引；日常构建和测试已自动执行，不需要下载评分或图片。

## SERIES 剧集书架

`src/tv-catalog.json` 是 2026 年 12 月整理的独立快照。七个来源去重后 890 部：英剧 119、美剧 442、日剧 154、韩剧 113，另有 62 部其他地区作品。地区以主制片地区为准，含动画、纪录片等。书架首次打开 BBC Culture 的百佳剧集；各榜独立保留原名次、并列、重复入选与季别。未入榜的个人条目请从「我的收藏」查看。

「全部收录」只是七个来源的并集，不是第八个榜单。每轮按标签顺序从各来源取下一部未展示的剧，以剧集 ID 去重。「多榜优先」只比较不同来源数，同数沿用混合顺序。看过任一季或整剧就计入该剧一次，筛选不改变总覆盖率。单榜发起的临时跨榜搜索仍默认按首播年倒序，不产生综合名次。

- 专业榜单：[BBC Culture 2021 百佳](https://www.bbc.com/culture/article/20211015-the-100-greatest-tv-series-of-the-21st-century)、[WGA 101](https://www.wga.org/writers-room/101-best-lists/101-best-written-tv-series/list)。并列保留相同的 `#` 名次，浏览序号不等于名次。
- 观众榜与独立榜：[IMDb TV Top 250](https://www.imdb.com/chart/toptv/)（用[第三方留存顺序](https://github.com/mmdju/imdb-top250-api/blob/main/src/fallback-tv.json)，不是实时排名，不含评分）、[Damn Fine TV 500](https://www.damnfinetv.org/top-500)。
- 奖项：[日剧学院赏最佳作品](https://thetv.jp/feature/drama-academy/archives/department/best-drama/)第 1–129 届；[百想艺术大赏](https://www.baeksangawards.co.kr/en/awards/)最佳电视剧 2005–2026，[历年获奖及提名](https://en.wikipedia.org/wiki/Baeksang_Arts_Award_for_Best_Drama)合计 111 项。年份是颁奖年，届次不是名次。
- [Rolling Stone 2024 百佳单集](https://au.rollingstone.com/tv/tv-lists/100-best-tv-episodes-of-all-time-list-66326/)，[季集号对照](https://exame.com/pop/os-100-melhores-episodios-de-series-ja-feitos-segundo-a-rolling-stone/)。只取剧集、名次和季集号，不含影评或剧透。只有整剧条目时不推断分季观看。
- 分季封面备用索引 `src/tv-season-art.json` 单独依据 [TVmaze API](https://www.tvmaze.com/api) 制作，按 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) 再分发。以 IMDb 编号确认剧目，再对照首播年、季号和当季年份筛选，排除合并篇章、跨版本重编号和重复图片；仅保留当前书架适用的图片路径，不附图片文件。图片权利属于各自权利人。
- 片目与图片引用参考 [PtGen](https://github.com/ourbits/PtGen/tree/97ccfeda3a885d69baa59dde7a8af5e85ad483e0/internal_map)、[TMDB 电视快照](https://github.com/dakoop/tmdb-tv-shows)和[图片路径快照](https://www.kaggle.com/datasets/asaniczka/full-tmdb-tv-shows-dataset-2023-150k-shows)。手动对照豆瓣奖项及条目，例：[日本第 31 届](https://movie.douban.com/awards/jtvdrama/31/nominees)、[韩国第 41 届](https://movie.douban.com/awards/100sang/41/nominees)。已播信息如[《瑞克和莫蒂》第九季](https://press.wbd.com/us/ca/media-release/adult-swim-0/new-episodes-rick-and-morty-premiere-may-24-adult-swim)按发行方时间纠正。

全库 3,941 个收录位（含 58 个整剧条目），3,259 个收录位有豆瓣主编号，另有 3 个同季旧编号。880 部至少关联一项，其中 770 部的收录位均已关联；110 部只关联部分季，10 部暂缺编号。旧编号和新版同季只计一次，优先匹配「看过」。缺失用 0 占位，不凭相邻季猜测。剧名、明确季别与已知年份相符时可以列入人工核对，用户确认前不计入已看。索引并非完整播出日历，已看齐仅指当前收录范围。

早期没有分季条目、实际共用整剧条目的作品改为一个收录位，原有本机分季札记保留在追剧历程（`legacySeasons`），不作为整剧短评。参考集数 `episodes` 覆盖 3,178 季，不作为输入上限；`splitEpisodes` 标出分集数不同的版本。参考[历史条目对照](https://github.com/jlshix/movielens-douban-dataset/tree/91793d89f2d98b628cd6cbe55fcfe79bc56daf2a)、[《进击的巨人》第三季上半篇](https://shingeki.tv/news/archives/4797)、[《死神 千年血战篇》官方消息](https://bleach-anime.com/news/?id=71195)。`tmdb` 和 `editions` 只覆盖已核对的版本，不能修改个人记录的原始作品键，详见[播放器映射](PLAYER-IDS.md#series-剧集)。

单独的 `src/tv-art.json` 保存 [TMDB 图片](https://developer.themoviedb.org/docs/image-basics)路径：692 部有字标，其中 280 部为中文，另有 3,347 个分季海报引用。仅使用符合清晰度、对比度和尺寸要求的字标，缺失或加载失败时显示剧名。项目使用 TMDB 数据，未经 TMDB 认可或认证。

日剧书架的整剧图在 `src/tv-catalog.json` 的 `poster` 和 `back` 字段。按原名、年份和篇章补齐 14 张海报和 22 张横图后，154 部均有独立海报，150 部有横图；《与光同行》《恋爱故事》《危险关系》《全为了你》在没有可用横图时以本剧海报展示。豆瓣的海报地址偶尔返回横版宣传图，因此整剧优先用核对过的竖版，分季仍优先使用对应季的图片。两个豆瓣作品键分别关联[《银河的一票》](https://www.themoviedb.org/tv/314639)和[《直到T恤干透》](https://www.themoviedb.org/tv/322570)的图片；[第 129 届日剧学院赏](https://thetv.jp/feature/drama-academy/129/nominees/drama/3462/)可核对后者原名。《死神 千年血战篇》选用[2022 年篇章](https://www.themoviedb.org/tv/30984/season/2)的海报与首集横图。以上只更新图片引用，不改作品键、豆瓣编号或播放映射。

运行 `node tools/series-catalog.mjs --check` 校验目录、别名和图片；`--gaps` 列出缺少豆瓣关联的收录位。更新图片时，以实际剧集 TMDB 编号为键准备审阅过的本地 JSON，例如 `{"tv1396":{"title":"绝命毒师 (TV Series 2008)","logo":["zh","路径主干",85,"zh-CN"],"seasons":[[1,"图片主干",2008]]}}`。路径主干是去掉扩展名的字母数字串，分数使用 `tools/logo-quality.mjs` 的可读性结果，不是观众评分。先执行 `--audit 文件名` 检查新增季，再用 `--art 文件名` 从完整快照生成引用。两者均不联网，不自动追加新季或写入豆瓣编号。

维护时保持作品键 `id` 和分季位置稳定，不能用排名或年份做个人札记键。`ids` 依次为各季豆瓣编号；`whole` 代表整剧；`volumes` 按季序保存 [播出年, 豆瓣海报引用]；`eras` 用于重新编号的版本，`labels` 用于篇章。`sources` 中 `season` 和 `through` 限定入选范围，`episode` 是单集或连集标记。更新后运行 `npm test` 和 `npm run test:userscript`。不得把本机个人片库、评分快照或图片缓存写入目录。

## 今晚看什么 · 参考片长

`src/film-minutes.json` 按单片的 `filmKey` 保存正整数分钟数。先按名次和 IMDb 编号核对本目录的 TSPDT 2026 原表和应用片单，再沿用已审核的作品键与原表片长（《秘境里斯本》电影版 272 分钟，《奥林匹亚》两部合计 231 分钟）。其余 CC 单片按 IMDb 与 TMDB 电影双编号匹配[分类索引使用的 TMDB v11 快照](category-projection.mjs)。不按片名猜测、不使用整套片长，不收录未知值或 0。版本不同，实际播放时间可能有差异。

现有 2,131 部单片的参考片长，含 CC 1,622 / 1,662 部（独立编号 1,240 部，套内无编号 382 部）和 BFI 双榜、TSPDT 全部作品。更新榜单与 CC 目录后运行 `node tools/build-minutes.mjs TMDB_movie_dataset_v11.csv` 重新生成，`node tools/build-minutes.mjs --check` 可离线校验索引。

## 0.1.41 BFI 与 TSPDT 豆瓣条目核对

三榜按作品键去重后的 1,000 部里，997 部有唯一豆瓣条目。TSPDT 新增 [#771](https://movie.douban.com/subject/1304582/)、[#804](https://movie.douban.com/subject/1303378/)、[#840](https://movie.douban.com/subject/2266216/)、[#937](https://movie.douban.com/subject/30276449/) 的链接。《花》旧号 30419770 已重定向到 808 分钟合版 30276449。按 IMDb、片名、导演和版本核对，旧榜单键与评分快照不变。

- BFI 影评人榜并列 157、TSPDT 第 342 的《铁西区》共享同一档案。分部旧号 1309215、1309221、1309219 实测均显示「页面不存在」，未找到可用的全片条目，保留搜索入口。BFI 导演榜无缺号。
- TSPDT 第 968 的《被咒之爱》片长 262 分钟；[版本说明](https://www.sensesofcinema.com/2012/cteq/doomed-love/)区分了电影与六集电视版。[豆瓣 3012443](https://movie.douban.com/subject/3012443/) 为后者，使用只读的 doubanRelated，不作为同步编号。第 988 的《奥林匹亚》保留 CC 的两个分部链接。
- 链接与评分独立。更新后用 `node tools/build-tspdt-meta.mjs --check`、`node tools/build-tspdt.mjs --check`、`npm test` 核对。分部、其他版本与搜索入口不写回，已有手动绑定只在个人记录中显示。

## 0.1.40 CC 豆瓣条目核对

对原 239 个单片缺口按 IMDb ID 核对，新增 124 部独立编号及 100 部无编号的唯一条目。含重发共补 255 处引用。匹配表见 [reviewed-subjects.mjs](reviewed-subjects.mjs)，由生成脚本在合入片单后应用；对照 [PtGen](https://github.com/ourbits/PtGen/tree/97ccfeda3a885d69baa59dde7a8af5e85ad483e0/internal_map)、MovieLens-Douban 的 spider.json、豆瓣电影与 [Douban IDatabase](https://github.com/kfstorm/douban-idatabase)。原题、年份、个人记录键和既有绑定均不改。译名只增补为检索别名，公开分数是否存在不作为电影身份依据。

例外：#0940 对照 [CC](https://www.criterion.com/films/29142-the-ballad-of-gregorio-cortez)、[豆瓣](https://movie.douban.com/subject/5050536/)及 IMDb 的两个识别号，确认同一作品。#0944 以 IMDb tt0109702 核对，不使用旧的同名误配。#0900《奥林匹亚》只提供分部外链，禁止将其中一个编号归给合版。#0100 的 14 支未确认短片不填编号，不借用合辑 ID。片库更新后运行 `npm test`，检查重发作品、链接和个人手动忽略的优先级。

## 0.1.39 套内单片缩略图

按单片去重，共 150 部独立编号作品和 405 部无编号作品。独立编号优先使用自己的 Criterion 发行封面；世界电影计划前四套里只有双片封面的 22 部，按 IMDb 与 TMDB 双编号匹配单片海报。无编号作品在 371 张已有 TMDB 海报之外，补入[《小斧子》](https://www.criterion.com/boxsets/6517-small-axe)的五张单片封面、[弗兰普顿短片](https://letterboxd.com/ms2k/list/a-hollis-frampton-odyssey/)的十张海报、《奥林匹亚》上下部合版海报，以及 Beastie Boys 合辑的两张海报与十六张静帧。图像映射见 `src/member-art.js`，不用于更新播放器或观影记录标识。

仅供个人使用。更新片目后，用 Node 22 运行 `node tools/cache-member-art.mjs`。它按公开缩略图网址的摘要缓存原始响应至 `public/art/members/`，全部成功后更新 `src/member-thumbnails.json`。运行 `npm test` 检查展开后所有单片的图片、重复内容和回退逻辑，再打包。新增套装时须复核错配、共用封面与缺图。

## 0.1.37 TSPDT · 千片榜

采用 [2026 第 21 版](https://theyshootpictures.com/gf1000.htm)。[表格](https://theyshootpictures.com/gf1000_all1000films_table.php)选择 1,000 行后，按连续的 Pos 与[正序详情](https://theyshootpictures.com/gf1000_rank1-1000.htm)逐名核对。仅保留事实字段和图片引用，不打包原站影评或图片。`tspdt-2026.json` 每行依次为名次、原站 IMDb 链接编号、片名、导演、年份、首列制片国、分钟数、剧照文件名。组合制片国与类型使用 TMDB 分类快照。

按作品身份而非名次合并 467 部独立 Spine、24 部套内电影、111 部非 CC 的 BFI 电影及 398 部新作品。截至 0.1.40，993 部有豆瓣编号，998 部有海报，999 部有 IMDb 评分，974 部有豆瓣评分。#881《秘境里斯本》使用 272 分钟电影版，不绑定电视版；#988《奥林匹亚》绑定 #0900 套内完整作品，排除只指向上集的编号。没有可核对海报的两部使用本片题签。片单按快照随扩展更新，不能用名次作观影记录的键。

更新时先复核片目和版本差异，再使用 Node 22 执行 `node tools/build-tspdt-meta.mjs TMDB_movie_dataset_v11.csv douban_imdb_map.json`、`node tools/build-tspdt-ratings.mjs douban_imdb_map.json`、`node tools/build-tspdt.mjs`，最后执行 `npm test`。前者及最后一个生成脚本可传 `--check` 离线校验。若后续 CC 或 BFI 新增收录已在千片榜里的电影，需要先迁移原作品键及手动绑定。IMDb 评分仅供个人非商业使用。

## 0.1.26 BFI · 书架与目录

两榜重合项复用同一作品键。已收录的 CC 作品沿用原有资料；另外 111 部作品按 IMDb ID 合入独立快照。用 `node tools/build-bfi-categories.mjs TMDB_movie_dataset_v11.csv` 生成国家、类型及海报，`--check` 可离线检查。两部电视作品单独核对版本，电视编号不用于电影播放器。首页艺术字用 `src/bfi-title-art.json` 中按 TMDB 电影编号人工核对的 57 份图标地址，缺图回退到文本。

`node tools/build-bfi-ratings.mjs` 使用与 CC 相同的 IMDb 非商业数据集和固定版本 PtGen。更新时同步核对两份快照日期。111 部有 IMDb 评分，109 部有豆瓣评分；《波长》《铁西区》缺值，不用个人打分补齐。快照仅供个人使用，不分发。

## Criterion 目录

本地快照截至 2026-12-26。按已公布的编号统计，不是独立电影数量，也不是用户已看数据。#0001–1354 共 1,354 条，其中 95 条是套装或合辑，14 条是当日尚未发行的预告。每条有中英文标题、导演及电影年份。1,353 条有官网详情链接，1,257 部独立编号单片有唯一豆瓣条目 ID，885 条在 catalog.json 中直接保存封面候选地址。合并书脊索引后有 1,353 个独立的发行封面地址。公开版的电影图片均按需加载，链接可能失效。

- #0001–1337 以 [Leath Al Obaidi 的 Criterion Explorer](https://leathalobaidi.com/projects/criterion-closet/explorer/) 于 2026-09-12 公开的元数据为主，[数据字典](https://leathalobaidi.com/projects/criterion-closet/explorer/data/README.md)说明了各上游贡献者。重复的 #0088 上下部归为一个编号，详情链接指向上部。现行目录缺少 #0212，在 [whileseated 历史索引](https://gist.github.com/whileseated/f72cb787b81cf49b0ea99cbfc3a01064)可查，此处保留这张独立编号的纪录片附盘，年份取 [1963 年首播](https://www.imdb.com/title/tt0407888/)，不伪造详情地址。
- #1338–1354 对照 [Criterion 新发行](https://www.criterion.com/shop/collection/507-new-releases)、[#1340 官网详情](https://www.criterion.com/films/29034-the-shop-around-the-corner)和[官网预告目录](https://www.criterion.com/shop/collection/754-coming-soon/list)整理。releaseDate 只在确认了 CC 发行日的部分条目上存在，含全部未发行条目。year 表示影片年份或套装代表年份，不表示 CC 发行年。套装可包含另有独立编号的作品，不应自动把单片观看推及整套。
- 通过 [Wikidata 的 Criterion ID](https://www.wikidata.org/wiki/Property:P9584) 与 [豆瓣电影 ID](https://www.wikidata.org/wiki/Property:P4529) 关联，并取原片名、中英文标签，使用 ICU 转为简体。中文名含编辑译名及常用别名，不是豆瓣官方片名列表，译名及社区映射可能有错。冲突时不填豆瓣 ID，#0911 改用同年同片的 IMDb 标识核对，#0944 排除同名误配。无 ID 时应保留未匹配的可能。
- cover 优先取下文核实过的 Criterion 发行图，其他候选来自 [Weston Westenborg 的 Closet Picks 公开导出](https://closetpicks.westenb.org/llm-export/)，以同一官方影片 URL 和无冲突的编号关联，仅保存原地址，不包含图片文件、授权凭据、简介和影评。图像权利归各权利人所有。以上独立个人项目与 Criterion、豆瓣、TMDB 无关联或背书。

## 书脊与封面

0.1.5 另附 `src/edition-tones.json`，按 Spine 索引，只保存封面色和缺失时所需的发行图路径。颜色数据来自 [The Closet 的公开目录](https://thecriterioncloset.com/data/criterion.js) 中的 coverColor，图片路径指向 Criterion 的发行资源。编号与本地片名交叉核对，保留本地影片目录和豆瓣映射。此快照截止 #1328；共 1,325 项有主色，其余 29 项使用本地预设色。

旧版片目已更新到 #1354，但第三方封面索引没有同步更新：[近期发行](https://www.criterion.com/shop/collection/507-new-releases/list)、[#1340 单片](https://www.criterion.com/films/29034-the-shop-around-the-corner) 和[预告目录](https://www.criterion.com/shop/collection/754-coming-soon/list)已有 #1329–1354 的全部发行图。现在 [edition-covers.mjs](edition-covers.mjs) 以 Spine 和完整官方条目路径双重匹配，补入这一段的 25 个空缺、替换 #1334 的普通电影海报，并单独核对 [#0876](https://www.criterion.com/films/29208-revenge) 和 [#1159](https://www.criterion.com/boxsets/6276-the-infernal-affairs-trilogy)。这 28 个条目的大小图共 56 个链接核查时均返回 200 image/jpeg。#0212 是[伯格曼套装](https://www.criterion.com/boxsets/89-a-film-trilogy-by-ingmar-bergman)里的历史附盘，官网没有可靠的独立封面，保留题签，不拿套装图代替。

更新片目时同时更新该文件：在官方目录按编号和片名找到对应发行图，核对单片和套装的详情 URL（列表并非按编号排列），保留图片的完整路径主干，逐一验证 `_small.jpg` 与 `_large.jpg`。随后运行生成器和目录测试。只有实际图像 URL 存入扩展，不会在浏览时抓取官网 HTML。

书脊为本地矢量排版，并非碟盒扫描图；不会为整排书脊请求图片。0.1.6 起，视口附近的片目优先加载同版小封面，失败时只重试同版原图。抽取单片或展开封面时显示对应原图；缺图或网络错误保留本地题签。

## 0.1.6 首页背景

`src/backdrop-ids.json` 按 Criterion 电影详情的数字 ID 索引（无官网地址的 #0212 使用 spine212）。值为 [IMDb ID, 可选的 TMDB 横图文件名主干]。不把 boxsets 的数字 ID 与 films 混用。1,258 个条目有各自的图片地址；95 个套装和缺乏明确单片映射的 #0496 不使用横图。

- 将上文 The Closet、Criterion Explorer 和 Closet Picks 的编号、影片 URL、IMDb ID 与片名和年份交叉核对。注意 #0229、#0262 和 #0263 的版本，#0911、#0944、#1114 的同名片。新增编号用 IMDb 片名和年份核对。
- 1,223 条按 IMDb ID 关联 [TMDB 公开元数据快照](https://huggingface.co/datasets/ada-datadruids/full_tmdb_movies_dataset) 的 backdrop_path，#0008、#0009 和 #0147 从同片的 TMDB 剧照页另选画面。优先请求 w1280，失败时只重试同一路径的另一 TMDB 图片域名。余下 35 条使用 MetaHub 按 IMDb ID 提供的横图。背景资源可能是剧照或宣传图，未逐张人工审核；远端可用性和内容可能变化，缺图不借用其他电影。此产品使用 TMDB 数据，未经 TMDB 认可或认证。
- 图片按需加载，使用浏览器 HTTP 缓存。发行封面、背景图和本地观影记录独立，未在扩展内存储 API 密钥。更新主目录时须同步检查两个图片索引，目录生成器不会自动改动它们。

## 0.1.19 套装收录片目

95 个套装、选集和两张分部作品（#0480、#0496）共 97 份片单，615 条收录关系，含短片及音乐录像。这是每套内的条目数之和，不是去重后的独立电影数。每张套装的 `url` 即其官方核对页，例如 [#0856](https://www.criterion.com/boxsets/1237-the-before-trilogy)、[#1159](https://www.criterion.com/boxsets/6276-the-infernal-affairs-trilogy)。顺序按发行片单，数字是 Criterion 影片页 ID，不由相邻 Spine 推断。部分片名为编辑译名；未确定译名时保留原题。

- [box-programs.mjs](box-programs.mjs) 结合官网 Films In This Set、套装简介、Criterion Explorer 的影片元数据和 Wikidata。补录官网未单列的正片，如 [#0185 的《安托万与柯莱特》](https://www.criterion.com/boxsets/346-the-adventures-of-antoine-doinel) 和 [#0578 的《塔里斯》](https://www.criterion.com/boxsets/819-the-complete-jean-vigo)。不将访谈、预告、花絮等算作正片。
- [短片](short-programs.mjs)、[纪录片](documentary-programs.mjs)、[分部及新发行](edition-programs.mjs)的片单按组附来源。#0518 合并两卷；#0900 按官方总数把《奥林匹亚》上下部列为一项。不要按同名去重。
- 150 条指向单独的 Spine，176 条有外部单片页。无独立 Spine 的 465 次收录去重为 405 部作品，390 部有独立豆瓣 ID。#0480 原豆瓣号 1298561 只对应第一部。按 ID 优先，其次唯一同名同年且无冲突，人工指定与取消匹配优先。单片身份使用片单原题和年份，不依赖顺序、翻译或 URL；更改原题和年份时需迁移本地键。整套及单片各自计次，跨套重复作品共用记录。新增套装须同时补全片单再生成目录。

## 0.1.20 筛选与评分（仅本机个人使用）

- 上映年代按作品年份，观看月份按个人初看或重看日期，观看日期排序使用符合条件的最近一次。合拍国可分别筛选，套装按至少一部影片同时符合所选条件判断。整套不计算评分。展开套装时只显示单片，独立 Spine 与跨套重复收录仅出现一次。
- [IMDb 官方文件](https://data.imdb.com/non-commercial-datasets/)为 2026-12-26 快照：按 IMDb ID 复核 1,643 部，含 1,257 个独立 Spine。刷新见 [build-imdb-ratings.mjs](build-imdb-ratings.mjs)。Information courtesy of IMDb (https://www.imdb.com). Used with permission. [非商业用途说明](https://help.imdb.com/article/imdb/general-information/can-i-use-imdb-data-in-my-software/G5JTRESSHJBBHTGX)：个人使用，不分发含此数据的构建。
- [PtGen 公开存档](https://github.com/ourbits/PtGen/tree/97ccfeda3a885d69baa59dde7a8af5e85ad483e0)收录于 2026-12-27，豆瓣公众评分 1,393 部，含 1,194 个独立 Spine。单片实际更新时间 2024-08-29 至 2026-12-26，不等于目录归档日期。更新脚本 [build-douban-ratings.mjs](build-douban-ratings.mjs) 按豆瓣编号核对，缺编号时允许唯一且年份一致的 IMDb 对应，不读取用户账号、评分或观影记录。
- [分类构建脚本](build-categories.mjs)使用 TMDB v11 和 Criterion 资料核对。19 种类型、76 个制片国家或地区；仅对 TMDB 电影编号、IMDb 双重校验的无编号单片保留 371 张海报路径。更新后运行 `node tools/build-categories.mjs --check` 和 `npm test`，复核样本及覆盖后再更新测试基线。

## 0.1.24 BFI · Sight and Sound 2022

保存 [影评人榜](https://www.bfi.org.uk/sight-and-sound/greatest-films-all-time) 原始 HTML 后运行 `node tools/build-bfi.mjs /path/to/bfi.html`。只取名次、片名、年份、导演、作品链接和剧照路径，按原榜保留并列。共 264 部（末位 22 部并列 243），其中 150 个独立 Spine、7 部套内单片、107 部非本地 CC 目录作品。电影以 CC 既有键或 BFI 作品 UUID 关联，不按排名存储。「双峰：回归」没有原榜单片链接，回到原榜。

`bfi-identities.json` 按 BFI UUID 保存人工核对的补充标识，豆瓣 / IMDb 对照参考 [PtGen](https://github.com/ourbits/PtGen/tree/97ccfeda3a885d69baa59dde7a8af5e85ad483e0) 和 [Movielens Douban](https://github.com/jlshix/movielens-douban-dataset/tree/91793d89f2d98b628cd6cbe55fcfe79bc56daf2a)，单片海报来自 TMDB。发行年份与 BFI 不一致时榜单显示原榜年份。铁西区单集不自动匹配全片。更新 CC 目录时复查新重合项，若某部 BFI 独有电影新增 CC 发行，先迁移既有作品键和手动绑定，再发布。

## 0.1.25 BFI · 导演榜

同时保存影评人榜和[导演榜](https://www.bfi.org.uk/sight-and-sound/directors-100-greatest-films-all-time)原始 HTML，执行 `node tools/build-bfi.mjs critics.html directors.html`。导演榜共 104 部（12 部并列第 93），其中 72 部独立 Spine、4 部套内单片。两榜共 93 部重合，复用作品 UUID 和原始资料，只分别保存名次和并列标记。其余 11 部的资料随导演榜保存。核对豆瓣条目和版本后再更新，特别注意《隐藏摄像机》的 BFI 年份与上映年份不同。

## 重新生成

在扩展目录运行 `node --test tools/catalog.test.mjs` 离线检查索引。生成器另需 Node 22+、curl 和 ICU 的 uconv，运行 `node tools/build-catalog.mjs` 获取公开来源并生成 public/catalog.json。Homebrew 的 uconv 若不在 PATH 中，可在命令前设置 `UCONV=/opt/homebrew/opt/icu4c/bin/uconv`。不访问个人豆瓣页面、不需要密钥。上游更新时须先核对版本、补充发行条目和人工校正，再更新断言并重新构建扩展。

若使用本地来源快照，传入目录作为脚本第一个参数，其中分别存放以 fullinfo、gist、wd4、westen 命名的四个原始响应（对应生成脚本中的 sources）。快照文件不必随扩展发放。
