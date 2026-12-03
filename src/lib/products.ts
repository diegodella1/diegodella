import catalog from '../data/products.json';

export type Product = (typeof catalog.products)[number];
export type StatusTone = 'live' | 'access' | 'open' | 'lab' | 'paused';

const STATUS_RANK: Record<string, number> = {
  'Public product': 0,
  'Demo available': 1,
  'Product site': 2,
  'Private beta': 3,
  'Operator-led access': 4,
  'Access by inquiry': 5,
  'Source available': 6,
  'MVP': 7,
  'Preproduction': 8,
  'Pilot': 9,
  'Research prototype': 10,
  'Private prototype': 11,
  'Prototype': 12,
  'Experimental': 13,
  'Paused': 14,
};

export function statusTone(status: string): StatusTone {
  if (['Public product', 'Demo available', 'Product site'].includes(status)) return 'live';
  if (['Private beta', 'Operator-led access', 'Access by inquiry'].includes(status)) return 'access';
  if (['Source available', 'MVP'].includes(status)) return 'open';
  if (status === 'Paused') return 'paused';
  return 'lab';
}

export const categories = catalog.categories;
export const products = categories.flatMap(category => catalog.products
  .filter(product => product.category === category.id)
  .sort((a, b) => (STATUS_RANK[a.status] ?? 99) - (STATUS_RANK[b.status] ?? 99) || a.name.localeCompare(b.name, 'en')));
export const cases = catalog.cases;
export const featuredProducts = ['agentnews', 'xposter', 'digsign', 'liveoverlay']
  .map(id => products.find(product => product.id === id)!);
export const liveProductCount = products.filter(product => Boolean(product.website) && product.status !== 'Paused').length;
export const sourceProductCount = products.filter(product => Boolean(product.source)).length;

export function productsMarkdown() {
  return categories.map(category => `## ${category.name}\n\n${category.description}\n\n` +
    products.filter(product => product.category === category.id).map(product => [
      `### ${product.name}`, product.description,
      `**For:** ${product.audience}`, `**Problem:** ${product.problem}`,
      `**Commercial applications:** ${product.commercial}`, `**Availability:** ${product.status}`,
      ...(product.website ? [`[Visit product](${product.website})`] : []),
      ...(product.source ? [`[View source](${product.source})`] : []),
      `[Discuss an application](https://diegodella.ar/contact.html)`
    ].join('\n\n')).join('\n\n')).join('\n\n') + '\n\n## Selected client & team work\n\n' +
    cases.map(item => `### ${item.name}\n\n${item.description}\n\n${item.role}\n\n**Applications:** ${item.commercial}\n\n[${item.label}](${new URL(item.url, 'https://diegodella.ar/').href})`).join('\n\n');
}

export function featuredProductsMarkdown() {
  return featuredProducts.map(product => `- [${product.name}](${product.website}): ${product.description}`).join('\n') +
    '\n\n[Explore all products and commercial applications](https://diegodella.ar/products.html).';
}
