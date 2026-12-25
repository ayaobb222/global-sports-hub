# 球探视线 · 全球热门足球篮球赛事中心 (Global Sports Hub)

一个零构建、可直接部署到 **GitHub Pages** 的全球足球与篮球赛事聚合网页，包含比赛时间、实时比分、分节/半场得分、积分榜与战绩榜。

## 覆盖 16 大热门联赛

- **足球（11 个）**：英超 (`eng.1`)、西甲 (`esp.1`)、意甲 (`ita.1`)、德甲 (`ger.1`)、法甲 (`fra.1`)、欧冠 (`uefa.champions`)、欧联杯 (`uefa.europa`)、中超 (`chn.1`)、沙特联 (`ksa.1`)、美职联 (`usa.1`)、英冠 (`eng.2`)
- **篮球（5 个）**：NBA (`nba`)、CBA (`cba`)、欧洲篮球 (`euroleague`)、WNBA (`wnba`)、NCAA 男篮 (`ncaa`)

## 核心功能

- **赛程与实时比分**：支持按运动分类（足球/篮球）、联赛、状态（进行中/未开始/已完赛）、日期与关键词筛选
- **积分榜 / 战绩榜**：支持欧冠区/欧联区/降级区及 NBA 季后赛/附加赛分区高亮，点击球队即可快速筛选该队比赛
- **比赛详情弹窗**：显示本地时间与 UTC 时间、场馆信息、分节/半场比分明细
- **三层数据源架构**（无 CORS 烦恼、秒开体验）：
  1. 浏览器直连 ESPN & TheSportsDB 公开数据接口（实时刷新，每 60 秒可选自动更新）
  2. 同源 `./data/sports-data.json`（由 GitHub Actions 每 30 分钟自动同步更新）
  3. 内置 `fallback-data.js`（直接双击打开 `index.html` 也可正常浏览）
- **浅色 / 深色主题切换**，移动端与桌面端自适应布局

## 部署到 GitHub Pages

1. 在 GitHub 创建一个公开仓库（例如 `global-sports-hub`）。
2. 将本项目所有文件上传到仓库的 `main` 分支根目录。
3. 打开仓库 **Settings → Pages**：
   - **Source** 选择 `Deploy from a branch`
   - **Branch** 选择 `main` / `/ (root)`，点击 **Save**
4. 打开仓库 **Settings → Actions → General**：
   - 在 **Workflow permissions** 中勾选 **Read and write permissions** 并保存，以允许 `.github/workflows/update-data.yml` 每 30 分钟自动提交最新的 `data/sports-data.json`。
5. 等待 1–2 分钟后即可通过 `https://<你的用户名>.github.io/<仓库名>/` 在线访问。
