(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NexCoreIntelligence = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const STUDY_ORIGIN = 'https://nexcore-study-hub.vercel.app';
  const normalize = value => String(value || '').toLowerCase().normalize('NFKC')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي')
    .replace(/[٠-٩]/g, n => String('٠١٢٣٤٥٦٧٨٩'.indexOf(n))).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const groups = [
    ['physics', 'phys', 'فيزياء', 'الفيزياء'], ['mechanics', 'ميكانيكا', 'الميكانيكا'],
    ['calculus', 'تفاضل', 'التفاضل', 'تكامل', 'التكامل', 'كالكولس'],
    ['software', 'programming', 'برمجة', 'البرمجة', 'برمجيات', 'البرمجيات'],
    ['math', 'mathematics', 'رياضيات', 'الرياضيات'], ['chemistry', 'chem', 'كيمياء', 'الكيمياء']
  ];
  const stop = new Set(normalize('find show me i need want a an the for of to could would you we our material resources resource study projects project nexcore labs hub please available about help can how do is where what with and in on get اريد ابحث اعرض لي عن في من الى على كيف اين ما هي هو هل ممكن مواد مصادر موارد دراسية دراسه مشاريع مشروع نكسكور').split(' '));
  function terms(query) {
    const filler = new Set(normalize('explain summarize summarise compare difference differences differ between why should recommend information using it that this how can help does اشرح فسر قارن لخص لماذا الفرق بين معلومات ممكن احتاج اريد مركز الدراسة دراسة مشروعا').split(' '));
    return [...new Set(normalize(query).split(' ').map(t => /^و[\u0600-\u06ff]{3}/.test(t) ? t.slice(1) : t)
      .map(t => t.replace(/^لل(?=[\u0600-\u06ff])/, 'ال').replace(/^ب(?=ال)/, ''))
      .filter(t => t && !stop.has(t) && !filler.has(t)))].slice(0, 10);
  }
  function expandedTerms(query) {
    return [...new Set(terms(query).flatMap(t => groups.find(g => g.includes(t)) || [t]))].slice(0, 30);
  }
  function intent(query, filter = 'all') {
    const q = normalize(query);
    if (/(submit|create|upload|publish|اضيف|اضافه|اضافة|ارفع|نشر|تقديم).*(project|مشروع)|join|contribut|انضم|انضمام|ساهم|مساهم/.test(q)) return 'contribution';
    if (/(where|how.*(get|open)|اين).*(study hub|مركز الدراس[هة])/.test(q)) return 'navigation';
    if (filter === 'study' || /\bstudy\b|\bresources?\b|\bphys\w*\b|\bcalculus\b|ميكانيكا|تفاضل|كالكولس|موارد|مصادر|دراسي/.test(q) && !/\bprojects?\b|مشروع|مشاريع/.test(q)) return 'study';
    if (filter === 'project' || /\bprojects?\b|مشروع|مشاريع/.test(q)) return 'project';
    if (/where|how do|how can|tools|services|اين|كيف|ادوات|خدمات/.test(q)) return 'navigation';
    if (/nexcore|نكسكور/.test(q)) return 'information';
    return 'search';
  }
  function needsAI(query) {
    return /\b(explain|compare|summari[sz]e|why|recommend|difference|should)\b|اشرح|فسر|قارن|لخص|لماذا|الفرق|تنصح/.test(normalize(query));
  }
  const definitions = [
    ['about', 'information', '/index.html#about', 'About NexCore Labs', 'عن NexCore Labs', 'An independent student initiative empowering the SQU community through shared tools, projects and collaboration.', 'مبادرة طلابية مستقلة تمكّن مجتمع جامعة السلطان قابوس من خلال الأدوات والمشاريع والتعاون.', 'mission what is nexcore squ community من نحن جامعة السلطان قابوس مجتمع'],
    ['study', 'navigation', STUDY_ORIGIN + '/', 'NexCore Study Hub', 'مركز NexCore للدراسة', 'Browse the public resource library by course, college, semester and resource type.', 'تصفح مكتبة الموارد حسب المقرر والكلية والفصل الدراسي ونوع المورد.', 'where study hub resources اين مركز الدراسة موارد'],
    ['projects', 'navigation', '/hub.html', 'Project Hub', 'مركز المشاريع', 'Explore published projects from the NexCore community.', 'استكشف المشاريع المنشورة في مجتمع NexCore.', 'discover projects community browse مشاريع مجتمع استكشف'],
    ['submit', 'contribution', '/dashboard.html', 'Submit a project', 'أضف مشروعك', 'Sign in, open your dashboard and create a project. Complete its details and follow the publishing review process.', 'سجّل الدخول وافتح لوحة التحكم لإنشاء مشروعك، ثم أكمل تفاصيله واتبع إجراءات مراجعة النشر.', 'how submit create upload publish project how do i تقديم رفع نشر اضافة اضيف مشروع كيف'],
    ['contribute', 'contribution', '/contribute.html', 'Contribute to NexCore', 'ساهم في NexCore', 'Explore contribution paths and help improve NexCore with code, content or community support.', 'تعرّف على مجالات المساهمة وساعد في تطوير NexCore بالبرمجة أو المحتوى أو دعم المجتمع.', 'contribute contribution volunteer join help could contribute انضم ساهم مساهمة تطوع'],
    ['careers', 'contribution', '/careers.html', 'Join the team', 'انضم إلى الفريق', 'See available NexCore team roles and apply through the careers page.', 'اطّلع على الأدوار المتاحة ضمن فريق NexCore وقدّم طلبك عبر صفحة الانضمام.', 'join team careers roles انضم فريق فرص'],
    ['tools', 'information', '/index.html#tools', 'Core Tools & Systems', 'الأدوات والأنظمة الأساسية', 'Explore technologies used in NexCore projects and workflow, including GitHub, Supabase and Vercel.', 'تعرّف على التقنيات المستخدمة في مشاريع NexCore وسير العمل، مثل GitHub وSupabase وVercel.', 'tools systems services provide ادوات انظمة خدمات'],
    ['initiatives', 'information', '/initiatives.html', 'NexCore initiatives', 'مبادرات NexCore', 'Discover the initiatives and tools being explored and built by NexCore.', 'استكشف المبادرات والأدوات التي يعمل عليها مجتمع NexCore.', 'initiatives tools services مبادرات ادوات خدمات'],
    ['guide', 'navigation', '/how-to-use.html', 'Using NexCore', 'دليل استخدام NexCore', 'Get guidance on accounts, projects and platform features.', 'تعرّف على الحسابات والمشاريع وميزات المنصة.', 'guide help account navigation دليل مساعدة حساب استخدام'],
    ['faq', 'information', '/faq.html', 'Frequently asked questions', 'الأسئلة الشائعة', 'Find answers to common questions about NexCore Labs.', 'اعثر على إجابات الأسئلة الشائعة حول NexCore Labs.', 'faq questions support الاسئلة الشائعة دعم'],
    ['roadmap', 'information', '/roadmap.html', 'NexCore roadmap', 'خارطة طريق NexCore', 'Explore planned improvements and share feedback on the roadmap.', 'تعرّف على التحسينات المخطط لها وشارك ملاحظاتك حول خارطة الطريق.', 'roadmap plans feedback خارطة طريق خطط اقتراحات']
  ];
  function localizeUrl(url, locale) {
    if (locale !== 'ar') return url;
    if (url.startsWith(STUDY_ORIGIN + '/')) return url.replace(STUDY_ORIGIN + '/', STUDY_ORIGIN + '/ar/');
    return url.startsWith('/') ? '/ar' + url : url;
  }
  function staticRecords(locale = 'en') {
    return definitions.map(([id, type, url, en, ar, desc, descAr, keywords]) => ({
      id, type, title: locale === 'ar' ? ar : en, description: locale === 'ar' ? descAr : desc,
      url: localizeUrl(url, locale), source: 'nexcore', searchText: [en, ar, keywords].join(' ')
    }));
  }
  function projectRecords(rows, locale) {
    return rows.filter(p => p.published === true && p.slug && p.name).map(p => ({
      id: 'project:' + p.slug, type: 'project', title: String(p.name).slice(0, 200),
      description: String(p.card_description || '').slice(0, 500),
      url: localizeUrl('/project.html?slug=' + encodeURIComponent(p.slug), locale), source: 'projects',
      meta: String(p.category || ''), searchText: [p.name, p.card_description, p.category].join(' ')
    }));
  }
  function studyRecords(data, locale) {
    if (!Array.isArray(data?.courses) || !Array.isArray(data?.resources)) throw new Error('Invalid study catalogue');
    const courses = new Map(data.courses.map(c => [c.id, c]));
    const localized = (r, key) => locale === 'ar' ? r.translations?.ar?.[key] || r[key + 'Ar'] || r[key] : r[key];
    return data.resources.filter(r => r.id && r.title && courses.has(r.courseId) && (!r.status || r.status === 'approved')).map(r => {
      const c = courses.get(r.courseId);
      return { id: 'study:' + r.id, type: 'study', source: 'studyhub', title: String(localized(r, 'title')).slice(0, 200),
        description: String(localized(r, 'description') || localized(c, 'title') || '').slice(0, 500),
        meta: [c.code, r.semester, r.type, r.format].filter(Boolean).join(' · '),
        url: localizeUrl(STUDY_ORIGIN + '/', locale) + '?q=' + encodeURIComponent(r.title) + '#catalogue',
        searchText: [r.title, r.titleAr, r.description, r.descriptionAr, c.code, c.title, c.titleAr,
          ...(r.topics || []), ...(r.topicsAr || []), ...Object.values(r.translations || {}).flatMap(t => [t.title, t.description, ...(t.topics || [])])].join(' ')
      };
    });
  }
  function search(query, records, filter = 'all') {
    const kind = intent(query, filter), tokens = terms(query), q = normalize(query);
    return records.filter(r => filter === 'all' || (filter === 'explore' ? !['study', 'project'].includes(r.type) : r.type === filter))
      .map(r => {
        const hay = normalize([r.title, r.description, r.meta, r.searchText].join(' '));
        const matches = tokens.filter(t => (groups.find(g => g.includes(t)) || [t]).some(alias => {
          return hay.split(' ').some(word => word === alias || (alias.length >= 3 && word.startsWith(alias)));
        })).length;
        let score = matches * 5;
        if (tokens.length && matches < Math.ceil(tokens.length * 0.6)) return { r, score: -1 };
        if (q && normalize(r.searchText || r.title).includes(q)) score += 12;
        if (r.id === 'study' && /study hub|مركز الدراس[هة]/.test(q)) score += 15;
        if (r.id === 'projects' && /project hub|nexcore projects|مشاريع nexcore|مركز المشاريع/.test(q)) score += 15;
        if (r.type === kind) score += 4;
        if (!tokens.length) score += 1;
        return { r, score };
      }).filter(x => x.score > 0).sort((a, b) => b.score - a.score || a.r.id.localeCompare(b.r.id))
      .slice(0, 12).map(x => x.r);
  }
  function safeUrl(value) {
    try {
      const url = new URL(value, 'https://nexcorelabs.vercel.app');
      if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return '';
      return String(value).startsWith('/') && url.origin === 'https://nexcorelabs.vercel.app' ? url.pathname + url.search + url.hash : url.href;
    } catch { return ''; }
  }
  return { STUDY_ORIGIN, normalize, terms, expandedTerms, intent, needsAI, staticRecords, projectRecords, studyRecords, search, safeUrl };
});
