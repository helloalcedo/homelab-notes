import { setupSearch } from './search-ui.js';

(() => {
  'use strict';
  const root = document.documentElement;
  const themeButton = document.querySelector('[data-theme-toggle]');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const applyTheme = theme => {
    root.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]').content = getComputedStyle(root).getPropertyValue('--bg').trim();
    themeButton.setAttribute('aria-label', theme === 'ink' ? '종이 테마로 변경' : '먹 테마로 변경');
    try { localStorage.setItem('alcedo-theme', theme); } catch { /* Storage may be disabled. */ }
    document.dispatchEvent(new CustomEvent('themechange', { detail: theme }));
  };
  if (themeButton && getComputedStyle(root).getPropertyValue('--bg')) {
    themeButton.hidden = false;
    applyTheme(root.dataset.theme || 'ink');
    let changing = false;
    themeButton.addEventListener('click', async event => {
      if (changing) return;
      changing = true;
      const theme = root.dataset.theme === 'ink' ? 'paper' : 'ink';
      try {
        if (document.startViewTransition && !reducedMotion.matches) {
          const rect = themeButton.getBoundingClientRect();
          const x = event.clientX || rect.left + rect.width / 2;
          const y = event.clientY || rect.top + rect.height / 2;
          const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
          root.classList.add('theme-transition');
          const transition = document.startViewTransition(() => applyTheme(theme));
          await transition.ready;
          await root.animate({ clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] }, {
            duration: 560, easing: 'cubic-bezier(.22,.61,.36,1)', pseudoElement: '::view-transition-new(root)'
          }).finished;
          await transition.finished;
        } else applyTheme(theme);
      } catch { applyTheme(theme); }
      finally {
        root.classList.remove('theme-transition');
        changing = false;
      }
    });
  }

  // Slim header: steps aside while reading down, returns on the way up.
  const siteHeader = document.querySelector('[data-site-header]');
  if (siteHeader) {
    let lastY = scrollY;
    let ticking = false;
    const onScroll = () => {
      ticking = false;
      const y = scrollY;
      siteHeader.classList.toggle('is-scrolled', y > 8);
      const hide = y > 160 && y > lastY + 4 && !siteHeader.contains(document.activeElement) && !document.querySelector('dialog[open]');
      if (hide) siteHeader.classList.add('is-hidden');
      else if (y < lastY - 4 || y <= 160) siteHeader.classList.remove('is-hidden');
      lastY = y;
    };
    addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
    siteHeader.addEventListener('focusin', () => siteHeader.classList.remove('is-hidden'));
    onScroll();
  }

  setupSearch();

  /** Reading progress and the current table-of-contents entry for one article view. */
  function trackReading(container) {
    const article = container.matches?.('article') ? container : container.querySelector('article.article');
    if (!article) return;
    const scroller = article.closest('.article-reader');
    const target = scroller || window;
    const inset = scroller ? 0 : parseFloat(getComputedStyle(root).scrollPaddingTop);
    const bar = article.querySelector('[data-reading-progress] span');
    const toc = article.querySelector('.toc');
    const details = toc?.querySelector('details');
    const links = [...article.querySelectorAll('.toc nav a[href^="#"]')];
    const headings = links.map(link => {
      try { return article.querySelector('#' + CSS.escape(decodeURIComponent(link.hash.slice(1)))); } catch { return null; }
    });
    let ticking = false;
    let beside;
    let current = links.findIndex(link => link.classList.contains('is-active'));
    const stop = () => {
      target.removeEventListener('scroll', request);
      removeEventListener('resize', request);
      observer?.disconnect();
    };
    article.addEventListener('articledetach', stop, { once: true });
    const update = () => {
      ticking = false;
      if (!article.isConnected) return stop();
      // Only change the disclosure on a layout switch, preserving the reader's
      // choice when the browser chrome, fonts or article height change.
      if (details) {
        const sticky = getComputedStyle(toc).position === 'sticky';
        if (beside !== sticky) {
          beside = sticky;
          details.open = beside;
        }
      }
      const box = article.getBoundingClientRect();
      const viewport = scroller ? scroller.clientHeight : innerHeight;
      const top = scroller ? scroller.getBoundingClientRect().top : 0;
      // During a turn the fixed incoming page owns its scroll offset. The
      // outer reader still holds the previous article's reading position.
      const view = article.closest('.reader-page-incoming') || scroller;
      const total = view ? view.scrollHeight - view.clientHeight : box.height - viewport;
      const offset = view ? view.scrollTop : -box.top;
      const progress = total <= 0 ? 1 : Math.min(1, Math.max(0, offset / total));
      bar?.style.setProperty('--progress', progress.toFixed(4));
      // A short final section may never reach the top third of a tall screen.
      const threshold = total > 0 && offset >= total - 1 ? viewport : Math.max(96, viewport * .3);
      let active = -1;
      headings.forEach((heading, index) => {
        if (!heading) return;
        const position = heading.getBoundingClientRect().top - top;
        if (position < threshold) active = index;
        // A jump to a section reserves the header's space. Keep the site
        // navigation there until the visitor continues scrolling.
        if (!scroller && Math.abs(position - inset) < 2 && heading.matches(':target')) {
          siteHeader?.classList.remove('is-hidden');
        }
      });
      if (active === current) return;
      links[current]?.classList.remove('is-active');
      links[current]?.removeAttribute('aria-current');
      current = active;
      const entry = links[current];
      if (!entry) return;
      entry.classList.add('is-active');
      entry.setAttribute('aria-current', 'location');
      // Scroll only the outline. Never pull keyboard focus off a link.
      if (beside && details?.open && !toc.contains(document.activeElement)) {
        const nav = entry.closest('nav');
        const list = nav.getBoundingClientRect();
        const item = entry.getBoundingClientRect();
        if (item.top < list.top) nav.scrollTop += item.top - list.top;
        else if (item.bottom > list.bottom) nav.scrollTop += item.bottom - list.bottom;
      }
    };
    const request = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(request) : null;
    observer?.observe(article);
    // The incoming wrapper changes from a viewport to a content-sized block
    // on adoption, even when the two articles have the same width.
    if (container.matches?.('.reader-page-incoming')) observer?.observe(container);
    target.addEventListener('scroll', request, { passive: true });
    addEventListener('resize', request, { passive: true });
    update();
  }

  async function copy(button, text, onFailure) {
    if (button.hasAttribute('aria-busy')) return;
    button.setAttribute('aria-busy', 'true');
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      if (button.isConnected) onFailure();
      return false;
    } finally {
      button.removeAttribute('aria-busy');
    }
  }

  function enhanceArticle(container) {
    container.querySelectorAll('.prose table').forEach(table => {
      if (table.closest('.table-scroll')) return;
      const wrapper = document.createElement('div'); wrapper.className = 'table-scroll';
      wrapper.tabIndex = 0; wrapper.setAttribute('role','region'); wrapper.setAttribute('aria-label','표, 가로로 스크롤할 수 있습니다');
      table.before(wrapper); wrapper.append(table);
    });
    container.querySelectorAll('.prose .highlight').forEach(block => {
      if (block.querySelector('.code-lang')) return;
      const language = block.querySelector('code[data-lang]')?.dataset.lang;
      if (!language) return;
      const label = document.createElement('span');
      label.className = 'code-lang';
      label.setAttribute('aria-hidden', 'true');
      label.textContent = language;
      block.prepend(label);
    });
    trackReading(container);
    container.querySelectorAll('.prose .highlight').forEach(block => {
      if (block.querySelector('.code-copy')) return;
      const code = block.querySelector('pre code'); if (!code) return;
      const button = document.createElement('button'); button.type = 'button'; button.className = 'code-copy'; button.textContent = '복사'; button.setAttribute('aria-label','코드 복사');
      const status = block.querySelector('.code-copy-status') || document.createElement('span');
      status.className = 'code-copy-status visually-hidden';
      status.setAttribute('role', 'status');
      status.textContent = '';
      if (!status.parentElement) block.append(status);
      let reset;
      button.addEventListener('click',async () => {
        if (button.hasAttribute('aria-busy')) return;
        clearTimeout(reset);
        button.textContent = '복사';
        status.textContent = '';
        status.classList.add('visually-hidden');
        const copied = await copy(button, code.textContent, () => {
          // A denied or missing Clipboard API should still leave usable text.
          const selection = window.getSelection();
          selection?.selectAllChildren(code);
          status.classList.remove('visually-hidden');
          status.textContent = selection && !selection.isCollapsed
            ? '코드를 선택했습니다. 기기의 복사 기능을 사용해 주세요.'
            : '코드를 직접 선택해 복사해 주세요.';
        });
        if (!button.isConnected) return;
        if (copied) {
          button.textContent = '복사됨';
          status.textContent = '코드를 복사했습니다.';
        }
        reset = setTimeout(() => {
          button.textContent = '복사';
          status.textContent = '';
          status.classList.add('visually-hidden');
        }, copied ? 2200 : 8000);
      });
      block.append(button);
    });
    container.querySelectorAll('[data-copy-link]').forEach(button => {
      if (button.dataset.copyReady) return;
      button.dataset.copyReady = 'true';
      button.hidden = false;
      button.addEventListener('click',async () => {
        const status = container.querySelector('[data-copy-status]');
        const url = document.querySelector('link[rel="canonical"]').href;
        const copied = await copy(button, url, () => {
          status.textContent = '주소창에서 글 주소를 복사해 주세요.';
        });
        if (copied) status.textContent = '글 주소를 복사했습니다.';
      });
    });
  }
  enhanceArticle(document);
  document.addEventListener('articlemounted', event => {
    if (event.detail instanceof HTMLElement) enhanceArticle(event.detail);
  });
})();
