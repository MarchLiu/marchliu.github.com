import { defineCollection } from 'astro:content';
import { z } from 'astro/zod';
import { docsLoader } from '@astrojs/starlight/loaders';
import { docsSchema } from '@astrojs/starlight/schema';

export const collections = {
	docs: defineCollection({
		loader: docsLoader(),
		// `legacySlug` is read by scripts/build-performance-book.mjs to emit
		// meta-refresh redirect pages for old URLs. It is not rendered.
		schema: docsSchema({
			extend: z.object({
				legacySlug: z.string().nullable().optional(),
			}),
		}),
	}),
};
