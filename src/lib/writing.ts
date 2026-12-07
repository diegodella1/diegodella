import { getCollection, type CollectionEntry } from 'astro:content';

export interface SeriesMeta {
  id: 'narrative-first' | 'after-you-post';
  name: string;
  description: string;
  slugs: string[];
}

export const WRITING_SERIES: SeriesMeta[] = [
  {
    id: 'narrative-first',
    name: 'Narrative-First',
    description: 'Six papers on defining the product, the message, coherence, scale, launch, and the moment of decision.',
    slugs: ['paper-01', 'paper-02', 'paper-03', 'paper-04', 'paper-05', 'paper-06'],
  },
  {
    id: 'after-you-post',
    name: 'After You Post',
    description: 'Six essays on AI-mediated discovery, filters, proxy identity, trust collapse, and origin gravity.',
    slugs: [
      'the-last-human-impression',
      'the-empty-room',
      'the-proxy-self',
      'writing-for-the-filter',
      'the-trust-collapse',
      'origin-gravity',
    ],
  },
];

export const CORE_FRAMEWORKS = ['thesis', 'occlusion-bias', 'zmox'];

export function estimateReadingMinutes(body: string | undefined): number {
  if (!body) return 4;
  const plain = body
    .replace(/import\s+[\s\S]*?from\s+['"][^'"]+['"];?/g, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const words = plain ? plain.split(' ').length : 0;
  return Math.max(2, Math.round(words / 225));
}

export function getSeriesPosition(slug: string) {
  for (const series of WRITING_SERIES) {
    const index = series.slugs.indexOf(slug);
    if (index !== -1) {
      return {
        series,
        index,
        position: index + 1,
        total: series.slugs.length,
        prevSlug: index > 0 ? series.slugs[index - 1] : null,
        nextSlug: index < series.slugs.length - 1 ? series.slugs[index + 1] : null,
      };
    }
  }
  return null;
}

export interface EnrichedArticle {
  slug: string;
  href: string;
  title: string;
  description: string;
  datePublished: string;
  dateModified: string;
  readingMinutes: number;
  label: string;
  topics: string;
  group: number;
  order: number;
  series: ReturnType<typeof getSeriesPosition>;
}

let cachedArticles: Promise<EnrichedArticle[]> | null = null;

export function getAllWriting(): Promise<EnrichedArticle[]> {
  if (!cachedArticles) {
    cachedArticles = (async () => {
      const entries = await getCollection('writing');
      return entries
        .map((entry: CollectionEntry<'writing'>) => {
          const slug = entry.id;
          const series = getSeriesPosition(slug);
          const defaultLabel = series
            ? `${series.series.name} · ${String(series.position).padStart(2, '0')}/${String(series.total).padStart(2, '0')}`
            : 'Essay';
          return {
            slug,
            href: `${slug}.html`,
            title: entry.data.title,
            description: entry.data.description,
            datePublished: entry.data.datePublished,
            dateModified: entry.data.dateModified,
            readingMinutes: estimateReadingMinutes(entry.body),
            label: entry.data.listing?.label ?? defaultLabel,
            topics: entry.data.listing?.topics ?? 'ai-trust operating-systems',
            group: entry.data.listing?.group ?? 2,
            order: entry.data.listing?.order ?? entry.data.order ?? 99,
            series,
          };
        })
        .sort((a, b) => a.group - b.group || a.order - b.order || a.slug.localeCompare(b.slug));
    })();
  }
  return cachedArticles;
}

export async function getArticleContext(slug: string) {
  const all = await getAllWriting();
  const bySlug = new Map(all.map(item => [item.slug, item]));
  const current = bySlug.get(slug);
  if (!current) return null;

  const seriesPos = current.series;
  const prev = seriesPos?.prevSlug ? bySlug.get(seriesPos.prevSlug) ?? null : null;
  const next = seriesPos?.nextSlug ? bySlug.get(seriesPos.nextSlug) ?? null : null;

  // Build 2 curated related articles (avoiding current, prev, next)
  const exclude = new Set([slug, prev?.slug, next?.slug].filter(Boolean));
  const currentTopics = new Set(current.topics.split(/\s+/).filter(Boolean));
  const related = all
    .filter(item => !exclude.has(item.slug))
    .map(item => {
      const shared = item.topics.split(/\s+/).filter(t => currentTopics.has(t)).length;
      const sameGroup = item.group === current.group ? 1 : 0;
      const isCore = CORE_FRAMEWORKS.includes(item.slug) ? 0.5 : 0;
      return { item, score: shared * 2 + sameGroup + isCore };
    })
    .sort((a, b) => b.score - a.score || a.item.order - b.item.order)
    .slice(0, 2)
    .map(entry => entry.item);

  return { current, prev, next, related };
}
