(function () {
  'use strict';
  const core = window.NexCoreIntelligence;
  const form = document.getElementById('intelligence-form');
  if (!form || !core) return;
  const ar = document.documentElement.lang.startsWith('ar'), locale = ar ? 'ar' : 'en';
  const text = (en, arabic) => ar ? arabic : en;
  const byId = id => document.getElementById('intelligence-' + id);
  const query = byId('query'), status = byId('status'), answer = byId('answer'), ask = byId('ask');
  const local = core.staticRecords(locale), cache = new Map();
  let filter = 'all', revision = 0, aiRevision = 0, searchController, aiController, busy = false;
  const sourceNames = { nexcore: 'NexCore Labs', projects: text('Project Hub', 'مركز المشاريع'), studyhub: text('Study Hub', 'مركز الدراسة') };
  function link(label, url) {
    const a = document.createElement('a');
    a.textContent = label;
    const safe = core.safeUrl(url);
    if (safe) a.href = safe;
    return a;
  }
  function setFilter(value) {
    filter = value;
    form.querySelectorAll('[data-filter]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.filter === value)));
  }
  function render(data, initial = false) {
    const results = Array.isArray(data.results) ? data.results : [];
    byId('results-title').textContent = initial ? text('Start exploring', 'ابدأ الاستكشاف') : text('Discoveries', 'نتائج الاستكشاف');
    byId('count').textContent = text(`${results.length} results`, `${results.length} نتيجة`);
    const fragment = document.createDocumentFragment();
    results.forEach(r => {
      if (!core.safeUrl(r.url)) return;
      const card = document.createElement('article'); card.className = 'intelligence-result';
      const source = document.createElement('small'); source.textContent = sourceNames[r.source] || 'NexCore';
      const title = document.createElement('h3'); title.append(link(r.title, r.url));
      const description = document.createElement('p'); description.textContent = r.description;
      card.append(source, title, description);
      if (r.meta) { const meta = document.createElement('p'); meta.className = 'intelligence-meta'; meta.dir = 'auto'; meta.textContent = r.meta; card.append(meta); }
      fragment.append(card);
    });
    byId('results').replaceChildren(fragment);
    const messages = [];
    if (!results.length) messages.push(text('No matching results yet. Try a course code, a shorter topic or another category.', 'لا توجد نتائج مطابقة حاليًا. جرّب رمز المقرر أو موضوعًا أقصر أو فئة أخرى.'));
    if (data.sources?.studyhub === 'empty') messages.push(text('Study Hub has no published resources yet. You can still visit its library.', 'لا توجد موارد منشورة في مركز الدراسة بعد. يمكنك زيارة المكتبة.'));
    if (Object.values(data.sources || {}).includes('unavailable')) messages.push(text('Some live sources could not be loaded. NexCore links and navigation are still available.', 'تعذر تحميل بعض المصادر المباشرة. ما زالت روابط NexCore والتنقل متاحة.'));
    if (data.offline) messages.push(text('Live search is temporarily unavailable. Showing matching NexCore pages.', 'البحث المباشر غير متاح مؤقتًا. نعرض صفحات NexCore المطابقة.'));
    status.textContent = messages.join('\n');
    byId('related').replaceChildren();
    const useful = data.intent === 'study' || filter === 'study' ? ['study', 'contribute'] : data.intent === 'project' || filter === 'project' ? ['projects', 'contribute'] : ['study', 'projects', 'guide'];
    const label = document.createElement('span'); label.textContent = text('Explore next', 'استكشف أيضًا');
    byId('related').append(label, ...local.filter(r => useful.includes(r.id)).map(r => link(r.title, r.url)));
  }
  function resetAI() {
    aiRevision++; aiController?.abort(); busy = false; ask.disabled = false;
    answer.textContent = ''; byId('ai-sources').replaceChildren(); byId('signin').hidden = true;
  }
  async function search() {
    const current = ++revision;
    resetAI(); searchController?.abort();
    const q = query.value.trim().slice(0, 500);
    const kind = core.intent(q, filter);
    const fallback = { results: core.search(q, local, filter), intent: kind };
    render(fallback);
    // Deterministic navigation is immediate and requires no network request.
    if (filter === 'explore' || ['navigation', 'information', 'contribution'].includes(kind)) return fallback;
    const key = JSON.stringify([q, filter]);
    const cached = cache.get(key);
    if (cached && cached.until > Date.now()) { render(cached.data); return cached.data; }
    status.textContent = text('Searching public NexCore sources…', 'جارٍ البحث في مصادر NexCore العامة…');
    searchController = new AbortController();
    const controller = searchController;
    const timer = setTimeout(() => controller.abort(), 9000);
    try {
      const params = new URLSearchParams({ discover: '1', q, locale, filter });
      const res = await fetch('/api/ai?' + params, { signal: controller.signal });
      if (!res.ok) throw new Error('Search unavailable');
      const data = await res.json();
      if (!Array.isArray(data.results)) throw new Error('Invalid results');
      if (cache.size >= 30) cache.delete(cache.keys().next().value);
      cache.set(key, { data, until: Date.now() + 60_000 });
      if (current === revision) render(data);
      return data;
    } catch {
      if (current === revision) render({ ...fallback, offline: true });
      return fallback;
    } finally { clearTimeout(timer); }
  }
  form.addEventListener('submit', e => { e.preventDefault(); search(); });
  query.addEventListener('input', () => { revision++; searchController?.abort(); status.textContent = ''; resetAI(); });
  document.querySelectorAll('[data-filter]').forEach(button => button.addEventListener('click', () => { setFilter(button.dataset.filter); search(); }));
  document.querySelectorAll('[data-query]').forEach(button => button.addEventListener('click', () => { query.value = button.dataset.query; setFilter('all'); search(); }));
  document.querySelectorAll('[data-action]').forEach(button => button.addEventListener('click', () => {
    const action = button.dataset.action;
    query.value = action === 'contribute' ? text('How can I contribute?', 'كيف أساهم؟') : '';
    setFilter(action === 'contribute' ? 'all' : action); search();
    query.focus({ preventScroll: true });
  }));
  ask.addEventListener('click', async () => {
    const q = query.value.trim();
    if (!q) { answer.textContent = text('Enter a question above, such as “Explain how NexCore projects and Study Hub differ”.', 'اكتب سؤالك في الأعلى، مثل «اشرح الفرق بين مشاريع NexCore ومركز الدراسة».'); query.focus(); return; }
    if (busy) return;
    const kind = core.intent(q, filter);
    if (!core.needsAI(q) && ['navigation', 'contribution', 'study', 'project'].includes(kind)) {
      await search();
      answer.textContent = text('This request is best answered by the results and links above; no AI allowance was used. Ask for a summary or comparison if you need one.', 'تجيب النتائج والروابط أعلاه عن طلبك دون استهلاك رصيد الذكاء الاصطناعي. يمكنك طلب تلخيص أو مقارنة عند الحاجة.');
      return;
    }
    const current = ++aiRevision;
    busy = true; ask.disabled = true; byId('signin').hidden = true; byId('ai-sources').replaceChildren();
    answer.textContent = text('Preparing an answer…', 'جارٍ إعداد الإجابة…');
    try {
      const { data } = await window.supabaseClient?.auth.getSession() || {};
      if (current !== aiRevision) return;
      const token = data?.session?.access_token;
      if (!token) { answer.textContent = text('Sign in for AI-generated answers. Search remains available to everyone.', 'سجّل الدخول للحصول على إجابات الذكاء الاصطناعي. البحث متاح للجميع.'); byId('signin').hidden = false; return; }
      aiController = new AbortController();
      const controller = aiController;
      const timer = setTimeout(() => controller.abort(), 25_000);
      let res, result;
      try {
        res = await fetch('/api/ai?chat=1', { method: 'POST', signal: controller.signal,
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
          body: JSON.stringify({ message: q, locale, filter }) });
        result = await res.json();
      } finally { clearTimeout(timer); }
      if (current !== aiRevision) return;
      if (res.status === 401) { byId('signin').hidden = false; throw new Error('auth'); }
      if (!res.ok) {
        answer.textContent = result.code === 'daily_limit'
          ? text('Your daily AI allowance is used. Search and discovery remain available.', 'انتهى رصيدك اليومي للذكاء الاصطناعي. البحث والاستكشاف ما زالا متاحين.')
          : text('AI-generated answers are temporarily unavailable. You can keep searching, exploring and opening resources.', 'إجابات الذكاء الاصطناعي غير متاحة مؤقتًا. يمكنك متابعة البحث والاستكشاف وفتح الموارد.');
        return;
      }
      answer.textContent = result.generated ? result.reply : result.code === 'no_evidence'
        ? text('No verified NexCore information was found for this question. Try a specific project, course or NexCore feature.', 'لم نجد معلومات موثوقة من NexCore لهذا السؤال. جرّب مشروعًا أو مقررًا أو ميزة محددة.')
        : text('The available results answer this request without AI.', 'النتائج المتاحة تجيب عن هذا الطلب دون ذكاء اصطناعي.');
      if (result.results) render(result);
      if (result.generated) byId('ai-sources').append(...(result.sources || []).filter(s => core.safeUrl(s.url)).map(s => link(s.title, s.url)));
    } catch {
      if (current === aiRevision) answer.textContent = text('AI-generated answers are temporarily unavailable. Search and discovery are still available.', 'إجابات الذكاء الاصطناعي غير متاحة مؤقتًا. البحث والاستكشاف ما زالا متاحين.');
    } finally { if (current === aiRevision) { busy = false; ask.disabled = false; } }
  });
  window.supabaseClient?.auth.onAuthStateChange(event => { if (event === 'SIGNED_OUT' || event === 'USER_UPDATED') resetAI(); });
  const year = document.getElementById('yearFooter'); if (year) year.textContent = new Date().getFullYear();
  render({ results: local.filter(r => ['study', 'projects', 'contribute', 'guide'].includes(r.id)) }, true);
})();
