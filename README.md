# 帧藏 · Framebound

一款在豆瓣电影里使用的个人观影记录扩展。沿着一排书脊找电影，把初看、重看和每次散场后的札记放在一起。

**[下载最新版 Framebound.zip](https://github.com/sourbell/Framebound/releases/latest/download/Framebound.zip)** · [安装指南](#安装指南) · [版本记录](https://github.com/sourbell/Framebound/releases) · [在豆瓣打开帧藏（需先安装）](https://movie.douban.com/framebound)

![Criterion 收藏图谱：从书架抽出第 147 号《花样年华》，查看观看次数和上次札记](docs/screenshots/shelf.png)

| BFI 影评人榜 · 海报墙 | 影片详情 · 跨榜排名与重看 | 观影历程 · 按年回顾 |
| :---: | :---: | :---: |
| [![BFI 2022 影评人榜前十名，彩色海报标记已看或当前选中的电影](docs/screenshots/rankings.png)](docs/screenshots/rankings.png) | [![《花样年华》的 CC 编号、三份榜单排名和历次札记](docs/screenshots/record.png)](docs/screenshots/record.png) | [![按时间倒序浏览观看日期、电影和札记](docs/screenshots/journey.png)](docs/screenshots/journey.png) |

截图使用示例片库，点击小图可查看大图。安装后从空片库开始。

## 片单与记录

- **Criterion Collection**：按 Spine 编号浏览，展开套装后，也能单独记录没有独立编号的电影。
- **BFI《视与听》2022**：影评人榜与导演榜分别保留原始名次和并列关系。
- **TSPDT 2026**：浏览影史千片榜，在影片详情中跳转到其他收录这部电影的片单。

同一部电影跨片单共用一份记录。用左右方向键切换影片，按 Enter 抽出碟盒，按 Esc 收回。目录可切换海报墙和列表，按年代、制片地区、类型、观看月份筛选；「给我惊喜」从当前片单的未看作品中抽取一部。

## 安装指南

使用支持 Manifest V3 的桌面浏览器。**只想用帧藏？选方式一**，不需要 Git、Node.js 或命令行。三种方式任选其一，最后都要在浏览器中加载文件夹。

### 方式一：下载扩展 ZIP（推荐）

1. [直接下载 Framebound.zip](https://github.com/sourbell/Framebound/releases/latest/download/Framebound.zip)，或在 [最新 Release](https://github.com/sourbell/Framebound/releases/latest) 的 **Assets** 下选择 `Framebound.zip`。不要选 GitHub 自动生成的 `Source code (zip)`。
2. 解压到一个准备长期保留的文件夹，例如「文稿/Framebound」。打开这个文件夹，应当能直接看到 `manifest.json` 和 `index.html`。
3. 按下方的[浏览器加载步骤](#在浏览器中加载)选择这个文件夹。安装后可以删除 ZIP，但请保留解压后的文件夹。

### 方式二：下载源码自行构建（无需 Git）

安装 [Node.js](https://nodejs.org/) 22.12 或更新版本及 npm。[下载主分支源码](https://github.com/sourbell/Framebound/archive/refs/heads/main.zip) 并解压，在包含 `package.json` 的目录打开终端，执行：

```sh
npm ci
npm run build
```

按[浏览器加载步骤](#在浏览器中加载)选择生成的 `dist/client`，不要选择源码根目录或 `public`。

### 方式三：通过 Git 安装（方便跟进更新）

需要 Git、Node.js 22.12 或更新版本及 npm。主分支可能包含尚未发布的改动。

```sh
git clone https://github.com/sourbell/Framebound.git
cd Framebound
npm ci
npm run build
```

按以下步骤加载仓库里的 `dist/client`。

### 在浏览器中加载

| 桌面浏览器 | 在地址栏输入 | 开启开发者模式后选择 |
| --- | --- | --- |
| [Chrome](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world?hl=zh-cn#load-unpacked) | `chrome://extensions/` | 加载已解压的扩展程序 |
| [Microsoft Edge](https://learn.microsoft.com/zh-cn/microsoft-edge/extensions/getting-started/extension-sideloading) | `edge://extensions/` | 加载解压缩的扩展 |

选择**直接包含 `manifest.json` 的文件夹**，不是 ZIP 文件。如果提示找不到清单，请确认是否多选了一层目录。

刷新豆瓣电影页，点击「豆品」旁的「帧藏 · Framebound」，或打开 [豆瓣电影 /framebound](https://movie.douban.com/framebound)。只有安装扩展的浏览器才会显示图谱。旧书签 `/criterion` 也会自动切换到新地址。

登录自己的豆瓣账号后，在「同步豆瓣」里核对账号和「看过」「想看」数量，再确认导入。也可以不登录，直接记录。

### 更新时保留观影记录

本地加载的扩展不会自动跟随 GitHub 更新。**请在原路径更新，不要先卸载扩展**。更换扩展 ID、浏览器配置或清空本地数据可能丢失只保存在本机的重看和札记。

- **扩展 ZIP**：下载新版，把解压出的文件覆盖到原安装文件夹，避免多嵌套一层 `Framebound`。
- **源码 ZIP**：用新版源码重新构建，将生成的 `dist/client` 内容放到原来加载的目录。
- **Git**：在原仓库依次运行 `git pull --ff-only`、`npm ci`、`npm run build`。

完成后，在扩展管理页找到「帧藏 · Framebound」，点「重新加载」，再刷新已打开的豆瓣页面。

## 数据与隐私

- 浏览器扩展从空片库开始。观看日期、重看、札记与手动匹配保存在当前浏览器内，不经过项目服务器。退出豆瓣不会清除本地片库。
- 扩展仅在 `movie.douban.com` 注入页面，使用浏览器已有的登录状态，不要求输入密码或 API 密钥。导入由用户发起，遇到访问限制或登录失效时停止。
- 「同时标记到豆瓣」默认开启，可在「我的数据」或操作确认时关闭。只有确认加入或取消想看、记录初看等操作才会尝试写回，重看和札记不会上传。未确认结果不会自动重试。
- 仓库只包含片目索引、关联标识和图片引用，**不包含个人版的 IMDb / 豆瓣评分快照、电影图片缓存或用户记录**。没有快照时隐藏相应评分和排序项。海报、剧照、片名字标按需从外部图源加载，图源可能收到图片请求。

## 开发

```sh
npm test
npm run dev
```

开发服务器只提供带示例数据的网页预览，无法代替已安装扩展的豆瓣会话。自动化测试使用模拟请求，不会给真实账号添加标记。

`npm run dev`、`npm test` 和 `npm run build` 会自动补齐空的本地缓存索引，不覆盖已有文件。维护脚本及数据来源见 [目录说明](tools/CATALOG.md)、[片名图](tools/TITLE-ART.md) 和 [播放器标识](tools/PLAYER-IDS.md)。不要提交本地生成的评分、图片、账号资料或包含它们的构建产物。

帧藏是独立项目，与豆瓣、Criterion、BFI、TSPDT 等机构无隶属关系。第三方数据、商标及图片的权利归各自权利人所有。本项目使用 TMDB 数据和图片，未经 TMDB 认可或认证。
