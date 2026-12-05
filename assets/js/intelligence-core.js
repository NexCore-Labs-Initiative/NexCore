(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NexCoreIntelligence = api;
})(globalThis, function () {
  'use strict';

  const STUDY_ORIGIN = 'https://nexcore-study-hub.vercel.app';
  const MAX_QUERY = 200;
  const TYPES = { study: 'study_resource', project: 'project', explore: 'page' };
  const normalize = value => String(value || '').normalize('NFKC').toLowerCase()
    .replace(/[\u064b-\u065f\u0670\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي')
    .replace(/[٠-٩۰-۹]/g, n => String('٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹'.indexOf(n) % 10))
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const cleanQuery = value => typeof value === 'string' ? value.replace(/\0/g, '').trim().slice(0, MAX_QUERY) : '';
  const cleanFilter = value => typeof value === 'string' && Object.hasOwn(TYPES, value) ? value : 'all';
  const words = value => normalize(value).split(' ').filter(Boolean);
  const stop = new Set(words('find show me i need want a an the for of to could would you we our material resources resource study projects project please available about can how do is where what with and in on get اريد احتاج ابحث اعرض لي عن في من الى على كيف اين ما هي هو هل ممكن مواد مصادر موارد دراسية دراسة مشاريع مشروع'));
  const keywordGroups = [
    ['physics', 'phys', 'فيزياء', 'الفيزياء'],
    ['mechanics', 'ميكانيكا', 'الميكانيكا'],
    ['calculus', 'كالكولس'],
    ['software', 'برمجيات', 'البرمجيات'],
    ['programming', 'برمجة', 'البرمجة']
  ];

  const directory = [
    ['about', '/index.html#about', 'About NexCore Labs', 'عن NexCore Labs', 'An independent student initiative for the SQU community.', 'مبادرة طلابية مستقلة تخدم مجتمع جامعة السلطان قابوس.', 'mission community من نحن مجتمع'],
    ['study', STUDY_ORIGIN + '/', 'NexCore Study Hub', 'مركز NexCore للدراسة', 'Browse the public resource library by course or topic.', 'تصفّح مكتبة الموارد العامة حسب المقرر أو الموضوع.', 'Study Hub مركز الدراسة'],
    ['projects', '/hub', 'Project Hub', 'مركز المشاريع', 'Explore published projects from the NexCore community.', 'استكشف المشاريع المنشورة في مجتمع NexCore.', 'projects مشاريع'],
    ['contribute', '/contribute', 'Contribute to NexCore', 'ساهم في NexCore', 'Explore ways to contribute through code, content or community support.', 'تعرّف على طرق المساهمة بالبرمجة أو المحتوى أو دعم المجتمع.', 'contribute volunteer ساهم اساهم مساهمة تطوع'],
    ['careers', '/careers', 'Join the team', 'انضم إلى الفريق', 'See available NexCore team roles.', 'اطّلع على الأدوار المتاحة ضمن فريق NexCore.', 'join team careers roles انضم فريق فرص'],
    ['tools', '/index.html#tools', 'Core Tools & Systems', 'الأدوات والأنظمة الأساسية', 'Explore the technologies used in NexCore projects.', 'تعرّف على التقنيات المستخدمة في مشاريع NexCore.', 'tools systems ادوات انظمة'],
    ['initiatives', '/initiatives', 'NexCore initiatives', 'مبادرات NexCore', 'Discover the initiatives being built by NexCore.', 'استكشف المبادرات التي يعمل عليها مجتمع NexCore.', 'initiatives مبادرات'],
    ['guide', '/how-to-use', 'How to Use NexCore', 'دليل استخدام NexCore', 'Get guidance on accounts, projects and platform features.', 'تعرّف على الحسابات والمشاريع وميزات المنصة.', 'guide help account دليل مساعدة حساب استخدام'],
    ['faq', '/faq', 'Frequently asked questions', 'الأسئلة الشائعة', 'Find answers to common questions about NexCore Labs.', 'اعثر على إجابات الأسئلة الشائعة حول NexCore Labs.', 'faq support الاسئلة الشائعة دعم'],
    ['roadmap', '/roadmap', 'NexCore roadmap', 'خارطة طريق NexCore', 'Explore planned improvements and share feedback.', 'تعرّف على التحسينات المخطط لها وشارك ملاحظاتك.', 'roadmap plans feedback خارطة طريق خطط اقتراحات'],
    ['history', '/history', 'NexCore history', 'تاريخ NexCore', 'Explore the development history of NexCore Labs.', 'استكشف تاريخ تطوير NexCore Labs.', 'history timeline تاريخ']
  ];

  const submitVariants = new Set([
    'How do I submit a project?', 'How do I submit my project?',
    'كيف أرسل مشروعي؟', 'كيف أضيف مشروعًا؟'
  ].map(normalize));

  function localizeUrl(url, locale) {
    if (locale !== 'ar') return url;
    if (url.startsWith(STUDY_ORIGIN + '/')) return url.replace(STUDY_ORIGIN + '/', STUDY_ORIGIN + '/ar/');
    return url.startsWith('/') ? '/ar' + url : url;
  }

  function faqAnswer(query, locale) {
    if (!submitVariants.has(normalize(query))) return null;
    return {
      id: 'submit-project',
      text: locale === 'ar'
        ? 'سجّل الدخول، وافتح لوحة التحكم، واختر «إنشاء المشروع»، ثم أكمل تفاصيل مشروعك.'
        : 'Sign in, open Dashboard, choose Create project, then complete your project details.',
      url: localizeUrl('/dashboard', locale)
    };
  }

  function staticRecords(locale) {
    return directory.map(([id, url, en, ar, desc, descAr, keywords]) => ({
      id: 'page:' + id,
      type: 'page',
      title: locale === 'ar' ? ar : en,
      description: locale === 'ar' ? descAr : desc,
      url: localizeUrl(url, locale),
      titles: [en, ar],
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
      keywords: [row.card_description, row.category].join(' ')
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
        keywords: [row.description, row.description_ar, row.description_en, row.topics, row.topics_ar, row.topics_en].flat().join(' ')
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

  function score(record, phrase, terms) {
    if (!phrase) return 1;
    const meaningfulPhrase = terms.join(' ');
    const code = normalize(record.courseCode).replaceAll(' ', '');
    if (code && [phrase, meaningfulPhrase].some(value => value.replaceAll(' ', '') === code)) return 4;
    const titles = record.titles.map(normalize).filter(Boolean);
    if (titles.some(title => title === phrase || title === meaningfulPhrase)) return 3;
    if (record.aliases?.some(alias => [phrase, meaningfulPhrase].includes(alias))) return 2;
    if (!terms.length) return 0;

    const haystack = new Set(words([...record.titles, ...(record.aliases || []), record.keywords, code].join(' ')));
    return terms.every(term => (keywordGroups.find(group => group.includes(term)) || [term]).some(word => haystack.has(word))) ? 1 : 0;
  }

  function search(query, records, filter = 'all') {
    const phrase = normalize(query);
    if (query && !phrase) return [];
    const terms = words(phrase).filter((word, index, all) =>
      !stop.has(word) || (word === 'i' && index > 0 && !stop.has(all[index - 1])));
    return records
      .filter(record => filter === 'all' || record.type === TYPES[filter])
      .map(record => ({ record, rank: score(record, phrase, terms) }))
      .filter(item => item.rank > 0)
      .sort((a, b) => b.rank - a.rank
        || Number(a.record.type === 'page') - Number(b.record.type === 'page')
        || a.record.id.localeCompare(b.record.id))
      .slice(0, 12)
      .map(({ record: { id, type, title, description, url, courseCode } }) => ({
        id, type, title, description: description.slice(0, 500), url, ...(courseCode && { courseCode })
      }));
  }

  function searchResponse(query, locale, filter, records, sources) {
    const answer = faqAnswer(query, locale);
    const results = search(query, records, filter);
    const states = Object.values(sources);
    const failed = states.includes('unavailable');
    const limited = states.includes('limited');
    const useful = answer || results.length > 0;
    let status = useful ? 'ok' : 'no_match';
    if (failed || limited) status = failed && !useful ? 'unavailable' : 'partial';
    return { status, answer, results, sources };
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

  return { MAX_QUERY, cleanQuery, cleanFilter, staticRecords, projectRecords, studyRecords, searchResponse, safeUrl };
});
