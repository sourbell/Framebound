# 首页片名图

0.1.23 将 144 个已有字标替换为中文主标题，并纠正 #0298 的语种。1,354 个 Spine 中共有 1,014 个不同资源（1,009 部电影、5 部电视剧），其中 162 个以中文为主。340 个沿用文字，其中 95 个为套装，另有 #0480、#0496 两个多片版本，243 个单独条目暂无适合的字标。数量是本次目录快照，不代表图源永久可用。观看状态不参与选图。

## 匹配和来源

- 将 Criterion 条目标识映射至 IMDb，再用[电影编号](PLAYER-IDS.md)或[剧集编号](../src/title-series.json)查询 TMDB 的标志页。示例：[花样年华](https://www.themoviedb.org/movie/843/images/logos?image_language=zh)及[柏林亚历山大广场](https://www.themoviedb.org/tv/43189/images/logos?image_language=de)。不按片名模糊匹配。按[图像路径规则](https://developer.themoviedb.org/docs/image-basics)，只在客户端索引保存主要显示语言和透明图的文件名主干，原始 SVG 也使用尺寸化 PNG 地址。
- 电影键为数字，电视剧键加 tv- 前缀，仅用于标题，不传给播放器。剧集对照来源：[#42](https://globalcinedb.com/tv/61820)、[#229](https://www.wikidata.org/wiki/Q901217#P4983)、[#258](https://www.wikidata.org/wiki/Q7683633#P4983)、[#262](https://mrkni.tv/serial/fanny-och-alexander/)、[#411](https://www.wikidata.org/wiki/Q705694#P4983)、[#598](https://www.wikidata.org/wiki/Q481467#P4983)、[#837](https://www.wikidata.org/wiki/Q59783#P4983)、[#946](https://www.wikidata.org/wiki/Q340827#P4983)、[#1223](https://www.wikidata.org/wiki/Q55635599#P4983)。
- 只要有中文就检查中文图。综合尺寸、字形占比、透明度和深色背景对比度，在可用版本中优先与目录同名的中文图，再选其他中文版本，最后保留原语或英语图。近方形构图须适合标题区，过暗、带明显底色或夹杂片外宣传文字的版本不使用。人工核实主体文字，不能只看语言标签。
- 第三个可选字段 `"alias"` 标识使用其他译名的字标，例如 [#1317《普通事故》](https://www.themoviedb.org/movie/1456349/images/logos?image_language=zh)的《只是一場意外》。这类图下方同时保留目录中文名和英文名。标记按图片路径维护，不改变搜索、匹配或播放器用的片名。只请求当前片，失败或尺寸异常时显示文字。

## 增量维护

需要 Node 22+、curl 和 ImageMagick 7；只用于离线整理，扩展和日常构建不依赖这些工具。先更新并核实条目标识，准备空的临时工作目录。下例以 WORK 表示该目录的路径，不放在 public 下。

1. 运行 `node tools/collect-title-art.mjs WORK/catalog`，再运行 `node tools/select-title-art.mjs WORK`。按 ID 缓存源信息和评分，不保存图片。遇限速暂停，失败可原目录重试。
2. 运行 `node tools/collect-title-art.mjs WORK/catalog --alternates` 与 `node tools/select-title-art.mjs WORK`，为第一轮未选中的影片检查备选。复核 WORK/proposals.json 对应图片的内容与布局；需要时在筛选器中排除特定文件或指定优选。
3. 复核通过后执行 `node tools/select-title-art.mjs WORK --merge`。仅补充缺项，不替换既有字标；合并前检查缺失条目、请求失败和重复路径。最后执行 `npm test`、`npm run build`、`npm run test:sites`。
4. 仅更新已入库影片的中文图时，运行 `node tools/collect-title-art.mjs WORK/catalog --chinese` 和 `node tools/select-title-art.mjs WORK --chinese`。使用新工作目录可刷新已缓存的语言列表。逐项核对 `WORK/chinese-proposals.json`，在筛选器中标记异译、排除误标并复核。确认后再加 `--merge` 执行筛选器；此模式仅用合格中文候选替换非中文图或补空缺。重新执行以上测试。

本产品使用 TMDB 的数据与图片，未经 TMDB 认可或认证。
