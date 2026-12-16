/**
 * Content collections: blog posts are Markdown files under src/content/blog,
 * loaded with the glob loader and validated against the frontmatter schema.
 */
import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const blog = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/blog' }),
  schema: z.object({
    title: z.string(),
    date: z.string(),
    description: z.string(),
    tags: z.array(z.string()).default([]),
    ogImage: z.string().default('/og-default.png'),
  }),
});

export const collections = { blog };
