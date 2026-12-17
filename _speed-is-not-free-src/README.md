# 《性能与代价》

《Speed is Not Free：一次抢座系统的性能调优实践》的文档站点，基于 [Astro](https://astro.build/) + [Starlight](https://starlight.astro.build/) 构建。

## 如何写这本书

**书稿是 `src/content/docs/` 下的 Markdown 源文件目录，Astro/Starlight 直接读取它们构建。**
12 章正文在 `src/content/docs/chapters/`，8 篇附录在 `src/content/docs/appendix/`，
每章一个 `.md` 文件；不再需要任何「切分」步骤，也没有 `book.md` 或独立的 slug 映射表。

- **文件名就是 URL**：`chapters/01-the-exercise.md` 对应
  `/performance-book/chapters/01-the-exercise/`，`appendix/a-web-framework-bare-performance.md`
  对应 `/performance-book/appendix/a-web-framework-bare-performance/`。
- **每页 frontmatter**：`title`（必填）、`description`（可选，用于摘要/SEO）、
  `legacySlug`（可选，旧 URL，见下）。正文写在 frontmatter 之后；**不要在正文里再写一级
  标题**（页面标题由 `title` 提供），`##` 及更深是页内小节。
- **改标题不改 URL**：只改 frontmatter 的 `title`，文件名不动，URL 就不变。
- **新增章节**：在 `chapters/` 或 `appendix/` 下新建 `.md` 文件（文件名即 slug，建议延续
  `13-...` / `i-...` 这样的编号或字母前缀），填好 frontmatter 和正文即可。侧边栏自动出现，
  不需要改 `astro.config.mjs`，也不需要改任何映射表。
- **改 URL / 旧地址跳转**：重命名文件（或改到新 slug），并在 frontmatter 里写
  `legacySlug: "chapters/旧文件名"`；发布构建会在 `performance-book/<legacySlug>/` 生成
  `meta refresh` 跳转页指向新地址。每个页面只有一个 `legacySlug`。
- **删除章节**：删除对应 `.md` 文件即可。若该旧地址仍被外部引用，需要改由接替页面在
  frontmatter 中声明 `legacySlug`（跳转目标必须是仍然存在的页面）。
- **顺序**：侧边栏每个组内按文件 slug 字典序排列（`01`…`12`、`a`…`h` 即阅读顺序）；
  新增章节继续按编号/字母前缀命名即可。
- **封面**不在章节目录里：它是独立的 `src/content/docs/index.mdx`（splash 模板 + Card 组件）。
- **插图**放 `public/figures/`（建议按章分目录，如 `figures/ch01/`），正文引用**一律写带前缀
  的完整路径**：`![说明](/performance-book/figures/ch01/fig-01.png)`。原因：`site`/`base`
  已写进 `astro.config.mjs`，dev 与线上都把站点挂在 `/performance-book/` 下，章节 markdown /
  `index.mdx` 里的根绝对链接两端通用。

### URL、旧地址跳转与侧边栏

- **侧边栏自动生成**：`astro.config.mjs` 使用 Starlight 的 `autogenerate` 从
  `chapters/`、`appendix/` 两个目录生成「章节」「附录」两组导航，**新增章节不再需要改
  `astro.config.mjs`**。
- **旧地址自动跳转**：`scripts/build-performance-book.mjs` 读取每个章节文件 frontmatter 中的
  `legacySlug`，在 `performance-book/<legacySlug>/` 生成带 `noindex` 的 `meta refresh` 跳转页。
  `src/content.config.ts` 为 docs collection 扩展了 `legacySlug` 字段（只给构建脚本读，页面不渲染）。
- 若改文件名后本地 `npm run dev` 仍报旧 slug 或侧边栏异常，删除本目录下的 `.astro/`
  内容层缓存再启动即可（发布构建每次都在全新的 `.build/book/` 中组装，不受本地缓存影响）。

## 本地预览

```bash
# 在本目录（_speed-is-not-free-src/）内：
npm run dev       # 直接启动开发服务；Astro 直接读取 src/content/docs 下的 Markdown，无需先切割
npm run build     # 可选：直接跑 astro build 验证页面（产物在 dist/）
```

预览地址是 <http://localhost:4321/performance-book/>（注意带 `/performance-book`
前缀）。`npm run build` / `npm run preview` 只做普通 Astro 构建：不含发布流程的根绝对链接
重写、Pagefind 前缀处理与旧地址跳转页；正式发布请用下节脚本。

## 发布

```bash
# 在仓库根目录：重新构建并发布到 performance-book/
node scripts/build-performance-book.mjs
```

发布脚本内部直接用 Astro 构建上述源 Markdown（不再切分），随后完成链接前缀处理、Pagefind
前缀处理、发布到 `performance-book/`、生成 `legacySlug` 跳转页与完整自检。
