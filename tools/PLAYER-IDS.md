# 播放器电影编号

2026-12-26 的 [电影索引](../src/tmdb-ids.json) 仅保存 IMDb 标识符 → TMDB **电影**编号。1,354 个 Spine 中，[背景映射](../src/backdrop-ids.json) 提供 1,258 个 IMDb 标识符；本表取其中 1,248 个，目标编号均为互异正整数。这不表示播放器里有 1,248 部可播影片。点击时不需要访问 TMDB，不向外部服务发送用户的观影记录。

## SERIES 剧集

剧集走独立的 `type=tv`，不查电影表。目录的 `tv数字` 是默认剧集编号；手工核实的 `tmdb` 优先，显式 `null` 表示不可用。例如[《极道鲜师》真人剧](https://www.themoviedb.org/tv/63409)用 63409，不能沿用动画编号。以新节目重启的剧用 `editions` 保存起始位置至下一版本之间的 [剧集编号、原名、海报、背景]，例如[《是，首相》](https://www.wikidata.org/wiki/Q3572208)和新版《神秘博士》。切换版本时重新计算对应的季号，个人札记键不动。

EplayerX 根据[季集定位链接](https://eplayerx.com/tmdb-info/detail?id=299167&type=tv&traktSeason=1&traktEpisode=2)传入 `traktSeason` 和 `traktEpisode`，用于明确的单集和续看下一集。整剧条目、分集不一致、篇章合并、连集或无法确定集号时只打开剧集。Rex 使用剧集编号；CapyPlayer 只在点击后复制编号并打开。无可信编号时使用可用的 IMDb 或片名搜索，不构造假的数字链接。播放器能否播放取决于客户端和用户的媒体库。

## 来源与取舍

- 1,222 个来自与[背景图索引](CATALOG.md)相同的 [TMDB 电影快照 v11](https://huggingface.co/datasets/ada-datadruids/full_tmdb_movies_dataset/tree/13ba9f3a87c60eaa07b235e1cfd2e16cc1c9105c)。除使用其他剧照的 #0008、#0009、#0147 已独立指定编号外，同时要求 IMDb ID 和电影背景文件名匹配。TMDB 数字来自 `id`，不能从图片路径、豆瓣或书脊编号推断。
- 25 个为快照未覆盖的影片，按 Wikidata [IMDb ID / P345](https://www.wikidata.org/wiki/Property:P345) 对应 [TMDB 电影 ID / P4947](https://www.wikidata.org/wiki/Property:P4947)，对照片名及年份核查；单独区分 [剧集 ID / P4983](https://www.wikidata.org/wiki/Property:P4983)。[生成器](build-player-ids.mjs)中 `reviewed` 保留了这批映射及片名。#0477 指 Marie Nyreröd 的 [2006 年纪录片](https://cinegraph.org/movies/bergman-island-2006)，不是同名剧情片；#0876 指 [Shinarbaev 作品](https://centremovie.com/movie/revenge-1990-2/)。
- 另加 #0940 [The Ballad of Gregorio Cortez](https://cinegraph.org/movies/the-ballad-of-gregorio-cortez-1983)：IMDb 以电视节目单集收录，TMDB 有单独电影条目 218500。
- 不用电视剧编号套入电影链接：#0042、#0229、#0258、#0262、#0411、#0598、#0837、#0946、#1223 不在表中。#0480 [人间之条件](https://www.criterion.com/films/2106-the-human-condition) 原 IMDb 只代表第一部，不替整套生成单片链接。也不匹配缺乏可靠 IMDb ID 的 #0496 和 95 个套装。

## 0.1.19 套内单片

主索引的 1,248 部之外，405 部无独立 Spine 的作品中，387 部有 TMDB 电影号，另有 15 部只有 IMDb 号可供 Rex 定位。#0100 的部分音乐录像无独立 TMDB 电影号，#0900《奥林匹亚》上下部合列一项，不取其中一部代替合集。未核实的电影号不生成链接。

- [Criterion ID 对照](criterion-member-ids.mjs)按 Wikidata P9584、P345、P4947 联查；目录构建重新核对 IMDb。[补编](extra-member-ids.mjs)、[短片与音乐录像](short-member-ids.mjs)、[实验电影](art-member-ids.mjs)、[奥运电影](olympic-member-ids.mjs)按片名及必要的年份核对，来源随表记录。主表与套内表的编号不能重复。
- [豆瓣补充编号](subject-member-ids.mjs)结合 [PtGen 静态对照表](https://github.com/ourbits/PtGen/blob/main/internal_map/douban_imdb_map.json)与 IMDb、年份及名称核对；构建时仅附电影编号，不传输任何用户资料。例：[《无间道》三部曲](https://www.criterion.com/boxsets/6276-the-infernal-affairs-trilogy)的三部电影分别对应 TMDB 10775、11647、14310。套装本身没有共用的 TMDB 电影编号。

## 检查与刷新

使用 Node 22+，在扩展目录运行 `node tools/build-player-ids.mjs --check` 离线验证条目标识、覆盖范围、唯一性及关键样本。日常使用、构建和测试无需下载上游元数据。

重新生成时，输入可以是此前背景数据的 `tmdb.json` 快照（以 IMDb ID 为键，含 `id` 和 `backdrop`），或用上面的 v11 CSV 只导出所需三列的 JSON 数组。示例 DuckDB SQL，先在本地放好该 CSV：

```sql
COPY (
  SELECT imdb_id, id, backdrop_path
  FROM read_csv('TMDB_movie_dataset_v11.csv', all_varchar = true, header = true)
  WHERE imdb_id IN (
    SELECT value->>0 FROM json_each((SELECT content::JSON FROM read_text('src/backdrop-ids.json')))
  )
) TO 'movie-projection.json' (FORMAT JSON, ARRAY true);
```

运行 `node tools/build-player-ids.mjs movie-projection.json`。冲突、缺失、剧集、套装或新增版本应人工复核，不能改用标题模糊匹配。更新上游电影库时同步复核 `reviewed` 和 `excluded`。本项目使用 TMDB 数据，未经 TMDB 认可或认证。
