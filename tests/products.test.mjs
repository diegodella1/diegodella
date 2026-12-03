import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { elements, attribute, textContent } from './html.mjs';

const catalog = JSON.parse(fs.readFileSync('src/data/products.json', 'utf8'));
const html = fs.readFileSync('dist/products.html', 'utf8');
const markdown = fs.readFileSync('dist/products.md', 'utf8');
const nodes = elements(html);

test('catalog renders every product with unique anchors, category and commercial context', () => {
  const ids = catalog.products.map(product => product.id);
  assert.equal(new Set(ids).size, ids.length);
  const cards = nodes.filter(node => attribute(node, 'class') === 'product-card');
  assert.equal(cards.length, ids.length);
  for (const product of catalog.products) {
    assert.ok(catalog.categories.some(category => category.id === product.category));
    const card = cards.find(node => attribute(node, 'id') === product.id);
    for (const field of ['name', 'description', 'audience', 'problem', 'commercial', 'status']) {
      assert.ok(product[field]?.trim(), `${product.id}: ${field}`);
      assert.ok(textContent(card).includes(product[field]), `${product.id}: HTML ${field}`);
      assert.ok(markdown.includes(product[field]), `${product.id}: Markdown ${field}`);
    }
    for (const url of [product.website, product.source].filter(Boolean)) {
      assert.equal(new URL(url).protocol, 'https:');
      assert.ok(html.includes(url));
      assert.ok(markdown.includes(url));
    }
  }
  const originalProducts = ['AgentNews', 'PRICEB.TC', 'La Viste', 'F1 Race Monitor', 'Pitwall', 'SIGNAL', 'XPoster', 'Referí', 'LiveOverlay', 'Renamer', 'Life Match Argentina', 'DigSign', 'Intelligenz', 'DecisionOS', 'Broadcast Control Room', 'telePRO', 'PolyBot BTC', 'El Presidente'];
  for (const name of originalProducts) assert.ok(catalog.products.some(product => product.name === name), name);
  for (const removed of ['Posta Stream', 'SOL Argentina', 'posta.stream', 'sol.diegodella.ar']) {
    assert.ok(!html.includes(removed), `removed case still in HTML: ${removed}`);
    assert.ok(!markdown.includes(removed), `removed case still in Markdown: ${removed}`);
  }
  for (const item of catalog.cases) {
    const caseNode = nodes.find(node => attribute(node, 'id') === item.id);
    assert.ok(caseNode, `case node missing in HTML: ${item.id}`);
    assert.ok(textContent(caseNode).includes(item.name), `case missing in HTML: ${item.id}`);
    assert.ok(markdown.includes(item.name), `case missing in Markdown: ${item.id}`);
  }
});

test('About highlights four products and preserves its incoming product anchor', () => {
  const about = elements(fs.readFileSync('dist/about.html', 'utf8'));
  const section = about.find(node => attribute(node, 'id') === 'products');
  const content = textContent(section);
  for (const name of ['AgentNews', 'XPoster', 'DigSign', 'LiveOverlay']) assert.ok(content.includes(name));
  assert.ok(!content.includes('PolyBot BTC'));
  assert.ok(about.some(node => attribute(node, 'href') === 'products.html'));
  assert.ok(fs.readFileSync('dist/about.md', 'utf8').includes('https://diegodella.ar/products.html'));
});

test('catalog discovery is coherent and private research stays out of public artifacts', () => {
  const schema = nodes.filter(node => node.tagName === 'script' && attribute(node, 'type') === 'application/ld+json')
    .flatMap(node => JSON.parse(node.childNodes[0].value)['@graph'] || []);
  const collection = schema.find(node => node['@type'] === 'CollectionPage');
  assert.equal(collection.mainEntity.numberOfItems, catalog.products.length);
  assert.equal(collection.mainEntity.itemListElement.length, catalog.products.length);
  for (const item of collection.mainEntity.itemListElement) assert.ok(nodes.some(node => attribute(node, 'id') === new URL(item.url).hash.slice(1)));
  for (const file of ['sitemap.xml', 'llms.txt']) assert.ok(fs.readFileSync(`dist/${file}`, 'utf8').includes('https://diegodella.ar/products.html'));
  assert.ok(!fs.existsSync('dist/.editorial'));
  for (const privateRepo of ['agentnews', 'xposter', 'canci', 'audience', 'pitwall', 'liveoverlay', 'agenda-radar', 'backgroundclima', 'pstream', 'sol-argentina', 'fastair', 'newsairtv', 'rtvwebsite-v2', 'roxomtv-site-widgets-2']) {
    assert.ok(!html.includes(`github.com/diegodella1/${privateRepo}`));
    assert.ok(!markdown.includes(`github.com/diegodella1/${privateRepo}`));
  }
  for (const source of [html, markdown]) assert.doesNotMatch(source, /ADMIN_SECRET|initial-admin\.json|DemoDesk1234|127\.0\.0\.1|\.env\.production/);
});
