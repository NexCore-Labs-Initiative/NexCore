(function () {
  'use strict';

  const core = window.NexCoreIntelligence;
  const byId = id => document.getElementById('intelligence-' + id);
  const form = byId('form');
  if (!form || !core) return;

  const locale = document.documentElement.lang.startsWith('ar') ? 'ar' : 'en';
  const text = (en, ar) => locale === 'ar' ? ar : en;
  const input = byId('query');
  const status = byId('status');
  const count = byId('count');
  const retry = byId('retry');
  const clear = byId('clear');
  const starters = byId('starters');
  const main = form.closest('main');
  const panel = byId('answer');
  const more = byId('more');
  const directory = core.staticRecords(locale);
  const resultLabels = {
    page: 'NexCore Labs',
    project: text('Project Hub', 'مركز المشاريع'),
    study_resource: text('Study Hub', 'مركز الدراسة')
  };
  const sourceLabels = {
    projects: resultLabels.project,
    studyHub: resultLabels.study_resource
  };
  let filter = 'all';
  let active;
  let blockedUntil = 0;

  function link(label, url) {
    const anchor = document.createElement('a');
    anchor.textContent = label;
    anchor.href = core.safeUrl(url);
    return anchor;
  }

  function setFilter(value) {
    filter = core.cleanFilter(value);
    form.querySelectorAll('[data-filter]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.filter === filter));
    });
  }

  function resetResponse() {
    cancelSearch();
    retry.hidden = panel.hidden = byId('heading').hidden = byId('related').hidden = true;
    more.open = false;
    byId('results').replaceChildren();
    byId('related').replaceChildren();
    count.textContent = status.textContent = '';
    status.className = '';
  }

  function resetSearch() {
    resetResponse();
    input.value = '';
    setFilter('all');
    starters.hidden = false;
    clear.hidden = true;
    main.classList.remove('is-focused');
  }

  function renderAnswer({ answer, suggestions }) {
    const heading = byId('answer-title');
    heading.textContent = answer.title;
    const steps = answer.steps || [];
    byId('steps').hidden = !steps.length;
    byId('steps').replaceChildren(...steps.map(step => {
      const item = document.createElement('li');
      item.textContent = step;
      return item;
    }));
    byId('answer-text').hidden = !!steps.length;
    byId('answer-text').textContent = steps.length ? '' : answer.text;
    const action = byId('answer-link');
    action.href = core.safeUrl(answer.url);
    action.textContent = answer.label;
    const links = suggestions.filter(item => core.safeUrl(item.url) && item.url !== answer.url);
    more.hidden = !links.length;
    more.querySelector('div').replaceChildren(...links.map(item => link(item.title, item.url)));
    panel.hidden = false;
    heading.focus({ preventScroll: true });
    const top = form.getBoundingClientRect().top;
    if (top < 110 || panel.getBoundingClientRect().bottom > innerHeight) {
      const target = panel.getBoundingClientRect().bottom - top < innerHeight - 120 ? form : panel;
      window.scrollBy({ top: target.getBoundingClientRect().top - 120, behavior: 'instant' });
    }
  }

  function render({ results, suggestions, sources, status: outcome }) {
    status.className = '';
    const cards = results.filter(result => resultLabels[result.type] && core.safeUrl(result.url)).map(result => {
      const article = document.createElement('article');
      article.className = 'intelligence-result';

      const label = document.createElement('small');
      label.textContent = resultLabels[result.type];
      const title = document.createElement('h3');
      title.dir = 'auto';
      title.append(link(result.title, result.url));
      article.append(label, title);

      if (result.courseCode) {
        const course = document.createElement('bdi');
        course.className = 'intelligence-meta';
        course.textContent = result.courseCode;
        article.append(course);
      }
      if (result.description) {
        const description = document.createElement('p');
        description.dir = 'auto';
        description.textContent = result.description;
        article.append(description);
      }
      return article;
    });
    byId('results').replaceChildren(...cards);
    byId('heading').hidden = !cards.length;
    if (cards.length) {
      count.textContent = cards.length === 1 ? text('1 result', 'نتيجة واحدة') :
        text(`${cards.length} results`, `عدد النتائج: ${cards.length}`);
    }

    const failed = Object.keys(sourceLabels).filter(source => sources[source] === 'unavailable');
    const messages = [];
    if (outcome === 'rate_limited') {
      messages.push(text('Too many searches. Please wait before retrying.', 'طلبات البحث كثيرة. انتظر قليلًا قبل المحاولة مجددًا.'));
    } else if (outcome === 'no_match') {
      messages.push(text('No matching results. Try a course code, a title or a shorter search.', 'لا توجد نتائج مطابقة. جرّب رمز المقرر أو عنوانه، أو استخدم عبارة بحث أقصر.'));
    } else if (failed.length === 2) {
      messages.push(text('Project and study catalogues are temporarily unavailable.', 'تعذّر البحث في المشاريع والموارد الدراسية مؤقتًا.'));
    } else if (failed.length) {
      const label = sourceLabels[failed[0]];
      messages.push(text(`Could not search ${label}.`, `تعذّر البحث في ${label}.`));
    }
    if (Object.values(sources).includes('limited')) {
      messages.push(text('Only part of the catalogue was searched. Browse the full catalogue below.', 'شمل البحث جزءًا من الدليل فقط. تصفّح الدليل الكامل أدناه.'));
    }
    status.textContent = messages.join(' ');
    retry.hidden = outcome === 'rate_limited' || !failed.length;
    const links = (suggestions || []).filter(item => core.safeUrl(item.url) && !results.some(result => result.url === item.url));
    byId('related').hidden = !links.length;
    byId('related').replaceChildren(...links.map(item => link(item.title, item.url)));
  }

  function fallback(query, selected, outcome) {
    const sources = {
      projects: selected === 'all' || selected === 'project' ? 'unavailable' : 'skipped',
      studyHub: selected === 'all' || selected === 'study' ? 'unavailable' : 'skipped',
      directory: selected === 'all' || selected === 'explore' ? 'ok' : 'skipped'
    };
    const response = core.searchResponse(query, locale, selected, directory, sources);
    return { ...response, status: outcome === 'rate_limited' ? outcome : response.status };
  }

  function cancelSearch() {
    const previous = active;
    active = null;
    previous?.controller.abort();
  }

  async function search() {
    const query = core.cleanQuery(input.value);
    const selected = filter;
    const key = JSON.stringify([query, selected]);
    if (active?.key === key) return;

    resetResponse();
    if (!query && selected === 'all') return resetSearch();
    starters.hidden = true;
    clear.hidden = false;
    main.classList.add('is-focused');
    const local = core.searchResponse(query, locale, selected, directory, { directory: 'ok' });
    if (local.answer && local.intent !== 'projects' && core.safeUrl(local.answer.url)) {
      renderAnswer(local);
      return;
    }
    const formTop = form.getBoundingClientRect().top;
    if (formTop < 110) window.scrollBy({ top: formTop - 120, behavior: 'instant' });
    if (selected === 'explore') return render(local);
    if (Date.now() < blockedUntil) {
      render(fallback(query, selected, 'rate_limited'));
      return;
    }

    const request = { key, controller: new AbortController() };
    active = request;
    status.className = 'is-loading';
    status.textContent = text('Searching public NexCore sources…', 'جارٍ البحث في مصادر NexCore العامة…');

    const timer = setTimeout(() => request.controller.abort(), 9000);
    try {
      const params = new URLSearchParams({ discover: '1', q: query, locale, filter: selected });
      const response = await fetch('/api/ai?' + params, { cache: 'no-store', signal: request.controller.signal });
      if (active !== request) return;
      if (response.status === 429) {
        const seconds = Number(response.headers.get('Retry-After'));
        blockedUntil = Date.now() + (seconds > 0 ? seconds : 60) * 1000;
        render(fallback(query, selected, 'rate_limited'));
        return;
      }
      if (!response.ok) throw new Error('Search unavailable');
      const data = await response.json();
      if (!Array.isArray(data.results) || !data.sources || !data.status) throw new Error('Invalid search response');
      if (active === request) render(data);
    } catch {
      if (active === request) render(fallback(query, selected));
    } finally {
      clearTimeout(timer);
      if (active === request) active = null;
    }
  }

  form.addEventListener('submit', event => { event.preventDefault(); search(); });
  input.addEventListener('input', () => {
    if (!input.value) return resetSearch();
    clear.hidden = false;
    resetResponse();
  });
  clear.addEventListener('click', () => {
    resetSearch();
    input.focus();
    window.scrollTo({ top: 0, behavior: 'instant' });
  });
  retry.addEventListener('click', search);
  form.querySelectorAll('[data-filter]').forEach(button => button.addEventListener('click', () => {
    setFilter(button.dataset.filter);
    search();
  }));
  document.querySelectorAll('[data-query]').forEach(button => button.addEventListener('click', () => {
    input.value = button.dataset.query;
    setFilter('all');
    input.focus({ preventScroll: true });
    search();
  }));
  document.querySelectorAll('[data-action]').forEach(button => button.addEventListener('click', () => {
    const action = button.dataset.action;
    input.value = action === 'contribute' ? text('Contribute', 'ساهم') : '';
    setFilter(action === 'contribute' ? 'explore' : action);
    input.focus({ preventScroll: true });
    search();
  }));

  const year = document.getElementById('yearFooter');
  if (year) year.textContent = new Date().getFullYear();
})();
