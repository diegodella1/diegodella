export function initializeProductsBrowser() {
  const browser = document.querySelector<HTMLElement>('[data-products-browser]');
  const search = document.querySelector<HTMLInputElement>('#product-search');
  const status = document.querySelector<HTMLElement>('#product-result-count');
  if (!browser || !search || !status) return;

  const buttons = [...browser.querySelectorAll<HTMLButtonElement>('[data-product-filter]')];
  const availabilityButtons = [...browser.querySelectorAll<HTMLButtonElement>('[data-availability-filter]')];
  const sections = [...document.querySelectorAll<HTMLElement>('#product-results > .product-category')];
  const records = sections.flatMap(section => [...section.querySelectorAll<HTMLElement>('article')].map(card => ({
    card,
    section,
    hasWebsite: card.dataset.hasWebsite === 'true',
    hasSource: card.dataset.hasSource === 'true',
    text: normalize(`${section.querySelector('h2')?.textContent} ${card.textContent}`)
  })));
  const validCategories = new Set(buttons.map(button => button.dataset.productFilter));
  const validAvailability = new Set(['all', 'live', 'source']);
  let category = 'all';
  let availability = 'all';

  function normalize(text: string) {
    return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  }

  function matchesAvailability(record: (typeof records)[number]) {
    if (availability === 'all') return true;
    if (record.section.id === 'team-work') return category === 'team-work';
    if (availability === 'live') return record.hasWebsite;
    if (availability === 'source') return record.hasSource;
    return true;
  }

  function render(updateUrl = true) {
    const words = normalize(search!.value.trim()).split(/\s+/).filter(Boolean);
    let productCount = 0;
    let caseCount = 0;
    for (const record of records) {
      const matches = (category === 'all' || record.section.id === category) &&
        matchesAvailability(record) &&
        words.every(word => record.text.includes(word));
      record.card.hidden = !matches;
      if (matches) record.section.id === 'team-work' ? caseCount++ : productCount++;
    }
    for (const section of sections) section.hidden = !records.some(record => record.section === section && !record.card.hidden);
    buttons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.productFilter === category)));
    availabilityButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.availabilityFilter === availability)));
    const total = productCount + caseCount;
    status!.textContent = total
      ? (productCount > 0
          ? `${productCount} product${productCount === 1 ? '' : 's'}${caseCount ? ` · ${caseCount} team ${caseCount === 1 ? 'project' : 'projects'}` : ''}`
          : `${caseCount} team ${caseCount === 1 ? 'project' : 'projects'}`)
      : 'No matching products';
    const empty = document.querySelector<HTMLElement>('.products-empty');
    if (empty) empty.hidden = total > 0;
    if (updateUrl) {
      const url = new URL(location.href);
      category === 'all' ? url.searchParams.delete('category') : url.searchParams.set('category', category);
      availability === 'all' ? url.searchParams.delete('availability') : url.searchParams.set('availability', availability);
      search!.value.trim() ? url.searchParams.set('q', search!.value.trim()) : url.searchParams.delete('q');
      url.hash = '';
      history.replaceState(null, '', url);
    }
  }

  function restore() {
    const url = new URL(location.href);
    const requested = url.searchParams.get('category') || 'all';
    const requestedAvailability = url.searchParams.get('availability') || 'all';
    category = validCategories.has(requested) ? requested : 'all';
    availability = validAvailability.has(requestedAvailability) ? requestedAvailability : 'all';
    search!.value = url.searchParams.get('q') || '';
    revealFragment(false);
  }

  function revealFragment(scroll = true) {
    let fragment = '';
    try { fragment = decodeURIComponent(location.hash.slice(1)); } catch { /* Ignore malformed incoming fragments. */ }
    const target = fragment ? document.getElementById(fragment) : null;
    const section = target?.closest<HTMLElement>('.product-category');
    if (section) {
      category = section.id;
      availability = 'all';
      search!.value = '';
    }
    render(false);
    if (scroll && section) target?.scrollIntoView({ behavior: 'instant', block: 'start' });
  }

  buttons.forEach(button => button.addEventListener('click', () => {
    category = button.dataset.productFilter || 'all';
    if (category === 'team-work') availability = 'all';
    render();
  }));
  availabilityButtons.forEach(button => button.addEventListener('click', () => {
    availability = button.dataset.availabilityFilter || 'all';
    if (availability !== 'all' && category === 'team-work') category = 'all';
    render();
  }));
  search.addEventListener('input', () => render());
  document.querySelectorAll<HTMLButtonElement>('[data-reset-products]').forEach(button => button.addEventListener('click', () => {
    category = 'all';
    availability = 'all';
    search.value = '';
    render();
    if (button.closest('.products-empty')) search.focus();
  }));
  window.addEventListener('popstate', restore);
  window.addEventListener('hashchange', () => revealFragment());
  browser.querySelectorAll<HTMLElement>('[data-filter-control]').forEach(control => control.hidden = false);
  const fallback = browser.querySelector<HTMLElement>('[data-filter-fallback]');
  if (fallback) fallback.hidden = true;
  restore();
}
