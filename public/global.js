(() => {
  'use strict';

  const THEME_KEY = 'dd-theme';
  const CONTACT_ENDPOINT = '/api/v1/contact';

  // 1. Theme toggle (Obsidian dark default, optional Warm Paper light reading mode)
  function getTheme() {
    return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
  }

  function applyTheme(theme, persist = false) {
    const resolved = theme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', resolved);
    if (persist) {
      try { localStorage.setItem(THEME_KEY, resolved); } catch {}
    }
    const meta = document.getElementById('themeColor');
    if (meta) meta.setAttribute('content', resolved === 'light' ? '#f7f5f0' : '#0a0a0d');
    const toggle = document.getElementById('themeToggle');
    if (toggle) {
      const isLight = resolved === 'light';
      toggle.setAttribute('aria-pressed', String(isLight));
      toggle.setAttribute('aria-label', isLight ? 'Switch to dark mode' : 'Switch to light reading mode');
    }
  }

  function initTheme() {
    applyTheme(getTheme(), false);
    const toggle = document.getElementById('themeToggle');
    if (toggle) {
      toggle.addEventListener('click', () => {
        applyTheme(getTheme() === 'light' ? 'dark' : 'light', true);
      });
    }
  }

  // 2. Mobile navigation drawer with focus trap and Escape handling
  function initNav() {
    const toggle = document.getElementById('navToggle');
    const links = document.getElementById('navLinks');
    if (!toggle || !links) return;

    function setOpen(open) {
      links.classList.toggle('open', open);
      toggle.setAttribute('aria-expanded', String(open));
      if (open) {
        const firstLink = links.querySelector('a');
        if (firstLink) firstLink.focus();
      }
    }

    toggle.addEventListener('click', () => {
      setOpen(!links.classList.contains('open'));
    });

    document.addEventListener('keydown', (event) => {
      if (!links.classList.contains('open')) return;
      if (event.key === 'Escape') {
        setOpen(false);
        toggle.focus();
        return;
      }
      if (event.key === 'Tab') {
        const focusables = [toggle, ...links.querySelectorAll('a, button')];
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    });

    document.addEventListener('click', (event) => {
      if (!links.classList.contains('open')) return;
      if (!links.contains(event.target) && !toggle.contains(event.target)) {
        setOpen(false);
      }
    });
  }

  // 3. Writing hub: instant search + topic filter with live status updates
  function initEssayFilter() {
    const buttons = [...document.querySelectorAll('button[data-essay-filter]')];
    const searchInput = document.getElementById('essaySearch');
    const groups = [...document.querySelectorAll('[data-essay-group]')];
    const status = document.querySelector('.library-filter-status');
    if (!buttons.length && !searchInput) return;

    let activeTopic = 'all';

    function update() {
      const query = (searchInput?.value || '').trim().toLowerCase();
      let visibleCount = 0;

      for (const group of groups) {
        const items = [...group.querySelectorAll('a[data-topics]')];
        let groupVisible = 0;
        for (const item of items) {
          const topics = (item.getAttribute('data-topics') || '').split(/\s+/);
          const haystack = item.getAttribute('data-search') || item.textContent.toLowerCase();
          const matchesTopic = activeTopic === 'all' || topics.includes(activeTopic);
          const matchesQuery = !query || haystack.includes(query);
          const show = matchesTopic && matchesQuery;
          item.hidden = !show;
          if (show) {
            groupVisible += 1;
            visibleCount += 1;
          }
        }
        group.hidden = items.length > 0 && groupVisible === 0;
      }

      if (status) {
        if (visibleCount === 0) {
          status.textContent = 'No matching essays found. Try clearing the search or choosing All.';
        } else if (activeTopic === 'all' && !query) {
          status.textContent = `Showing all ${visibleCount} entries.`;
        } else {
          status.textContent = `Showing ${visibleCount} matching ${visibleCount === 1 ? 'entry' : 'entries'}.`;
        }
      }
    }

    for (const button of buttons) {
      button.addEventListener('click', () => {
        activeTopic = button.getAttribute('data-essay-filter') || 'all';
        for (const other of buttons) {
          other.setAttribute('aria-pressed', String(other === button));
        }
        update();
      });
    }

    if (searchInput) {
      searchInput.addEventListener('input', update);
    }
  }

  // 4. Shared contact submission helper (used by both native dialog modal and inline Contact form)
  async function submitContactForm(form, statusEl, mode) {
    const name = (form.querySelector('[name="name"]')?.value || '').trim();
    const email = (form.querySelector('[name="email"]')?.value || '').trim();
    const message = (form.querySelector('[name="message"]')?.value || '').trim();
    const submitBtn = form.querySelector('button[type="submit"]');

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      if (statusEl) statusEl.textContent = 'Please enter a valid email address.';
      form.querySelector('[name="email"]')?.setAttribute('aria-invalid', 'true');
      form.querySelector('[name="email"]')?.focus();
      return false;
    }
    form.querySelector('[name="email"]')?.removeAttribute('aria-invalid');

    if (mode !== 'updates' && message.length < 10) {
      if (statusEl) statusEl.textContent = 'Please include a short note (at least 10 characters) so I know how to help.';
      form.querySelector('[name="message"]')?.setAttribute('aria-invalid', 'true');
      form.querySelector('[name="message"]')?.focus();
      return false;
    }
    form.querySelector('[name="message"]')?.removeAttribute('aria-invalid');

    if (submitBtn) submitBtn.disabled = true;
    if (statusEl) statusEl.textContent = 'Sending…';

    try {
      const response = await fetch(CONTACT_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          'Idempotency-Key': `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
        },
        body: JSON.stringify({
          name: name || 'Reader',
          email,
          message: message || 'Occasional writing updates request.',
          mode: mode || 'conversation',
          source: window.location.pathname,
        }),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      if (statusEl) statusEl.textContent = 'Message sent. I read every note directly and usually reply within 2–3 business days.';
      form.reset();
      return true;
    } catch {
      if (statusEl) statusEl.textContent = 'Could not reach the delivery service. You can email dellagostino@gmail.com directly.';
      return false;
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  }

  // 5. Native <dialog class="contact-modal"> + inline contact form
  function initContact() {
    const inlineForm = document.getElementById('inlineContactForm');
    if (inlineForm) {
      const status = document.getElementById('inlineContactStatus');
      inlineForm.addEventListener('submit', (event) => {
        event.preventDefault();
        submitContactForm(inlineForm, status, 'conversation');
      });
    }

    let dialog = document.getElementById('contactModal');
    let currentMode = 'conversation';

    function ensureDialog() {
      if (dialog) return dialog;
      const wrapper = document.createElement('div');
      wrapper.innerHTML = `<dialog class="contact-modal" id="contactModal" aria-labelledby="contactModalTitle">
        <div class="contact-modal-head">
          <h2 class="contact-modal-title" id="contactModalTitle">Start a conversation</h2>
          <button type="button" class="contact-modal-close" aria-label="Close contact dialog">×</button>
        </div>
        <p class="contact-modal-intro" id="contactModalIntro">Tell me what you are building, what is stuck, and what you want to move. I reply within 2–3 business days.</p>
        <form id="contactModalForm" novalidate>
          <label class="contact-modal-field"><span>Name</span><input type="text" name="name" autocomplete="name" placeholder="Your name" /></label>
          <label class="contact-modal-field"><span>Email</span><input type="email" name="email" required autocomplete="email" placeholder="you@company.com" /></label>
          <label class="contact-modal-field" id="contactModalMessageWrap"><span>What are you working on?</span><textarea name="message" rows="4" placeholder="Context, problem, timeline…"></textarea></label>
          <p class="contact-modal-status" id="contactModalStatus" role="status" aria-live="polite"></p>
          <div class="contact-modal-actions">
            <button type="submit" class="contact-modal-submit">Send message</button>
            <button type="button" class="contact-modal-secondary">Cancel</button>
          </div>
        </form>
      </dialog>`;
      dialog = wrapper.firstElementChild;
      document.body.appendChild(dialog);

      const close = () => dialog.close();
      dialog.querySelector('.contact-modal-close')?.addEventListener('click', close);
      dialog.querySelector('.contact-modal-secondary')?.addEventListener('click', close);
      dialog.addEventListener('click', (event) => {
        if (event.target === dialog) close();
      });

      const form = dialog.querySelector('#contactModalForm');
      const status = dialog.querySelector('#contactModalStatus');
      form?.addEventListener('submit', async (event) => {
        event.preventDefault();
        const ok = await submitContactForm(form, status, currentMode);
        dialog.setAttribute('data-state', ok ? 'success' : 'error');
      });

      return dialog;
    }

    document.addEventListener('click', (event) => {
      const trigger = event.target.closest?.('[data-open-contact]');
      if (!trigger) return;
      // On contact.html itself, scroll straight to the inline form instead of opening a redundant modal
      if (inlineForm) {
        event.preventDefault();
        inlineForm.scrollIntoView({ behavior: 'smooth', block: 'center' });
        inlineForm.querySelector('input')?.focus();
        return;
      }
      event.preventDefault();
      currentMode = trigger.getAttribute('data-contact-mode') || 'conversation';
      const modal = ensureDialog();
      const title = modal.querySelector('#contactModalTitle');
      const intro = modal.querySelector('#contactModalIntro');
      const msgWrap = modal.querySelector('#contactModalMessageWrap');
      const status = modal.querySelector('#contactModalStatus');
      if (status) status.textContent = '';
      modal.removeAttribute('data-state');
      if (currentMode === 'updates') {
        if (title) title.textContent = 'Request occasional updates';
        if (intro) intro.textContent = 'Low-frequency notes when a major new essay, framework, or project ships.';
        if (msgWrap) msgWrap.hidden = true;
      } else {
        if (title) title.textContent = 'Start a conversation';
        if (intro) intro.textContent = 'Tell me what you are building, what is stuck, and what you want to move. English or Spanish.';
        if (msgWrap) msgWrap.hidden = false;
      }
      modal.showModal();
    });
  }

  // 6. Lightweight reading progress bar
  function initProgressBar() {
    const bar = document.getElementById('pbar');
    if (!bar) return;
    let ticking = false;
    function update() {
      ticking = false;
      const doc = document.documentElement;
      const max = doc.scrollHeight - window.innerHeight;
      const pct = max > 0 ? Math.min(100, Math.max(0, (window.scrollY / max) * 100)) : 0;
      bar.style.width = `${pct}%`;
    }
    window.addEventListener('scroll', () => {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(update);
      }
    }, { passive: true });
    update();
  }

  // 7. WebMCP modelContext tool registration
  function initWebMcp() {
    const mc = document.modelContext || navigator.modelContext;
    if (!mc || typeof mc.registerTool !== 'function') return;
    try {
      mc.registerTool({
        name: 'get_site_overview',
        description: 'Return canonical URLs for Diego Dell\'Agostino thesis, writing, work, products, consulting, and contact.',
        inputSchema: { type: 'object', properties: {} },
        execute: async () => ({
          routes: ['/thesis.html', '/essays.html', '/work.html', '/work-posta.html', '/work-roxom.html', '/ai-media.html', '/products.html', '/consulting.html', '/speaking.html', '/media-kit.html', '/developers.html', '/contact.html', '/privacy.html'],
        }),
      });
    } catch {}
  }

  // 8. Hover prefetch for fast navigation
  function initPrefetch() {
    const seen = new Set();
    document.addEventListener('pointerover', (event) => {
      const link = event.target.closest?.('a[href]');
      if (!link) return;
      const href = link.getAttribute('href') || '';
      if (!href.endsWith('.html') || href.startsWith('http') || seen.has(href)) return;
      seen.add(href);
      const preload = document.createElement('link');
      preload.rel = 'prefetch';
      preload.href = href;
      document.head.appendChild(preload);
    }, { passive: true });
  }

  function boot() {
    initTheme();
    initNav();
    initEssayFilter();
    initContact();
    initProgressBar();
    initWebMcp();
    initPrefetch();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
