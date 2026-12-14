# 《性能与代价》

《Speed is Not Free：一次抢座系统的性能调优实践》的文档站点，基于 [Astro](https://astro.build/) + [Starlight](https://starlight.astro.build/) 构建。

## 如何写这本书

**只编辑一份文件：`book.md`。** 整本书（12 章正文 + 8 篇附录）都在这一份
markdown 里，不需要碰任何其它文件：

- 用 `# `（一级标题）开始一个新页面——不写任何分页标记，页面顺序就是章节在
  `book.md` 中出现的顺序；
- `##` 及更深层级是页内小节，不会分页；代码围栏（```）里的 `#` 行是正文，
  也不会分页；
- **改标题不会改 URL**：每个页面对应的 slug 记录在自动维护的
  `book.urls.json` 里。切分器先按标题精确匹配，匹配不上时按出现顺序继承
  同一位置的 slug——所以给章节改名是安全的，外部已引用的链接不会失效；
- **新增章节**直接在 `book.md` 里加一段 `# 标题` 即可，切分器会自动分配
  slug（`第N章` → `chapters/<N>`，`附录X` → `appendix/<x>`）并写入
  `book.urls.json`；不喜欢自动 slug 的话可以手动改表里的 `slug` 字段；
- **删除章节**直接把对应段落从 `book.md` 删掉，表条目和生成文件会自动清理；
- 封面不在 `book.md` 里：封面仍是独立的 `src/content/docs/index.mdx`。

### URL 编号、旧地址跳转与侧边栏

- **URL 带序号**：章节 slug 形如 `chapters/01-the-exercise`（两位章号前缀），
  附录形如 `appendix/a-gateway-server`（小写字母前缀）——顺序即阅读顺序；
- **旧地址自动跳转**：表里 `legacySlug` 非空的条目，构建时会在
  `performance-book/<legacySlug>/` 生成 `meta refresh` 跳转页指向新地址，
  已被外部引用的旧链接不会失效（跳转页带 `noindex`，不参与搜索索引）；
- **侧边栏自动生成**：`astro.config.mjs` 启动时读取 `book.urls.json` 生成
  「章节」「附录」两组导航，**新增章节不再需要改 astro.config.mjs**；
  侧边栏分组顺序 = 条目在 `book.urls.json` 中的顺序；
- 改了表里的 slug 之后需要先刷新中间产物再构建（删掉旧的生成目录与
  `.astro` 缓存再跑切分器），否则 astro 会报 sidebar slug 不存在——
  详见仓库根 `AGENTS.md`。

`src/content/docs/chapters/` 与 `src/content/docs/appendix/` 是**生成产物**
（已 git-ignore，不要手动编辑）：每次跑切分器都会从 `book.md` 重新生成。

## 本地预览

```bash
# 在本目录（_speed-is-not-free-src/）内：
npm run split     # 从 book.md 生成页面（等价于仓库根的 node scripts/split-book.mjs）
npm run dev       # 启动开发服务；改完 book.md 再跑一次 split 即可热更新
```

预览地址是 <http://localhost:4321/performance-book/>（注意带 `/performance-book`
前缀——源配置里 `base` 与生产一致，book.md / index.mdx 里的根绝对链接
dev 和线上通用，插图同理）。

也可以在仓库根目录直接 `node scripts/split-book.mjs`，效果相同。

## 发布

```bash
# 在仓库根目录：重新构建并发布到 performance-book/
node scripts/build-performance-book.mjs
```

构建脚本内部也会自动先跑切分器，所以发布前不需要手动 split。
`npm run build` / `npm run preview`（在本目录内）仍然可用，但它们用的是
当前 `src/content/docs/` 里的生成物——先跑切分器再使用。
