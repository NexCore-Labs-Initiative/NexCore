'use strict';

const assert = require('node:assert/strict');
const { createAiHandler } = require('../api/ai');
const core = require('../assets/js/intelligence-core');

const publicProject = {
  name: 'Physics Demonstrator', slug: 'physics-demo', published: true,
  card_description: 'A synthetic physics project.', category: 'education'
};
const physics2 = {
  id: 'physics-ii', status: 'published', title: 'Physics II Notes', title_ar: 'ملخص فيزياء ٢',
  topics: ['physics'], study_hub_courses: { code: 'PHYS2102', title: 'Physics II', title_ar: 'فيزياء ٢' }
};
const physics1 = {
  id: 'physics-i', status: 'published', title: 'Physics I Notes',
  study_hub_courses: { code: 'PHYS2101', title: 'Physics I', title_ar: 'فيزياء ١' }
};
const fixtures = {
  projects: [
    publicProject,
    { ...publicProject, slug: 'owner-draft', name: 'Private Physics Project', published: false }
  ],
  study_hub_resources: [
    physics2, physics1,
    ...['draft', 'archived', 'submitted', undefined].map((status, index) => ({
      ...physics2, id: 'hidden-' + index, title: 'Private Physics Resource', status
    }))
  ]
};

function setup(rows = fixtures) {
  const requests = [];
  const clients = [];
  const warnings = [];
  const handle = createAiHandler({
    env: { SUPABASE_URL: ' https://public.example\n', SUPABASE_PUBLISHABLE_KEY: 'public-key\r\n' },
    GoogleGenAIImpl: class { constructor() { assert.fail('Search must never construct a Gemini client'); } },
    logger: { error() {}, warn(...args) { warnings.push(args); } },
    createClientImpl(url, key, options) {
      clients.push(options);
      assert.equal(url, 'https://public.example');
      assert.equal(key, 'public-key');
      assert.equal(options.auth.persistSession, false);
      assert.equal(options.global, undefined, 'No viewer authorization can enter the shared client');
      return {
        from(table) {
          assert(Object.hasOwn(rows, table), 'Only public catalogue tables may be read');
          const read = { table };
          requests.push(read);
          return {
            select(fields) { read.fields = fields; return this; },
            eq(column, value) { read.publication = [column, value]; return this; },
            order(column) { read.order = column; return this; },
            limit(value) { read.limit = value; return this; },
            retry(value) { assert.equal(value, false); return this; },
            async abortSignal(signal) {
              assert(signal instanceof AbortSignal);
              // Return even restricted rows to exercise the second publication gate.
              return rows[table] ? { data: rows[table].slice(0, read.limit) } :
                { status: 401, error: { message: 'Invalid API key: secret' } };
            }
          };
        }
      };
    }
  });
  return { handle, requests, clients, warnings };
}

async function call(handle, q, { locale = 'en', filter = 'all', ip = 'test-default', method = 'GET', query, token } = {}) {
  const response = {
    headers: {},
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; }
  };
  await handle({
    method, query: query || { discover: '1', q, locale, filter },
    headers: { 'x-forwarded-for': ip, ...(token && { authorization: 'Bearer ' + token }) }
  }, response);
  return response;
}

