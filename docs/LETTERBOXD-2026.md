# Letterboxd Top 500 · 2026 年末版

点左上角的片单名，选择 **Letterboxd → Top 500**。这份榜单按 2026 年 12 月 31 日存档的顺序排列，分成 10 排，每排 50 部。它不会随滚动榜每日变化。无需登录 Letterboxd，帧藏也不会向 Letterboxd 上传观看记录或札记。

- 想找新片：在「完整排名」里选择「仅本榜收录」，可查看另外四份电影片单都没有收录的 179 部作品。
- 想看共同入选的电影：在「片单交集」里选「五榜交集」，可查看 Criterion、BFI 影评人榜、BFI 导演榜、TSPDT 和 Letterboxd 共同收录的 48 部作品。两种筛选互斥。
- 想回到自己的记录：点影片详情里的片单编号可切换片单。同一作品跨榜共用收藏和札记，名次变化不会把它变成另一部影片。

## 版本与匹配

排名对应 [Letterboxd 官方年末存档](https://letterboxd.com/official/list/the-letterboxd-top-500-as-of-2026/)，与[滚动榜](https://letterboxd.com/official/list/letterboxds-top-500-films/)分开。排序与影片标识核对自 [Sternpaul 的固定快照](https://github.com/Sternpaul/letterboxd-lists/blob/2950545bcc693e220c7354550128b6e4d6b24d68/public/the-letterboxd-top-500-as-of-2026.json)。帧藏独立维护[作品索引](../src/letterboxd-2026.json)，不包含 Letterboxd 用户评分、评论、个人记录或图片文件。

500 部影片中，499 部有独立的豆瓣编号。韩国电影《出租车司机》（2017）暂未确认可用条目，保留搜索入口，不按片名自动绑定。《婚姻生活》电影版与 Criterion #229 共用豆瓣条目，播放入口指向电影版。

可运行 `npm run test:letterboxd` 核对排序、跨榜匹配、筛选与播放目标。帧藏与 Letterboxd 及上述数据项目无隶属关系。
