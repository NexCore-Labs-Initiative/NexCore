'use strict';
const assert = require('node:assert/strict');
const core = require('../assets/js/intelligence-core');
const { createDiscovery } = require('../lib/ai/discovery');
const { createChatHandler } = require('../lib/ai/chat');
const { getAiConfig } = require('../lib/ai/config');
const { createAiHandler } = require('../api/ai');
const catalogue = { courses: [{ id: 'math', code: 'MATH2107', title: 'Calculus 1' }, { id: 'phys', code: 'PHYS2101', title: 'Mechanics' }], resources: [
  { id: 'calc', courseId: 'math', title: 'Calculus 1 notes', description: 'Limits and derivatives', topics: ['calculus'], titleAr: 'ملاحظات التفاضل والتكامل 1' },
  { id: 'mech', courseId: 'phys', title: 'Mechanics practice', topics: ['physics'], description: 'Motion and forces' },
  { id: 'pending', courseId: 'math', title: 'Private resource', status: 'pending' }
] };
const projects = [
  { name: 'Physics Lab', slug: 'physics-lab', card_description: 'Mechanics experiments', category: 'education', published: true },
  { name: 'Software Club', slug: 'software-club', card_description: 'Programming tools', category: 'technology', published: true },
  { name: 'Private draft', slug: 'private', published: false }
];
let databaseReads = 0, feedReads = 0, used = 0, generations = 0;
function publicClient() {
  const builder = { select(fields) { assert.equal(fields, 'name,slug,card_description,category,published'); return this; },
    eq(field, value) { assert.equal(field, 'published'); assert.equal(value, true); return this; },
    order() { return this; }, limit() { return this; }, or(value) { assert(!value.includes('private')); return this; },
    async abortSignal() { databaseReads++; return { data: projects }; } };
  return { from(table) { assert.equal(table, 'projects'); return builder; } };
}
const fetchImpl = async url => { feedReads++; assert.equal(url, core.STUDY_ORIGIN + '/assets/data/catalogue.json'); return { ok: true, text: async () => JSON.stringify(catalogue) }; };
const config = getAiConfig({ SUPABASE_URL: 'https://public.example', SUPABASE_ANON_KEY: 'anon', GEMINI_API_KEY: 'test' });
const discover = createDiscovery({ createClient: publicClient, config: config.shared, fetchImpl });
const res = () => ({ statusCode: 200, setHeader() {}, status(code) { this.statusCode = code; return this; }, json(value) { this.body = value; return this; } });
const db = { async rpc(name) { assert.equal(name, 'consume_ai_chat_use'); used++; return { data: { used, remaining: 10 - used } }; } };
class Gemini { constructor() { this.models = { async generateContent(options) { generations++; assert(!options.tools); assert(options.config.systemInstruction); assert(options.contents.length < 5000); return { text: 'A supported summary.' }; } }; } }
async function chat(handler, message, extra = {}) { const response = res(); await handler({ method: 'POST', body: { message, ...extra } }, response, db, { id: 'one' }); return response; }
async function run() {
  assert.equal(core.normalize('فِيزيَاء ١'), 'فيزياء 1');
  for (const [query, id] of [['How do I submit a project?', 'submit'], ['كيف أضيف مشروعًا؟', 'submit'], ['Where is Study Hub?', 'study'], ['What tools does NexCore provide?', 'tools'], ['How can I join NexCore?', 'careers']]) {
    assert.equal(core.search(query, core.staticRecords())[0]?.id, id, query);
  }
  const studyRows = core.studyRecords(catalogue, 'ar');
  assert.equal(studyRows.length, 2);
  for (const query of ['Find Calculus 1 resources', 'موارد التفاضل والتكامل ١']) assert.equal(core.search(query, studyRows, 'study')[0]?.id, 'study:calc', query);
  for (const query of ['Show me PHYS resources', 'I need material for mechanics', 'مصادر ميكانيكا', 'أحتاج مواد للميكانيكا']) assert.equal(core.search(query, studyRows, 'study')[0]?.id, 'study:mech', query);
  assert(core.search('اشرح الفرق بين مشاريع NexCore ومركز الدراسة', core.staticRecords('ar')).slice(0, 2).some(r => r.id === 'study'));
  assert.equal(core.safeUrl('javascript:alert(1)'), '');
  assert.equal(core.projectRecords(projects).length, 2);
  assert.equal(core.search('nonsense astronomy', studyRows).length, 0);
  let result = await discover('Find Calculus 1 resources', 'en', 'study');
  assert.equal(result.results[0].id, 'study:calc'); assert.equal(databaseReads, 0);
  await discover('PHYS resources', 'ar', 'study'); assert.equal(feedReads, 1);
  const [first, second] = await Promise.all([discover('software projects'), discover('software projects')]);
  assert.equal(first.results[0].id, 'project:software-club'); assert.deepEqual(first, second); assert.equal(databaseReads, 1);
  assert(!first.results.some(r => r.id.includes('private')));
  await discover('Where is Study Hub?'); assert.equal(databaseReads, 1); assert.equal(feedReads, 1);
  const broken = createDiscovery({ createClient: () => { throw Error(); }, config: config.shared, fetchImpl: async () => { throw Error(); } });
  result = await broken(''); assert.equal(result.sources.studyhub, 'unavailable'); assert(result.results.some(r => r.id === 'study'));
  const empty = createDiscovery({ createClient: publicClient, config: config.shared, fetchImpl: async () => ({ ok: true, text: async () => '{"courses":[],"resources":[]}' }) });
  assert.equal((await empty('PHYS resources')).sources.studyhub, 'empty');
  const handler = createChatHandler({ GoogleGenAI: Gemini, config: config.chat, discover });
  for (const query of ['How do I submit a project?', 'PHYS resources', 'software projects']) assert.equal((await chat(handler, query)).body.generated, false);
  assert.equal(used, 0); assert.equal(generations, 0);
  const [a, b] = await Promise.all([chat(handler, 'Summarize NexCore'), chat(handler, 'Summarize NexCore')]);
  assert.equal(a.body.reply, 'A supported summary.'); assert.equal(b.body.reply, a.body.reply);
  assert.equal(used, 1); assert.equal(generations, 1);
  assert.equal((await chat(handler, 'Summarize NexCore')).body.cached, true);
  assert.equal((await chat(handler, 'Explain the weather in Paris')).body.code, 'no_evidence'); assert.equal(used, 1);
  const missingKey = createChatHandler({ GoogleGenAI: Gemini, config: { ...config.chat, apiKey: '' }, discover });
  assert.equal((await chat(missingKey, 'Summarize NexCore')).statusCode, 503); assert.equal(used, 1);
  const disabled = createChatHandler({ GoogleGenAI: Gemini, config: { ...config.chat, disabled: true }, discover });
  assert.equal((await chat(disabled, 'Where is Study Hub?')).statusCode, 200);
  assert.equal((await chat(disabled, 'Summarize NexCore')).statusCode, 503);
  for (const error of ['429 quota exhausted', '503 UNAVAILABLE', 'network failure']) {
    class Failure { constructor() { this.models = { async generateContent() { throw Error(error); } }; } }
    const failing = createChatHandler({ GoogleGenAI: Failure, config: config.chat, discover });
    const before = used;
    assert.equal((await chat(failing, 'Summarize NexCore')).statusCode, 503);
    assert.equal((await chat(failing, 'Summarize NexCore')).statusCode, 503); assert.equal(used, before + 1, 'cooldown prevents repeat quota consumption');
    assert.equal((await chat(failing, 'software projects')).body.generated, false);
  }
  const limited = res();
  await handler({ method: 'POST', body: { message: 'Compare NexCore tools' } }, limited, { rpc: async () => ({ error: { message: 'daily limit reached' } }) }, { id: 'limited' });
  assert.equal(limited.statusCode, 429); assert.equal(limited.body.code, 'daily_limit');
  const api = createAiHandler({ createClientImpl: publicClient, GoogleGenAIImpl: Gemini, env: {}, fetchImpl, logger: { error() {} } });
  const response = res();
  await api({ method: 'GET', query: { discover: '1', q: 'PHYS resources' }, headers: {} }, response);
  assert.equal(response.statusCode, 200); assert.equal(response.body.results[0].id, 'study:mech');
  console.log('Intelligence: bilingual search, public retrieval, cache, no-AI routing, generation, deduplication, usage and fallback checks passed.');
}
run().catch(error => { console.error(error); process.exitCode = 1; });