async function regression() {
  const { handle } = setup({
    projects: [publicProject, { ...publicProject, slug: 'app', name: 'Student App', category: 'software', card_description: 'Coding' }],
    study_hub_resources: [{ ...physics2, title: 'Exercises', title_ar: 'تمارين' }, physics1]
  });
  let count = 0;
  async function check(q) {
    const locale = /[ء-ي]/.test(q) ? 'ar' : 'en';
    const response = await call(handle, q, { locale, ip: 'regression-' + Math.floor(count++ / 40) });
    assert.equal(response.statusCode, 200);
    const body = response.body;
    assert(body.suggestions.length <= 3 && body.suggestions.every(item => core.safeUrl(item.url)), q);
    return body;
  }

  const destinations = {
    study: ['Study Hub', 'Where is Study Hub?', 'NexCore Study Hub', 'Open Study Hub', 'أين مركز الدراسة؟', 'وين مركز الدراسة', 'مركز الدراسة'],
    projects: ['Projects', 'Project Hub', 'مشاريع', 'المشاريع', 'مركز المشاريع', 'Show me projects'],
    careers: ['How can I join NexCore?', 'كيف أنضم إلى نكست كور؟', 'How do I join the team?', 'كيف انضم للفريق؟', 'Careers', 'Join NexCore Labs'],
    contribute: ['Contribute', 'How can I contribute?', 'ساهم', 'كيف أساهم في NexCore؟'],
    about: ['What is NexCore Labs?', 'ما هو نكس كور؟', 'About NexCore', 'من نحن'],
    tools: ['Tools', 'What tools does NexCore provide?', 'أدوات', 'أدوات NexCore'],
    initiatives: ['Initiatives', 'مبادرات', 'NexCore initiatives'],
    account: ['Sign in', 'How do I sign in?', 'كيف أسجل الدخول؟', 'حسابي'],
    roadmap: ['roadmap', 'خارطة الطريق', 'road map'],
    faq: ['Support', 'FAQ', 'الأسئلة الشائعة', 'كيف أحصل على الدعم؟'],
    guide: ['guide', 'How to Use NexCore', 'دليل الاستخدام'],
    history: ['History', 'تاريخ NexCore']
  };
  for (const [id, queries] of Object.entries(destinations)) {
    for (const q of queries) assert.equal((await check(q)).results[0]?.id, 'page:' + id, q);
  }
  for (const q of ['How do I submit a project?', 'How can I submit my project?', 'How can I publish my project?',
    'I want to add my project.', 'Submit a project', 'كيف أرسل مشروعي؟', 'كيف أقدم مشروعي؟', 'أبغى أضيف مشروعي.', 'كيف أضيف مشروعًا؟']) {
    const body = await check(q);
    assert.equal(body.answer?.id, 'submit-project', q);
    assert.equal(body.intent, 'assistance');
  }
  for (const q of ['How do I delete my project?', 'Submit and edit my project', 'Withdraw my project',
    'How can I edit my project?', 'كيف أسحب مشروعي؟', 'كيف أحذف مشروعي؟', 'كيف أعدل مشروعي؟',
    'submt my project', 'كيف أقدم مشروعي بدون حساب؟', 'do not submit my project', 'random unrelated text', 'عبارة مجهولة تماما']) {
    const body = await check(q);
    assert.equal(body.answer, null, q);
    assert.equal(body.status, 'no_match', q);
  }
  for (const q of ['PHYS2102 notes', 'ملخص PHYS ٢١٠٢', 'فيزياء ٢', 'Physics II', 'PHYS-2102 exercises']) {
    assert.deepEqual((await check(q)).results.map(item => item.id), ['study:physics-ii'], q);
  }
  for (const q of ['Physcis resources', 'physis resources', 'I need physics notes', 'موارد الفيزياء', 'ملخصات فيزياء']) {
    const body = await check(q);
    assert.equal(body.results[0]?.type, 'study_resource', q);
    assert.equal(body.intent, 'study');
    assert(body.suggestions.some(item => item.url.includes('physics-demo')), q);
  }
  for (const q of ['physics projects', 'مشاريع الفيزياء', 'Show me software projects', 'مشاريع البرمجيات']) {
    const body = await check(q);
    assert.equal(body.intent, 'projects', q);
    assert.equal(body.results[0]?.type, 'project', q);
  }
  assert.equal((await check('PHYS2103 notes')).status, 'no_match');
  assert.equal((await check('How can I join NexCore?')).answer.url, '/careers');
  assert.equal((await check('كيف أنضم إلى نكست كور؟')).answer.url, '/ar/careers');
  assert.equal((await check('What is NexCore Labs?')).intent, 'information');
  assert.equal((await check('Where is Study Hub?')).intent, 'navigation');
  assert(count >= 60);
  console.log('Intelligence ranking and answers:', count, 'bilingual checks passed.');
}

