'use strict';
const core = require('../../assets/js/intelligence-core');

// Only public fields enter this cache, shared by anonymous and authenticated visitors.
function createDiscovery({ createClient, config, fetchImpl = fetch }) {
  const cache = new Map();
  function cached(key, loader, ttl = 60_000) {
    const previous = cache.get(key);
    if (previous && previous.expires > Date.now()) return previous.promise;
    if (cache.size >= 100) cache.delete(cache.keys().next().value);
    const promise = Promise.resolve().then(loader).catch(error => { cache.delete(key); throw error; });
    cache.set(key, { promise, expires: Date.now() + ttl });
    return promise;
  }
  async function study() {
    return cached('study', async () => {
      const res = await fetchImpl(core.STUDY_ORIGIN + '/assets/data/catalogue.json', { signal: AbortSignal.timeout(6000), redirect: 'error' });
      if (!res.ok) throw new Error('Study catalogue unavailable');
      const raw = await res.text();
      if (raw.length > 2_000_000) throw new Error('Study catalogue too large');
      const data = JSON.parse(raw);
      core.studyRecords(data, 'en');
      return data;
    }, 300_000);
  }
  async function projects(query) {
    if (!config.supabaseUrl || !config.supabaseAnonKey) throw new Error('Projects unavailable');
    const tokens = core.expandedTerms(query);
    return cached('projects:' + tokens.join(' '), async () => {
      // A dedicated anonymous client prevents drafts or owner-only records entering public results.
      const client = createClient(config.supabaseUrl, config.supabaseAnonKey, { auth: { persistSession: false, autoRefreshToken: false } });
      let request = client.from('projects').select('name,slug,card_description,category,published')
        .eq('published', true).order('created_at', { ascending: false }).limit(60);
      if (tokens.length) request = request.or(tokens.flatMap(t => ['name', 'card_description', 'category'].map(field => `${field}.ilike.%${t}%`)).join(','));
      const { data, error } = await request.abortSignal(AbortSignal.timeout(6000));
      if (error) throw new Error('Projects unavailable');
      return data || [];
    });
  }
  return async function discover(query = '', locale = 'en', filter = 'all') {
    query = String(query).replace(/\0/g, '').slice(0, 500);
    locale = locale === 'ar' ? 'ar' : 'en';
    filter = ['study', 'project', 'explore'].includes(filter) ? filter : 'all';
    const kind = core.intent(query, filter);
    const sources = { projects: 'not_requested', studyhub: 'not_requested' };
    const records = core.staticRecords(locale);
    const jobs = [];
    if (filter !== 'explore' && filter !== 'study' && !['navigation', 'information', 'contribution'].includes(kind)) {
      jobs.push(projects(query).then(rows => { records.push(...core.projectRecords(rows, locale)); sources.projects = rows.length ? 'available' : 'empty'; }).catch(() => { sources.projects = 'unavailable'; }));
    }
    if (filter !== 'explore' && filter !== 'project' && !['navigation', 'information', 'contribution', 'project'].includes(kind)) {
      jobs.push(study().then(data => { const rows = core.studyRecords(data, locale); records.push(...rows); sources.studyhub = rows.length ? 'available' : 'empty'; }).catch(() => { sources.studyhub = 'unavailable'; }));
    }
    await Promise.all(jobs);
    const results = core.search(query, records, filter).map(({ searchText, ...record }) => record);
    return { intent: kind, results, sources, aiSuggested: core.needsAI(query), mode: 'discovery' };
  };
}
module.exports = { createDiscovery };
