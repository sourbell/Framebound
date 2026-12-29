# 帧藏 · Framebound

一款在豆瓣电影里使用的个人观影记录工具。沿着一排书脊找电影，把初看、重看和每次散场后的札记放在一起。

**[安装油猴脚本](https://raw.githubusercontent.com/sourbell/Framebound/main/userscript/Framebound.user.js)** · **[下载扩展 ZIP](https://github.com/sourbell/Framebound/releases/latest/download/Framebound.zip)** · [安装指南](#安装指南) · [版本记录](https://github.com/sourbell/Framebound/releases) · [打开帧藏](https://movie.douban.com/framebound)

![Criterion 收藏图谱：从书架抽出第 147 号《花样年华》，查看观看次数和上次札记](docs/screenshots/shelf.png)

| BFI 影评人榜 · 海报墙 | 影片详情 · 跨榜排名与重看 | 观影历程 · 按年回顾 |
| :---: | :---: | :---: |
| [![BFI 2022 影评人榜前十名，彩色海报标记已看或当前选中的电影](docs/screenshots/rankings.png)](docs/screenshots/rankings.png) | [![《花样年华》的 CC 编号、三份榜单排名和历次札记](docs/screenshots/record.png)](docs/screenshots/record.png) | [![按时间倒序浏览观看日期、电影和札记](docs/screenshots/journey.png)](docs/screenshots/journey.png) |

截图使用示例片库，点击小图可查看大图。安装后从空片库开始。

## 片单与记录

- **Criterion Collection**：按 Spine 编号浏览，展开套装后，也能单独记录没有独立编号的电影。
- **BFI《视与听》2022**：影评人榜与导演榜分别保留原始名次和并列关系。
- **TSPDT 2026**：浏览影史千片榜，在影片详情中跳转到其他收录这部电影的片单。

**补完计划**显示当前片单中已看过半、还没看完的导演作品。CC 还收录套装，BFI 双榜和 TSPDT 则分别计算 Top 10 / 25 / 50 / 100 和 Top 10 / 50 / 100 / 250，包含并列名次。展开后按收录顺序或排名查看全部影片，点已看影片回顾观看记录，点未看影片查看详情。书脊上的金色纸签可直达待看片目。

同一部电影跨片单共用一份记录。用左右方向键切换影片，按 Enter 抽出碟盒，按 Esc 收回。目录可切换海报墙和列表，按年代、制片地区、类型、观看月份筛选。

**片单交集**：在「全部片目」或「完整排名」中，勾选其他片单，只看它们与当前片单共同收录的电影。点「四榜交集」可同时对照 CC、BFI 双榜和 TSPDT。套内单片单独计数。跨榜标号统一用「#」，悬停可查看并列名次。点「未看」找出还没看的电影；收起面板会保留交集，「重置交集」则保留其他筛选。

**那年的今天**：点顶栏的日历，翻看四份片单中往年同一天的初看、重看和札记。点影片可以直接定位到那次观看。没有同日记录时，可以查看日期最接近的往年观影日，也可以用左右键翻页或直接选日期。

**重看夹笺**：在已看影片的详情里点「重看夹笺」，给下次重看的自己留句话。每部电影可留一张，跨榜共用；在「观影历程 → 重看夹笺」查看当前片单里待用的夹笺。记重看时，夹笺默认随本次记录归档，和札记分开保存。取消勾选或补记比上次观看更早的日期，夹笺就会留到下次。夹笺只保存在本机，不会上传到豆瓣。

**豆瓣里的帧藏印记**：在豆瓣电影详情页，影片资料下方会显示帧藏收录的 CC 编号、BFI 2022 双榜和 TSPDT 2026 名次。点编号在新标签页定位到对应榜单，点「我的记录」直达影片详情。没有独立编号的套内单片标为「CC 套装」，点开仍是这部单片。印记只按公开目录中的豆瓣条目 ID 精确匹配，不读取个人片库，不显示私人札记。

**导演放映室**：点首页或影片详情里的导演名，按上映年份浏览 CC、BFI 双榜与 TSPDT 收录的作品。跨榜同片只计一次，重看保留次数和最近一次日期。点「换位导演」可搜索导演名或片名。这里只展示能确认导演署名的收录作品，不是完整作品年表。

**今晚看什么**：点右上角的月亮，立即从当前片单的「全部未看」中随机抽一部，不限片长。也可以只从「我的想看」或「补完计划」里挑，设置 90、120 或 150 分钟的片长上限。限时只选已知片长的电影，散场时间按现在开场估算，实际片长可能因版本而异。点骰子「换一部」，同一轮不重复；「就看这部」定位影片，不会修改观影记录或豆瓣标记。

## 安装指南

已有 Tampermonkey，直接安装**油猴版**；不想装脚本管理器，选**扩展 ZIP**。两者都不需要命令行，片单、同步、重看和札记功能相同。**同一浏览器只启用一个版本**，以免混淆两份独立片库。

### 方式一：安装油猴版

1. 安装并启用 [Tampermonkey（篡改猴）](https://www.tampermonkey.net/)。如果浏览器提示缺少脚本执行权限，按[官方说明](https://www.tampermonkey.net/faq.php?q=Q209)开启「允许用户脚本」或开发者模式。
2. 点击 **[安装 Framebound.user.js](https://raw.githubusercontent.com/sourbell/Framebound/main/userscript/Framebound.user.js)**，在 Tampermonkey 中确认安装。已有帧藏扩展的用户，请先停用扩展，**不要卸载**。
3. 刷新豆瓣电影页，或直接[打开帧藏](https://movie.douban.com/framebound)。无需解压或加载文件夹。

如果链接打不开或只显示源码，可从 [Release 下载同一份脚本](https://github.com/sourbell/Framebound/releases/latest/download/Framebound.user.js)，用文本编辑器打开并复制全部内容。在 Tampermonkey 中选择「添加新脚本」，替换示例代码后保存。朋友也可以直接把这个文件发给你。不要安装仅用于检查更新的 `Framebound.meta.js`。

### 方式二：下载扩展 ZIP

1. [直接下载 Framebound.zip](https://github.com/sourbell/Framebound/releases/latest/download/Framebound.zip)，或在 [最新 Release](https://github.com/sourbell/Framebound/releases/latest) 的 **Assets** 下选择 `Framebound.zip`。不要选 GitHub 自动生成的 `Source code (zip)`。
2. 解压到一个准备长期保留的文件夹，例如「文稿/Framebound」。打开这个文件夹，应当能直接看到 `manifest.json` 和 `index.html`。
3. 按下方的[浏览器加载步骤](#在浏览器中加载)选择这个文件夹。安装后可以删除 ZIP，但请保留解压后的文件夹。

### 方式三：下载源码自行构建（无需 Git）

安装 [Node.js](https://nodejs.org/) 22.12 或更新版本及 npm。[下载主分支源码](https://github.com/sourbell/Framebound/archive/refs/heads/main.zip) 并解压，在包含 `package.json` 的目录打开终端，执行：

```sh
npm ci
npm run build
```

按[浏览器加载步骤](#在浏览器中加载)选择生成的 `dist/client`，不要选择源码根目录或 `public`。

### 方式四：通过 Git 安装（方便跟进更新）

需要 Git、Node.js 22.12 或更新版本及 npm。主分支可能包含尚未发布的改动。

```sh
git clone https://github.com/sourbell/Framebound.git
cd Framebound
npm ci
npm run build
```

按以下步骤加载仓库里的 `dist/client`。

### 在浏览器中加载

仅适用于方式二至四，需使用支持 Manifest V3 的桌面浏览器。

| 桌面浏览器 | 在地址栏输入 | 开启开发者模式后选择 |
| --- | --- | --- |
| [Chrome](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world?hl=zh-cn#load-unpacked) | `chrome://extensions/` | 加载已解压的扩展程序 |
| [Microsoft Edge](https://learn.microsoft.com/zh-cn/microsoft-edge/extensions/getting-started/extension-sideloading) | `edge://extensions/` | 加载解压缩的扩展 |

选择**直接包含 `manifest.json` 的文件夹**，不是 ZIP 文件。如果提示找不到清单，请确认是否多选了一层目录。

### 第一次使用

刷新豆瓣电影页，点击「豆品」旁的「帧藏 · Framebound」，或打开 [豆瓣电影 /framebound](https://movie.douban.com/framebound)。只有启用了脚本或扩展的浏览器才会显示图谱。旧书签 `/criterion` 也会自动切换到新地址。

首次打开帧藏时，如果本机还没有个人片库且已登录豆瓣，油猴版和扩展版都会自动开始读取「看过」和「想看」。底部会显示进度，可以继续浏览或随时停止。读完后点「查看并导入」，核对账号和匹配数量，再点「确认导入」。**确认前不会保存这两份片单，也不会向豆瓣写入任何标记。**

未登录时，可以先登录再重新打开帧藏，也可以只在本机记录。已有片库、停止同步、读取失败或离开未确认的预览后，重新打开不会自动重复读取。在「同步豆瓣」或「我的数据」仍可手动同步。

### 更新时保留观影记录

**油猴版**：脚本声明了更新地址，可在 Tampermonkey 中检查更新。也可以重新打开上面的安装链接，确认更新原脚本后刷新豆瓣页。不要先删除脚本。

**扩展版**：本地加载的扩展不会自动跟随 GitHub 更新。请在原路径更新，不要先卸载扩展。更换扩展 ID、浏览器配置或清空本地数据可能丢失只保存在本机的重看和札记。

- **扩展 ZIP**：下载新版，把解压出的文件覆盖到原安装文件夹，避免多嵌套一层 `Framebound`。
- **源码 ZIP**：用新版源码重新构建，将生成的 `dist/client` 内容放到原来加载的目录。
- **Git**：在原仓库依次运行 `git pull --ff-only`、`npm ci`、`npm run build`。

完成后，在扩展管理页找到「帧藏 · Framebound」，点「重新加载」，再刷新已打开的豆瓣页面。

## 数据与隐私

- 两版都从空片库开始。扩展版使用扩展本地存储，油猴版使用脚本管理器的独立存储。**两版不会自动迁移或合并**。切换版本后，可重新同步豆瓣的「看过」「想看」，但本地重看、札记和手动匹配仍留在原版。退出豆瓣不会清除片库。
- 帧藏仅在 `movie.douban.com` 注入页面，使用浏览器已有的登录状态，不要求输入密码或 API 密钥。普通页面会增加导航入口，匹配到的电影详情页还会显示公开片单印记。显示印记不读取个人片库，也不发起网络请求。仅首次打开帧藏时会自动读取豆瓣片单，遇到访问限制或登录失效时停止。
- 「同时标记到豆瓣」默认开启，可在「我的数据」或操作确认时关闭。只有确认加入或取消想看、记录初看等操作才会尝试写回，重看和札记不会上传。未确认结果不会自动重试。
- 仓库只包含片目索引、关联标识和图片引用，**不包含个人版的 IMDb / 豆瓣评分快照、电影图片缓存或用户记录**。没有快照时隐藏相应评分和排序项。海报、剧照、片名字标按需从外部图源加载，图源可能收到图片请求。

## 开发

```sh
npm test
npm run test:userscript
npm run dev
```

开发服务器只提供带示例数据的网页预览，无法代替安装后的豆瓣会话。自动化测试使用模拟请求，不会给真实账号添加标记。

`npm run build:userscript` 生成 `dist/userscript/Framebound.user.js` 和更新用的 `Framebound.meta.js`。脚本内置片单、界面代码、样式和英文字体，中文使用系统字体。发布时在干净检出中运行 `npm run test:userscript`，将通过测试的两个文件同步到仓库的 `userscript/` 和 Release，保持脚本、扩展和版本号一致。

`npm run dev`、`npm test` 和 `npm run build` 会自动补齐空的本地缓存索引，不覆盖已有文件。维护脚本及数据来源见 [目录说明](tools/CATALOG.md)、[片名图](tools/TITLE-ART.md) 和 [播放器标识](tools/PLAYER-IDS.md)。不要提交本地生成的评分、图片、账号资料或包含它们的构建产物。

帧藏是独立项目，与豆瓣、Criterion、BFI、TSPDT 等机构无隶属关系。第三方数据、商标及图片的权利归各自权利人所有。本项目使用 TMDB 数据和图片，未经 TMDB 认可或认证。
