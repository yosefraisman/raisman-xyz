import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

const posts = defineCollection({
  loader: glob({
    pattern: '*/index.md',
    base: './src/content/posts',
    generateId: ({ entry }) => entry.replace('/index.md', ''),
  }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    date: z.coerce.date(),
    category: z.enum(['art', 'blog', 'project']),
  }),
});

const chords = defineCollection({
  loader: glob({
    pattern: '*/index.md',
    base: './src/content/chords',
    generateId: ({ entry }) => entry.replace('/index.md', ''),
  }),
  schema: z.object({
    title: z.string(),
      description: z.string().optional(),
    date: z.coerce.date(),
    artist: z.string(),
  }),
});

const apps = defineCollection({
  loader: glob({
    pattern: '*/index.md',
    base: './src/content/apps',
    generateId: ({ entry }) => entry.replace('/index.md', ''),
  }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    emoji: z.string(),
    date: z.coerce.date(),
    externalUrl: z.string().url().optional(),
  }),
});

export const collections = { posts, chords, apps };
