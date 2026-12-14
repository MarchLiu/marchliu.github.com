# AGENTS.md — 仓库自动化约定

本仓库是一个 Jekyll 博客（GitHub Pages，`master` 分支推送即部署），内嵌一个
Astro/Starlight 电子书子站。本文写给未来在这个仓库里工作的自动化代理（agent）
和人，说明各部分的构建规则与禁区。

## 仓库结构一览

| 路径 | 是什么 | 谁维护 |
|---|---|---|
| `_config.yml`、`_posts/`、`_layouts/` 等 | Jekyll 博客本体 | 手工/常规博客流程 |
| `euclid-site/` | 《几何原本》命题图静态站（纯静态文件，无构建） | 独立维护 |
| `_speed-is-not-free-src/` | 《性能与代价》书稿**源工程**（Astro 5 + Starlight） | 见下文「书稿流水线」 |
| `performance-book/` | 书稿**构建产物**，线上 `/performance-book/` | **只由构建脚本生成，禁止手改** |
| `scripts/split-book.mjs` | 把 `book.md` 切分成 Starlight 页面 | — |
| `scripts/build-performance-book.mjs` | 一键构建书稿并发布到 `performance-book/` | — |
| `.build/` | 构建脚手架（node_modules 克隆、scratch 工程），已 gitignore | 不要提交、不要手改 |
| `vendor/`、`.bundle/` | Jekyll 本地构建依赖，已 gitignore | 不要提交 |

## 《性能与代价》书稿流水线（核心）

命名约定：每本电子书的源工程目录为 `_<书名 slug>-src`。本目录是
`_speed-is-not-free-src`（《性能与代价》，即 Speed is Not Free）；未来新增电子书时
按此约定另建源目录，不要复用泛化的目录名。

**写作的唯一入口是 `_speed-is-not-free-src/book.md`**。约定：

- `# `（一级标题）开始一个新页面（章或附录）；`##` 及更深是页内小节。
- 页面顺序 = 在 book.md 中出现的顺序；侧边栏由 `book.urls.json` 自动生成，无需改配置。
- 代码围栏（```）内的 `#` 行不会被判为分页。
- 封面不在 book.md 里：它是 `_speed-is-not-free-src/src/content/docs/index.mdx`（splash 模板 +
  Card 组件，唯一保留的 mdx）。
- 插图放 `_speed-is-not-free-src/public/figures/`（建议按章分目录，如 `figures/ch01/`），
  正文引用**一律写带前缀的完整路径**：`![说明](/performance-book/figures/ch01/fig-01.png)`。
  原因：`site`/`base` 已写进 `_speed-is-not-free-src/astro.config.mjs`，dev 与线上都把站点挂在
  `/performance-book/` 下，book.md / index.mdx 里的根绝对链接两端通用。

### URL 与 slug 表

`_speed-is-not-free-src/book.urls.json` 是「标题 → URL」的唯一映射，每条含
`title` / `slug` / `description` / `legacySlug`（可为 null）。

- 章节 slug 形如 `chapters/01-the-exercise`，附录形如 `appendix/a-gateway-server`。
- **改标题不改 URL**：切分器先按 title 精确匹配，未命中按位置与表内剩余条目配对，
  沿用原 slug 并打印 warning。
- **新增章节自动分配 slug**（`第12章 X` → `chapters/12-x` 之类）并写回表；
  想自定义 URL 直接改表里的 `slug`，把原值挪进 `legacySlug` 即可自动生成跳转页。
- `legacySlug` 非空的条目，构建时会在 `performance-book/<legacySlug>/` 生成
  `meta refresh` 跳转页到新地址——外部旧链接不会断。

### 常用命令（均在仓库根执行）

```bash
node scripts/split-book.mjs                    # 可选：只切分，配合 _speed-is-not-free-src 里 npm run dev 本地预览
node scripts/build-performance-book.mjs        # 完整构建 + 发布 + 自检（约 10s）
TMPDIR=$PWD/.jekyll-tmp bundle exec jekyll build   # 验证 Jekyll 全站构建（跑完删 .jekyll-tmp）
```

