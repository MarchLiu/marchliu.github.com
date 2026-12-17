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
| `_speed-is-not-free-src/src/content/docs/` | 书稿源 Markdown：`chapters/`、`appendix/` 与封面 `index.mdx` | 写作入口 |
| `performance-book/` | 书稿**构建产物**，线上 `/performance-book/` | **只由构建脚本生成，禁止手改** |
| `scripts/build-performance-book.mjs` | 一键构建书稿并发布到 `performance-book/` | — |
| `.build/` | 构建脚手架（node_modules 克隆、scratch 工程），已 gitignore | 不要提交、不要手改 |
| `vendor/`、`.bundle/` | Jekyll 本地构建依赖，已 gitignore | 不要提交 |

## 《性能与代价》书稿流水线（核心）

命名约定：每本电子书的源工程目录为 `_<书名 slug>-src`。本目录是
`_speed-is-not-free-src`（《性能与代价》，即 Speed is Not Free）；未来新增电子书时
按此约定另建源目录，不要复用泛化的目录名。

**写作入口是 `_speed-is-not-free-src/src/content/docs/` 下的 Markdown 源文件**，Astro/Starlight
直接读取它们构建（没有切分/生成中间页的步骤，也没有 `book.md` 或独立的 slug 映射表）。约定：

- 正文：`chapters/*.md`（12 章）与 `appendix/*.md`（8 篇附录），一页一个文件；
  **文件名（相对 `src/content/docs/` 的路径去掉 `.md`）就是 URL slug**，如
  `chapters/01-the-exercise.md` → `chapters/01-the-exercise`。
- 每页 frontmatter 含 `title`（必填）、`description`（可选）、`legacySlug`（可选，旧 URL）；
  正文不写一级标题（标题由 `title` 提供），`##` 及更深是页内小节。
- 页面顺序：侧边栏由 `astro.config.mjs` 里 Starlight 的 `autogenerate` 按目录生成，组内按
  slug 字典序（编号/字母前缀即阅读顺序），无需改配置。
- 封面不在章节目录里：它是 `_speed-is-not-free-src/src/content/docs/index.mdx`（splash 模板 +
  Card 组件，唯一保留的 mdx）。
- 插图放 `_speed-is-not-free-src/public/figures/`（建议按章分目录，如 `figures/ch01/`），
  正文引用**一律写带前缀的完整路径**：`![说明](/performance-book/figures/ch01/fig-01.png)`。
  原因：`site`/`base` 已写进 `_speed-is-not-free-src/astro.config.mjs`，dev 与线上都把站点挂在
  `/performance-book/` 下，章节 markdown / index.mdx 里的根绝对链接两端通用。

### URL 与旧地址跳转（legacySlug）

- 章节 slug 形如 `chapters/01-the-exercise`，附录形如 `appendix/a-gateway-server`。
- **改标题不改 URL**：只改 frontmatter 的 `title`，文件名不动即可。
- **新增章节**：在 `chapters/` 或 `appendix/` 新建 `.md` 文件（文件名 = 新 slug，继续用
  编号/字母前缀），侧边栏自动出现；没有需要手工维护的映射表。
- **改 URL**：重命名文件（或移动到新 slug），并把旧 slug 写进 frontmatter 的 `legacySlug`
  （如 `legacySlug: "chapters/the-exercise"`）。`src/content.config.ts` 为 docs collection
  扩展了该字段（构建脚本读取，页面不渲染）。
- `legacySlug` 非空的页面，构建时会在 `performance-book/<legacySlug>/` 生成
  `meta refresh` 跳转页到新地址——外部旧链接不会断。

### 常用命令（均在仓库根执行）

```bash
node scripts/build-performance-book.mjs        # 完整构建 + 发布 + 自检（约 10s）
cd _speed-is-not-free-src && npm run dev      # 本地预览：Astro 直接读取源 Markdown，无需切分
cd _speed-is-not-free-src && npm run build    # 可选：普通 astro 构建（不含发布级后处理/旧地址跳转页）
mkdir -p .jekyll-tmp && TMPDIR=$PWD/.jekyll-tmp bundle exec jekyll build   # 验证 Jekyll 全站构建（跑完删 .jekyll-tmp）
```

### 改文件名 / 改 slug 后

发布脚本每次都在全新的 `.build/book/` 中组装、由 Astro 直接读取源 Markdown，不需要清理任何
中间产物。本地 `npm run dev` 若在改文件名后仍报旧 slug 或侧边栏异常，删除
`_speed-is-not-free-src/.astro/` 内容层缓存再启动即可。

### 构建脚本的自检（失败即非零退出，不要绕过）

- 全站 HTML 的 `href/src` 根绝对引用逐条解析到磁盘，0 断链；
- 产物中不得有下划线开头的文件/目录（**Jekyll 会静默跳过它们**——这是硬约束，
  资源目录因此叫 `astro/` 而不是 Astro 默认的 `_astro/`）；
- Pagefind 搜索索引的每个 URL 都带 `/performance-book` 前缀且目标存在；
- 每个源 markdown 页面都已构建出页面；每个旧地址跳转页的目标页面存在。

## 编辑边界（agent 必须遵守）

1. **不要手改 `performance-book/` 里任何文件**——它是产物；改动只能来自
   `scripts/build-performance-book.mjs` 的输出。改完章节 markdown 后跑构建，
   让 diff 说话。
2. **`_speed-is-not-free-src/src/content/docs/chapters|appendix/*.md` 是已入库的写作源文件**，
   不是生成产物；要改内容直接改对应的 `.md` 文件。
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
