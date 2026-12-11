// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';

// https://astro.build/config
export default defineConfig({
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
			sidebar: [
				{
					label: '章节',
					items: [
						{ label: '第1章 问题与作业', slug: 'chapters/the-exercise' },
						{ label: '第2章 从朴素实现开始', slug: 'chapters/naive-implementation' },
						{ label: '第3章 动静分离与缓存', slug: 'chapters/static-separation-and-cache' },
						{ label: '第4章 变通和妥协', slug: 'chapters/workarounds-and-compromises' },
						{ label: '第5章 并发、并行与操作系统的限制', slug: 'chapters/concurrency-and-os-limits' },
						{ label: '第6章 时间魔法', slug: 'chapters/time-magic' },
						{ label: '第7章 预计算', slug: 'chapters/precompute' },
						{ label: '第8章 数值魔法', slug: 'chapters/numerical-magic' },
						{ label: '第9章 Speed is not free', slug: 'chapters/speed-is-not-free' },
						{ label: '第10章 Cost and Rewards', slug: 'chapters/cost-and-rewards' },
						{ label: '第11章 性能调优的目标和基本策略', slug: 'chapters/tuning-methodology' },
					],
				},
				{
					label: '附录',
					items: [
						{ label: '附录A Web 框架裸性能（权威合并版）', slug: 'appendix/web-framework-bare-performance' },
						{ label: '附录B 什么是网关服务器', slug: 'appendix/gateway-server' },
						{ label: '附录C 算术编码和信息压缩', slug: 'appendix/arithmetic-coding' },
						{ label: '附录D 什么是背推（pushback）', slug: 'appendix/backpressure' },
						{ label: '附录E 什么是 lua', slug: 'appendix/lua' },
						{ label: '附录F 什么是 CDN', slug: 'appendix/cdn' },
						{ label: '附录G 常见的 HTTP 状态码', slug: 'appendix/http-status-codes' },
						{ label: '附录H 飞龙的返场时间', slug: 'appendix/fan-feilong-zig' },
					],
				},
			],
		}),
	],
});