### 改 slug 表后必须刷新中间产物

`book.urls.json` 改了 slug（重编号、改 URL）之后，磁盘上的生成页面仍是旧文件名，
而侧边栏读的是新表 → astro 构建时报
`The slug "chapters/…" specified in the Starlight sidebar config does not exist`。
修复：

```bash
rm -rf _speed-is-not-free-src/.astro _speed-is-not-free-src/src/content/docs/chapters _speed-is-not-free-src/src/content/docs/appendix
node scripts/split-book.mjs --out _speed-is-not-free-src/src/content/docs
node scripts/build-performance-book.mjs   # 完整构建（它内部会自己切分到 .build）
```

即：slug 表变更后，先删旧生成目录与 `.astro` 内容层缓存再切分；
不要只重跑 astro build。`npm run dev` 遇到同样报错同理。

### 构建脚本的自检（失败即非零退出，不要绕过）

- 全站 HTML 的 `href/src` 根绝对引用逐条解析到磁盘，0 断链；
- 产物中不得有下划线开头的文件/目录（**Jekyll 会静默跳过它们**——这是硬约束，
  资源目录因此叫 `astro/` 而不是 Astro 默认的 `_astro/`）；
- Pagefind 搜索索引的每个 URL 都带 `/performance-book` 前缀且目标存在；
- 每个旧地址跳转页的目标页面存在。

## 编辑边界（agent 必须遵守）

1. **不要手改 `performance-book/` 里任何文件**——它是产物；改动只能来自
   `scripts/build-performance-book.mjs` 的输出。改完 book.md 后跑构建，
   让 diff 说话。
2. **不要编辑 `_speed-is-not-free-src/src/content/docs/chapters|appendix/` 下的生成文件**
   （已被 gitignore），要改内容去 `book.md`。
3. **`_speed-is-not-free-src/node_modules`、`.build/`、`vendor/`、`.bundle/`、`.cybernetics/`
   永远不入库**（已 gitignore）。源项目依赖升级后需
   `rm -rf .build/node_modules .build/book/node_modules _speed-is-not-free-src/node_modules`
   并重新安装/克隆。
4. **不要动 `euclid-site/`**，它与书稿流水线无关。
5. 提交书稿改动时同时提交 `performance-book/`（源与产物同一个 commit），
   这样源与线上产物永远对应。
6. 构建**字节级可复现**：内容不变时 `git diff performance-book/` 必须为空。
   如果出现差异，说明有意外（hash 变化、依赖漂移），先查原因再提交。
   注意 node_modules 必须以真实目录存在于项目根内（脚本用 APFS 克隆），
   软链会让 Astro 的 scoped-style hash 全变。
7. Git 提交信息风格：英文简洁祈使句（参照 `git log`）；
   只 `git add` 明确路径，禁止 `git add -A` / `git add .`。
8. 永远不要 force push / amend 已推送的提交；推送后用
   `git rev-parse HEAD` 与 `git ls-remote origin HEAD` 比对确认。

## 部署

- `master` 推送到 `origin` 后 GitHub Pages 自动构建，约 1–3 分钟生效。
- 线上核对点：`https://marchliu.github.io/performance-book/`（书首页）、
  任一章节页、任一 `legacySlug` 跳转页、`https://marchliu.github.io/`（博客
  导航应含 `Speed` 与 `Euclid`）、`https://marchliu.github.io/euclid-site/`。
- `/_speed-is-not-free-src/` 一定得是 404（下划线目录 Jekyll 不发布）；若能访问说明出了问题。

## 已知事项

- `_speed-is-not-free-src/package-lock.json` 入库会触发 Dependabot 告警（历史遗留，待单独处理）。
- 书稿的"上游副本"曾经住在 `MarchLiu/seat-distribution` 的 `exercise/book/`，
  已迁移删除；`speed-is-not-free.md` 与两个 README 里的链接指向线上书站，
  若改 URL 结构需同步检查那边（尤其是 `legacySlug` 跳转是否覆盖）。
