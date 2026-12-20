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

  function render({ results, answer, suggestions, sources, status: outcome }, initial = false) {
    byId('results-title').textContent = initial ? text('Start exploring', 'ابدأ الاستكشاف') : text('Search results', 'نتائج البحث');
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
    count.textContent = initial ? '' : text(`${cards.length} results shown`, `عدد النتائج المعروضة: ${cards.length}`);

    const answerPanel = byId('answer');
    answerPanel.hidden = !answer || !core.safeUrl(answer.url);
    byId('answer-text').textContent = answerPanel.hidden ? '' : answer.text;
    byId('answer-link').replaceChildren();
    if (!answerPanel.hidden) {
      byId('answer-link').append(link(answer.label || text('Learn more', 'اعرف المزيد'), answer.url));
    }

    const messages = [];
    if (outcome === 'no_match') {
      messages.push(text('No matching results. Try a course code, a title or a shorter search.', 'لا توجد نتائج مطابقة. جرّب رمز المقرر أو عنوانه، أو استخدم عبارة بحث أقصر.'));
    }
    for (const [source, label] of Object.entries(sourceLabels)) {
      if (sources[source] === 'unavailable') {
        messages.push(text(`Could not search ${label}. Try again or open its catalogue below.`, `تعذّر البحث في ${label}. حاول مجددًا أو افتح دليله أدناه.`));
      } else if (sources[source] === 'limited') {
        messages.push(text(`Only part of ${label} was searched. Open the full catalogue below.`, `شمل البحث جزءًا من ${label} فقط. افتح الدليل الكامل أدناه.`));
      }
    }
    if (outcome === 'rate_limited') {
      messages.push(text('Too many searches. Please wait before retrying.', 'طلبات البحث كثيرة. انتظر قليلًا قبل المحاولة مجددًا.'));
    }
    status.textContent = messages.join('\n');
    retry.hidden = outcome === 'rate_limited' || !Object.values(sources).includes('unavailable');

    const browse = suggestions || directory.filter(record => ['page:study', 'page:projects', 'page:guide'].includes(record.id));
    byId('related').replaceChildren(...browse.filter(item => core.safeUrl(item.url)).map(record => link(record.title, record.url)));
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

    cancelSearch();
    if (Date.now() < blockedUntil) {
      render(fallback(query, selected, 'rate_limited'));
      return;
    }

    const request = { key, controller: new AbortController() };
    active = request;
    retry.hidden = true;
    count.textContent = '';
    byId('results').replaceChildren();
    byId('answer').hidden = true;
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
    if (active) {
      cancelSearch();
      status.textContent = '';
    }
  });
  retry.addEventListener('click', search);
  form.querySelectorAll('[data-filter]').forEach(button => button.addEventListener('click', () => {
    setFilter(button.dataset.filter);
    search();
  }));
  document.querySelectorAll('[data-query]').forEach(button => button.addEventListener('click', () => {
    input.value = button.dataset.query;
    setFilter('all');
    search();
  }));
  document.querySelectorAll('[data-action]').forEach(button => button.addEventListener('click', () => {
    const action = button.dataset.action;
    input.value = action === 'contribute' ? text('Contribute', 'ساهم') : '';
    setFilter(action === 'contribute' ? 'explore' : action);
    search();
    input.focus({ preventScroll: true });
  }));

  const year = document.getElementById('yearFooter');
  if (year) year.textContent = new Date().getFullYear();
  render({
    results: directory.filter(record => ['page:study', 'page:projects', 'page:contribute', 'page:guide'].includes(record.id)),
    sources: {}
  }, true);
})();
