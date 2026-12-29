import { normalise, searchRecords, validRecords } from './search.js';
import { readResource, ResourceError, failureMessage } from './resource.js';

const pageSize = 30;
const count = new Intl.NumberFormat('ko-KR');

export function setupSearch() {
  const dialog = document.querySelector('#search-dialog');
  const input = dialog?.querySelector('[data-search-input]');
  const indexURL = new URL(document.body.dataset.searchIndex, location.href);
  // One request serves rapid edits and both search surfaces. Never cache errors.
  let indexPromise, controller;
  const loadIndex = () => {
    if (!indexPromise) {
      controller = new AbortController();
      indexPromise = readResource(indexURL, 'application/json', controller)
        .then(data => {
          const records = validRecords(data, indexURL);
          if (!records) throw new ResourceError('invalid');
          return records;
        })
        .catch(error => { indexPromise = undefined; throw error; })
        .finally(() => { controller = null; });
    }
    return indexPromise;
  };
  addEventListener('pagehide', () => controller?.abort());

  /** Append text to a node, wrapping every occurrence of the query words in <mark>. */
  const highlight = (element, text, words) => {
    const source = String(text || '').normalize('NFKC');
    const lower = normalise(source);
    const ranges = [];
    for (const word of words) {
      if (!word) continue;
      let from = 0;
      for (let at = lower.indexOf(word, from); at >= 0; at = lower.indexOf(word, from)) {
        ranges.push([at, at + word.length]);
        from = at + word.length;
      }
    }
    ranges.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
    let cursor = 0;
    for (const [start, end] of ranges) {
      if (start < cursor) continue;
      if (start > cursor) element.append(source.slice(cursor, start));
      const mark = document.createElement('mark');
      mark.textContent = source.slice(start, end);
      element.append(mark);
      cursor = end;
    }
    if (cursor < source.length) element.append(source.slice(cursor));
  };
  const bindSearch = container => {
    const field = container.querySelector('[data-search-input]');
    const status = container.querySelector('[data-search-status]');
    const list = container.querySelector('[data-search-results]');
    const recovery = container.querySelector('[data-search-recovery]');
    const more = container.querySelector('[data-search-more]');
    const isPage = container.matches('[data-search-page]');
    const hint = '두 단어를 모두 찾으려면 ‘Git 복원’처럼 띄어 쓰세요.';
    status.textContent = hint;
    field.disabled = false;
    let revision = 0, timer, results, composing = false;

    function showPage() {
      if (!results) return;
      const offset = list.childElementCount;
      const { words, matches } = results;
      const batch = document.createDocumentFragment();
      for (const { record, description } of matches.slice(offset, offset + pageSize)) {
        const li = document.createElement('li');
        const link = document.createElement('a');
        link.href = record.url;
        const section = document.createElement('span');
        section.textContent = record.section;
        const title = document.createElement('strong');
        title.dir = 'auto';
        highlight(title, record.title, words);
        link.append(section, title);
        if (description) {
          const preview = document.createElement('p');
          preview.dir = 'auto';
          highlight(preview, description, words);
          link.append(preview);
        }
        li.append(link);
        batch.append(li);
      }
      list.append(batch);
      const shown = list.childElementCount;
      more.hidden = shown >= matches.length;
      status.textContent = more.hidden
        ? `검색 결과 ${count.format(shown)}건`
        : `검색 결과 ${count.format(matches.length)}건 중 ${count.format(shown)}건을 표시합니다.`;
      if (offset) list.children[offset].firstElementChild.focus();
    }

    function syncQuery(query) {
      if (!isPage) return;
      const url = new URL(location.href);
      if (query) url.searchParams.set('q', query);
      else url.searchParams.delete('q');
      if (url.href !== location.href) {
        // Browsers can limit frequent history writes. Search stays usable.
        try { history.replaceState(history.state, '', url); } catch { /* Keep the field. */ }
      }
    }

    async function run(query, current) {
      timer = null;
      syncQuery(query);
      status.textContent = '프로젝트와 노트를 검색하고 있습니다.';
      list.setAttribute('aria-busy', 'true');
      try {
        const records = await loadIndex();
        if (current !== revision) return;
        if (!records.length) {
          status.textContent = '아직 공개한 기록이 없습니다.';
          return;
        }
        results = searchRecords(records, query);
        if (!results.matches.length) {
          status.textContent = '일치하는 글이 없습니다. ‘복원’처럼 짧은 단어로 다시 검색해 보세요.';
          return;
        }
        showPage();
      } catch (error) {
        if (current !== revision) return;
        list.replaceChildren();
        status.textContent = failureMessage(error, '검색 자료를');
        recovery.hidden = false;
      } finally {
        if (current === revision) list.removeAttribute('aria-busy');
      }
    }

    function render(delay = 0) {
      const current = ++revision;
      clearTimeout(timer);
      timer = null;
      results = null;
      list.replaceChildren();
      list.removeAttribute('aria-busy');
      more.hidden = recovery.hidden = true;
      field.removeAttribute('aria-invalid');
      if (composing) return;
      const query = field.value.trim();
      if (!query) {
        syncQuery('');
        status.textContent = hint;
      } else if (query.length > 512 || Array.from(query).length > 256) {
        syncQuery('');
        field.setAttribute('aria-invalid', 'true');
        status.textContent = '검색어가 깁니다. 256자 이내로 줄여 주세요.';
      } else if (delay) {
        timer = setTimeout(() => run(query, current), delay);
      } else run(query, current);
    }

    more.addEventListener('click', showPage);
    more.addEventListener('keydown', event => {
      if (event.key !== 'ArrowUp') return;
      event.preventDefault();
      list.lastElementChild?.firstElementChild.focus();
    });
    recovery.querySelector('[data-search-retry]').addEventListener('click', () => {
      field.focus();
      render();
    });
    field.addEventListener('compositionstart', () => { composing = true; render(); });
    field.addEventListener('compositionend', () => { composing = false; render(100); });
    field.addEventListener('input', () => render(100));
    field.addEventListener('keydown', event => {
      if (composing || event.isComposing || event.keyCode === 229) return;
      if (event.key === 'ArrowDown') { event.preventDefault(); list.querySelector('a')?.focus(); }
      if (event.key === 'Enter') {
        event.preventDefault();
        if (timer || !recovery.hidden) render();
        else list.querySelector('a')?.click();
      }
    });
    list.addEventListener('keydown', event => {
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
      const item = event.target.closest('li');
      if (!item) return;
      event.preventDefault();
      if (event.key === 'ArrowUp') (item.previousElementSibling?.firstElementChild || field).focus();
      else if (item.nextElementSibling) item.nextElementSibling.firstElementChild.focus();
      else if (!more.hidden) more.focus();
    });
    return render;
  };

  if (dialog && typeof dialog.showModal === 'function') {
    bindSearch(dialog);
    const openSearch = () => { if (!dialog.open) dialog.showModal(); input.focus(); };
    document.querySelectorAll('[data-search-open]').forEach(link => link.addEventListener('click', event => {
      if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      event.preventDefault();
      openSearch();
    }));
    dialog.querySelector('[data-search-close]').addEventListener('click',() => dialog.close());
    dialog.addEventListener('keydown', event => {
      if (!event.isComposing && event.key === 'Escape') { event.preventDefault(); dialog.close(); }
    });
    dialog.addEventListener('click',event => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
    });
    document.addEventListener('keydown',event => {
      if (event.defaultPrevented || event.isComposing) return;
      const editing = event.target.isContentEditable || event.target.closest('input, textarea, select');
      if (((event.code === 'KeyK' || event.key.toLowerCase() === 'k') && (event.metaKey || event.ctrlKey)) || (event.key === '/' && !editing && !event.metaKey && !event.ctrlKey && !event.altKey)) {
        event.preventDefault(); openSearch();
      }
    });
  }
  const searchPage = document.querySelector('[data-search-page] [data-search-input]')?.closest('[data-search-page]');
  if (searchPage) {
    const render = bindSearch(searchPage);
    const field = searchPage.querySelector('[data-search-input]');
    const restoreQuery = () => {
      field.value = new URLSearchParams(location.search).get('q') || '';
      render();
    };
    restoreQuery();
    if (!field.value && matchMedia('(pointer: fine)').matches) field.focus({ preventScroll: true });
    addEventListener('pageshow', event => { if (event.persisted) restoreQuery(); });
    addEventListener('popstate', restoreQuery);
  }
}
