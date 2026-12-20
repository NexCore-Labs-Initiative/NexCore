(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./intelligence-knowledge'));
  else root.NexCoreIntelligence = factory(root.NexCoreKnowledge);
})(globalThis, function (knowledge) {
  'use strict';

  const { STUDY_ORIGIN, directory, names, keywordGroups, answers, related } = knowledge;
  const MAX_QUERY = 200;
  const TYPES = { study: 'study_resource', project: 'project', explore: 'page' };
  const normalize = value => String(value || '').normalize('NFKC').toLowerCase()
    .replace(/[\u064b-\u065f\u0670\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي')
    .replace(/[٠-٩۰-۹]/g, n => String('٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹'.indexOf(n) % 10))
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const cleanQuery = value => typeof value === 'string' ? value.replace(/\0/g, '').trim().slice(0, MAX_QUERY) : '';
  const cleanFilter = value => typeof value === 'string' && Object.hasOwn(TYPES, value) ? value : 'all';
  const words = value => normalize(value).split(' ').filter(Boolean);
  const variants = new Map();
  for (const group of keywordGroups) {
    for (const word of group) variants.set(normalize(word), group[0]);
  }
  const destinations = new Map();
  for (const [id, phrases] of Object.entries(names)) {
    for (const name of phrases.split('|')) destinations.set(normalize(name), id);
  }

  const projectWords = new Set(words('projects project مشاريع مشروع مشروعي المشاريع المشروع'));
  const studyWords = new Set(words('study resource resources note notes materials material course courses ملخص ملخصات مصادر موارد مواد دراسية دراسة مقرر مقررات مذكرات'));
  const stop = new Set(words('find show me i need want a an the for of to could would you we our my please available about can how do is where what with and in on get open اريد ابغي احتاج ابحث اعرض لي عن في من الى على كيف اين وين ما هي هو هل ممكن'));
  const submission = /^(?:(?:submit|publish|add|create|upload) (?:a |my |the )?project(?: (?:to|on) nexcore)?|(?:ارسل|اقدم|اضيف|انشر|ارفع|تقديم|ارسال|اضافة|نشر) (?:مشروعي|مشروع|مشروعا|المشروع)(?: في nexcore)?)$/;
  const prefix = /^(?:how (?:do i|can i|to)|can i|i want to|i need to|where (?:is|can i find)|what (?:is|are)|what|show me|find|open|take me to|كيف يمكنني|كيف اقدر|كيف|ابغي|اريد ان|اريد|وين|اين|ما هو|ما هي|ما|افتح|اعرض لي) /;

  function analyze(query) {
    const phrase = normalize(query).replace(/(^| )(?:نكست كور|نكس كور|نكسكور|نكستكور|nex core)(?= |$)/g, '$1nexcore');
    const subject = phrase.replace(prefix, '').replace(/^the /, '');
    const submit = submission.test(subject);
    const page = destinations.get(phrase) || destinations.get(subject);
    const code = phrase.match(/(?:^| )([a-z]{3,5}) ?(\d{4})(?= |$)/);
    const tokens = words(phrase);
    const project = tokens.some(t => projectWords.has(t));
    const study = tokens.some(t => studyWords.has(t));
    let intent = 'information';
    if (submit || page === 'account' || page === 'faq') intent = 'assistance';
    else if (page === 'careers' || page === 'contribute') intent = 'contribution';
    else if (page === 'projects' && projectWords.has(subject)) intent = 'projects';
    else if (page && !/^(what |ما )/.test(phrase)) intent = 'navigation';
    else if (code || (study && !project)) intent = 'study';
    else if (project) intent = 'projects';

    const terms = tokens.filter((word, i) =>
      !projectWords.has(word) && !studyWords.has(word) &&
      (!stop.has(word) || (word === 'i' && i > 0 && !stop.has(tokens[i - 1]))));
    return { phrase, subject, page, submit, intent, terms, code: code ? code[1] + code[2] : '' };
  }

  function faqAnswer(plan, locale, pages) {
    const { submit, page, phrase, subject } = plan;
    if (!submit && (!page || (phrase === subject && !/^(join |انضم |contribute|ساهم|اساهم|من نحن)/.test(subject)))) return null;
    const id = submit ? 'submit-project' : page;
    const guide = knowledge.guides[id];
    const language = locale === 'ar' ? 1 : 0;
    const target = pages.get(page);
    return {
      id, text: answers[id]?.[language] || target.description,
      title: guide?.titles?.[language] || target.title,
      steps: guide?.steps?.[language],
      label: guide?.labels?.[language] || target.title,
      url: submit ? localizeUrl('/dashboard', locale) : target.url
    };
  }

  function localizeUrl(url, locale) {
    if (locale !== 'ar') return url;
    if (url.startsWith(STUDY_ORIGIN + '/')) return url.replace(STUDY_ORIGIN + '/', STUDY_ORIGIN + '/ar/');
    return url.startsWith('/') ? '/ar' + url : url;
  }

  function staticRecords(locale) {
    return directory.map(([id, url, en, ar, desc, descAr, keywords]) => ({
      id: 'page:' + id,
      type: 'page',
      title: locale === 'ar' ? ar : en,
      description: locale === 'ar' ? descAr : desc,
      url: localizeUrl(url, locale),
      titles: [en, ar],
      descriptions: [desc, descAr].join(" "),
      keywords
    }));
  }

  function projectRecords(rows, locale) {
    return rows.filter(row => row?.published === true && row.slug && row.name).map(row => ({
      id: 'project:' + row.slug,
      type: 'project',
      title: row.name,
      description: row.card_description || '',
      url: localizeUrl('/project.html?slug=' + encodeURIComponent(row.slug), locale),
      titles: [row.name],
      keywords: row.category
    }));
  }

  function studyRecords(rows, locale) {
    return rows.filter(row => row?.status === 'published' && row.id && row.title && row.study_hub_courses?.code).map(row => {
      const course = row.study_hub_courses;
      const translation = locale === 'ar'
        ? [row.title_ar, row.description_ar]
        : [row.title_en, row.description_en];
      return {
        id: 'study:' + row.id,
        type: 'study_resource',
        title: translation[0] || row.title,
        description: translation[1] || row.description || '',
        url: localizeUrl(STUDY_ORIGIN + '/', locale) + '?q=' + encodeURIComponent(row.title) + '#catalogue',
        courseCode: course.code,
        titles: [row.title, row.title_ar, row.title_en, course.title, course.title_ar],
        aliases: [course.title, course.title_ar].map(numberedTitleAlias).filter(Boolean),
        descriptions: [row.description, row.description_ar, row.description_en].join(" "),
        keywords: [row.topics, row.topics_ar, row.topics_en].flat().join(' ')
      };
    });
  }

  // Alternate numerals are derived from the verified title of this course only.
  function numberedTitleAlias(title) {
    const match = normalize(title).match(/^(.+) (i|ii|iii|iv|v|[1-5])$/);
    if (!match) return '';
    const [, name, suffix] = match;
    const numerals = ['i', 'ii', 'iii', 'iv', 'v'];
    if (numerals.includes(suffix)) return name + ' ' + (numerals.indexOf(suffix) + 1);
    return /^[a-z0-9 ]+$/.test(name) ? name + ' ' + numerals[Number(suffix) - 1] : '';
  }

  function canonical(word) {
    const bare = word.replace(/^(?:وال|بال|لل|ال)(?=.{3})/, '');
    return variants.get(word) || variants.get(bare) || bare;
  }

  // A single insertion, deletion, substitution or adjacent transposition.
  function near(a, b) {
    if (Math.abs(a.length - b.length) > 1) return false;
    if (a.length < b.length) return near(b, a);
    let i = 0;
    while (i < a.length && a[i] === b[i]) i++;
    if (a.length !== b.length) return a.slice(i + 1) === b.slice(i);
    return a.slice(i + 1) === b.slice(i + 1) ||
      (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  }

  function indexRecord(record) {
    const titles = record.titles.map(normalize).filter(Boolean);
    const field = value => new Set(words(value).map(canonical));
    return {
      record, titles,
      fields: [field([...titles, ...(record.aliases || [])].join(' ')),
        field(record.keywords), field(record.descriptions || record.description)]
    };
  }

  function rank(entry, plan, terms) {
    const { record, titles, fields } = entry;
    const { phrase, subject, page, code, intent, submit } = plan;
    if (!phrase) return 1;
    if (code) return normalize(record.courseCode).replaceAll(' ', '') === code ? 120 : 0;
    if (submit) return record.id === 'page:guide' ? 85 : 0;
    if (page && record.id === 'page:' + page) return 100;
    if (page) return page === 'projects' && record.type === 'project' ? 30 : 0;
    const phrases = [phrase, subject, plan.terms.join(' ')].filter(Boolean);
    const exact = titles.some(title => phrases.includes(title));
    const alias = record.aliases?.some(name => phrases.includes(name));
    const preferred = (intent === 'projects' && record.type === 'project') ||
      (intent === 'study' && record.type === 'study_resource');
    if (exact || alias) return (exact ? 100 : 85) + (preferred ? 30 : 0);
    if (!terms.length) return preferred ? 30 : 0;

    let points = 0;
    let hits = 0;
    for (const term of terms) {
      const at = fields.findIndex(field => field.has(term));
      if (at < 0) {
        if (/\d/.test(term) || /^(i|ii|iii|iv|v)$/.test(term)) return 0;
        continue;
      }
      points += [40, 25, 15][at];
      hits++;
    }
    if (!hits || hits * 2 < terms.length) return 0;
    return Math.max(1, points / terms.length - 10 * (terms.length - hits) + (preferred ? 30 : 0));
  }

  function search(plan, records, filter) {
    const entries = records.filter(record => filter === 'all' || record.type === TYPES[filter]).map(indexRecord);
    const terms = [...new Set(plan.terms.map(canonical))];
    function scored(tokens, penalty) {
      return entries.map(entry => ({ record: entry.record, score: rank(entry, plan, tokens) }))
        .filter(item => item.score > 0)
        .map(item => ({ ...item, score: item.score - penalty }));
    }
    let matches = scored(terms, 0);
    if (!matches.length && !plan.code && !plan.page && !plan.submit) {
      // Only correct known subject vocabulary, never actions, identifiers or FAQ triggers.
      const corrected = terms.map(term => {
        if (!/^\p{L}{5,}$/u.test(term) || variants.has(term)) return term;
        const candidates = new Set();
        for (const [word, key] of variants) {
          if (word.length >= 5 && near(term, word)) candidates.add(key);
        }
        return candidates.size === 1 ? [...candidates][0] : term;
      });
      if (corrected.some((term, i) => term !== terms[i])) matches = scored(corrected, 15);
    }
    return matches.sort((a, b) => b.score - a.score || a.record.id.localeCompare(b.record.id))
      .slice(0, 12)
      .map(({ record: { id, type, title, description, url, courseCode } }) => ({
        id, type, title, description: description.slice(0, 500), url, ...(courseCode && { courseCode })
      }));
  }

  function suggestions(plan, results, pages, sources) {
    const picks = [];
    function add(item) {
      if (item && !picks.some(pick => pick.url === item.url)) {
        picks.push({ title: item.title, url: item.url });
      }
    }
    const incomplete = state => state === 'unavailable' || state === 'limited';
    if (incomplete(sources.studyHub)) add(pages.get('study'));
    if (incomplete(sources.projects)) add(pages.get('projects'));
    if (plan.intent === 'study') {
      add(pages.get('study'));
      add(results.find(item => item.type === 'project'));
    }
    const keys = plan.submit ? ['guide', 'projects', 'contribute'] :
      related[plan.page] || (plan.intent === 'projects' ? ['projects', 'contribute', 'study'] : ['study', 'projects', 'guide']);
    keys.forEach(key => add(pages.get(key)));
    return picks.slice(0, 3);
  }

  function searchResponse(query, locale, filter, records, sources, plan = analyze(query)) {
    const pages = new Map(staticRecords(locale).map(page => [page.id.slice(5), page]));
    const answer = faqAnswer(plan, locale, pages);
    const results = query && !plan.phrase ? [] : search(plan, records, filter);
    const states = Object.values(sources);
    const failed = states.includes('unavailable');
    const limited = states.includes('limited');
    const useful = answer || results.length > 0;
    let status = useful ? 'ok' : 'no_match';
    if (failed || limited) status = failed && !useful ? 'unavailable' : 'partial';
    return { status, answer, results, sources, intent: plan.intent, suggestions: suggestions(plan, results, pages, sources) };
  }

  function safeUrl(value) {
    if (!value) return '';
    try {
      const base = 'https://nexcorelabs.vercel.app';
      const url = new URL(value, base);
      if (url.username || url.password || ![base, STUDY_ORIGIN].includes(url.origin)) return '';
      return url.origin === base ? url.pathname + url.search + url.hash : url.href;
    } catch {
      return '';
    }
  }

  return { MAX_QUERY, cleanQuery, cleanFilter, analyze, staticRecords, projectRecords, studyRecords, searchResponse, safeUrl };
});
