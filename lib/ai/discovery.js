'use strict';
const core = require('../../assets/js/intelligence-core');

const MAX_ROWS = 200;
const PROJECT_FIELDS = 'name,slug,card_description,category,published';
const STUDY_FIELDS = [
  'id', 'status', 'title:content->>title', 'description:content->>description', 'topics:content->topics',
  ...['ar', 'en'].flatMap(locale => [
    'title_' + locale + ':content->translations->' + locale + '->>title',
    'description_' + locale + ':content->translations->' + locale + '->>description',
    'topics_' + locale + ':content->translations->' + locale + '->topics'
  ]),
  'study_hub_courses!inner(code,title,title_ar)'
].join(',');

function createDiscovery({ createClient, config, logger = console }) {
  const inFlight = new Map();
  let publicClient;

  function readSource(table, fields, publication, publishedValue, order) {
    if (inFlight.has(table)) return inFlight.get(table);

    let stage = 'configuration';
    let httpStatus;
    const read = (async () => {
      const url = config.supabaseUrl?.trim();
      const key = config.supabaseAnonKey?.trim();
      if (!url || !key) throw new Error('Public search is not configured');
      stage = 'client';
      // Never forward a visitor's session, including an owner's authenticated access.
      publicClient ||= createClient(url, key, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
      });
      stage = 'query';
      const signal = AbortSignal.timeout(6000);
      const { data, error, status } = await publicClient
        .from(table)
        .select(fields)
        .eq(publication, publishedValue)
        .order(order, { ascending: true })
        .limit(MAX_ROWS + 1)
        .retry(false)
        .abortSignal(signal);

      httpStatus = status;
      if (error || !Array.isArray(data)) {
        stage = status === 0 ? 'transport' : 'response';
        if (signal.aborted) stage = 'timeout';
        else if (status === 401 && /invalid api key/i.test(error?.message)) stage = 'api-key';
        throw new Error('Public search source unavailable');
      }
      const rows = data.filter(row => row?.[publication] === publishedValue);
      const limited = data.length > MAX_ROWS || rows.length !== data.length;
      return { rows: rows.slice(0, MAX_ROWS), state: limited ? 'limited' : 'ok' };
    })().catch(error => {
      // Never log exception messages, request headers, search terms or returned rows.
      logger.warn?.('Intelligence catalogue unavailable', {
        table, stage, status: Number.isInteger(httpStatus) ? httpStatus : null
      });
      throw error;
    }).finally(() => inFlight.delete(table));
    inFlight.set(table, read);
    return read;
  }

  return async function discover(input, language, sourceFilter) {
    const query = core.cleanQuery(input);
    const plan = core.analyze(query);
    const locale = language === 'ar' ? 'ar' : 'en';
    const filter = core.cleanFilter(sourceFilter);
    const sources = { projects: 'skipped', studyHub: 'skipped', directory: 'skipped' };
    const records = [];
    const jobs = [];

    if (filter === 'all' || filter === 'explore') {
      sources.directory = 'ok';
      records.push(...core.staticRecords(locale));
    }

    function collect(source, promise, adapt) {
      jobs.push(promise.then(({ rows, state }) => {
        records.push(...adapt(rows, locale));
        sources[source] = state;
      }).catch(() => {
        sources[source] = 'unavailable';
      }));
    }

    if (filter === 'all' || filter === 'project') {
      collect('projects', readSource('projects', PROJECT_FIELDS, 'published', true, 'slug'), core.projectRecords);
    }
    if (filter === 'all' || filter === 'study') {
      collect('studyHub', readSource('study_hub_resources', STUDY_FIELDS, 'status', 'published', 'id'), core.studyRecords);
    }

    await Promise.all(jobs);
    return core.searchResponse(query, locale, filter, records, sources, plan);
  };
}

module.exports = { createDiscovery };