async function run() {
  await regression();
  const { handle, requests, clients } = setup({ projects: [publicProject], study_hub_resources: [physics2, physics1] });
  const [english, arabic] = await Promise.all([
    call(handle, 'physics projects'), call(handle, 'مشاريع الفيزياء', { locale: 'ar', token: 'owner-session' })
  ]);
  assert.equal(english.headers['Cache-Control'], 'no-store');
  assert.equal(english.body.status, 'ok');
  for (const response of [english, arabic]) {
    assert.deepEqual(new Set(response.body.results.map(record => record.type)), new Set(['project', 'study_resource']));
    assert.equal(response.body.answer, null);
    assert.deepEqual(response.body.sources, { projects: 'ok', studyHub: 'ok', directory: 'ok' });
  }
  assert.equal(requests.length, 2, 'Concurrent searches share one read per source');
  assert.equal(clients.length, 1);
  assert.deepEqual(requests.map(read => [read.table, read.publication, read.order, read.limit]), [
    ['projects', ['published', true], 'slug', 201],
    ['study_hub_resources', ['status', 'published'], 'id', 201]
  ]);
  assert.equal(requests[0].fields, 'name,slug,card_description,category,published');
  assert.match(requests[1].fields, /study_hub_courses!inner\(code,title,title_ar\)/);
  assert.doesNotMatch(requests[1].fields, /credit|email|drive|owner|\*/);

  for (const q of ['PHYS2102', 'phys-٢١٠٢', 'Find phys 2102 resources', 'Physics II', 'Physics 2', 'فِيزيــاء ٢']) {
    const response = await call(handle, q);
    assert.equal(response.body.results[0]?.id, 'study:physics-ii', q);
    assert(!response.body.results.some(record => record.id === 'study:physics-i'), q);
  }
  for (const q of ['PHYS2101', 'Physics I', 'Physics I notes', 'Physics 1', 'فيزياء ١']) {
    const response = await call(handle, q);
    assert.deepEqual(response.body.results.map(record => record.id), ['study:physics-i'], q);
  }
  assert(english.body.results.some(record => record.url === '/project.html?slug=physics-demo'));
  assert(arabic.body.results.some(record => record.url === '/ar/project.html?slug=physics-demo'));
  assert(arabic.body.results.some(record => record.url === 'https://nexcore-study-hub.vercel.app/ar/?q=Physics%20II%20Notes#catalogue'));

  for (const [q, locale, url] of [['How do I submit a project?', 'en', '/dashboard'], ['كيف أرسل مشروعي؟', 'ar', '/ar/dashboard']]) {
    const response = await call(handle, q, { locale });
    assert.equal(response.body.answer.id, 'submit-project');
    assert.equal(response.body.answer.url, url);
  }
  for (const q of ['How do I delete my project?', 'How do I submit a project anonymously?', 'zero such topic', '???']) {
    const response = await call(handle, q);
    assert.equal(response.body.status, 'no_match', q);
    assert.equal(response.body.answer, null, q);
  }
  const filterResult = await call(handle, 'physics', { filter: 'study' });
  assert.equal(filterResult.body.sources.projects, 'skipped');
  assert(filterResult.body.results.every(record => record.type === 'study_resource'));

  const hidden = setup();
  const visible = await call(hidden.handle, 'physics', { token: 'owner-session' });
  assert.equal(visible.body.results.length, 3);
  assert.doesNotMatch(JSON.stringify(visible.body), /private|owner-draft|hidden-/i);
  assert.deepEqual((await call(hidden.handle, 'private', { token: 'owner-session' })).body.results, []);

  const capped = setup({ projects: Array.from({ length: 201 }, (_, i) => ({ ...publicProject, slug: String(i) })), study_hub_resources: [] });
  const overflow = await call(capped.handle, 'physics');
  assert.equal(overflow.body.results.length, 12);
  assert.equal(overflow.body.status, 'partial');
  assert.equal(overflow.body.sources.projects, 'limited');
  assert.equal((await call(capped.handle, 'no matching words')).body.status, 'partial');

  const outage = setup({ projects: [publicProject], study_hub_resources: null });
  assert.equal((await call(outage.handle, 'physics')).body.status, 'partial');
  assert.deepEqual(outage.warnings, [['Intelligence catalogue unavailable',
    { table: 'study_hub_resources', stage: 'api-key', status: 401 }]]);
  assert.equal((await call(outage.handle, 'no matching words')).body.status, 'unavailable');
  const empty = setup({ projects: [], study_hub_resources: [] });
  assert.equal((await call(empty.handle, 'no matching words')).body.status, 'no_match');

  for (let i = 0; i < 60; i++) await call(handle, '', { filter: 'explore', ip: 'rate-limit-test' });
  const rateLimited = await call(handle, '', { filter: 'explore', ip: 'rate-limit-test' });
  assert.equal(rateLimited.statusCode, 429);
  assert(Number(rateLimited.headers['Retry-After']) > 0);
  assert.equal((await call(handle, '', { method: 'POST' })).statusCode, 405);
  assert.equal((await call(handle, '', { method: 'POST', query: { chat: '1', discover: '1' } })).statusCode, 410);
  assert.equal(core.cleanQuery('a'.repeat(201)).length, 200);
  assert.equal(core.safeUrl('javascript:alert(1)'), '');
  console.log('Intelligence: bilingual mixed-source search, ranking, FAQ, publication gates, bounds, throttling and fallback passed.');
}

if (require.main === module) run().catch(error => { console.error(error); process.exitCode = 1; });
module.exports = { setup, call, fixtures };
