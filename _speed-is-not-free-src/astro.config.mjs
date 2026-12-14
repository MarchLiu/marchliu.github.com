// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import fs from 'node:fs';

// The sidebar is generated from book.urls.json — the single source of truth for
// page order, titles and slugs (maintained by scripts/split-book.mjs). Adding a
// chapter no longer requires editing this file. Group order = table order:
// chapters in table order, then appendices in table order.
// NOTE: the build pipeline copies this file to .build/book/astro.config.base.mjs
// and book.urls.json next to it, so the relative URL below resolves in both
// the source tree and the scratch build project.
const urlsTable = JSON.parse(
	fs.readFileSync(new URL('./book.urls.json', import.meta.url), 'utf8')
);

const chapterItems = urlsTable.sections
	.filter((entry) => entry.slug.startsWith('chapters/'))
	.map((entry) => ({ label: entry.title, slug: entry.slug }));
const appendixItems = urlsTable.sections
	.filter((entry) => entry.slug.startsWith('appendix/'))
	.map((entry) => ({ label: entry.title, slug: entry.slug }));

// https://astro.build/config
export default defineConfig({
	// 与生产部署一致：本地 dev 也挂在 /performance-book/ 下，
	// 这样 book.md / index.mdx 里的根绝对链接在 dev 和线上都成立。
	site: 'https://marchliu.github.io',
	base: '/performance-book',
	integrations: [
		starlight({
			title: '性能与代价',
			defaultLocale: 'zh-CN',
			locales: {
				root: {
					label: '简体中文',
					lang: 'zh-CN',
				},
			},
			social: {
				github: 'https://github.com/MarchLiu/seat-distribution',
			},
			head: [
				{
					tag: 'script',
					attrs: {
						type: 'module',
						src: 'https://static.cloudflareinsights.com/beacon.min.js',
						'data-cf-beacon': '{"token": "ad84d226d5b649978f070bb5ef7e1b70"}',
					},
				},
			],
			sidebar: [
				{
					label: '章节',
					items: chapterItems,
				},
				{
					label: '附录',
					items: appendixItems,
				},
			],
		}),
	],
});
