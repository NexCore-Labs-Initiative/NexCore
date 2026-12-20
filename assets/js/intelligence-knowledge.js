(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NexCoreKnowledge = factory();
})(globalThis, function () {
  'use strict';

  const STUDY_ORIGIN = 'https://nexcore-study-hub.vercel.app';
  const keywordGroups = [
    ['physics', 'phys', 'فيزياء', 'الفيزياء'],
    ['mechanics', 'ميكانيكا', 'الميكانيكا'],
    ['calculus', 'كالكولس'],
    ['software', 'برمجيات', 'البرمجيات'],
    ['programming', 'coding', 'برمجة', 'البرمجة'],
    ['math', 'maths', 'mathematics', 'رياضيات'],
    ['computer', 'computers', 'حاسوب', 'حواسيب'],
    ['engineering', 'هندسة'],
    ['chemistry', 'كيمياء'],
    ['biology', 'احياء'],
    ['tool', 'tools', 'اداة', 'ادوات'],
    ['initiative', 'initiatives', 'مبادرة', 'مبادرات'],
    ['account', 'accounts', 'حساب', 'حسابات']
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
    ['history', '/history', 'NexCore history', 'تاريخ NexCore', 'Explore the development history of NexCore Labs.', 'استكشف تاريخ تطوير NexCore Labs.', 'history timeline تاريخ'],
    ['account', '/auth', 'Sign in', 'تسجيل الدخول', 'Access your NexCore account.', 'سجّل الدخول إلى حسابك في NexCore.', 'login account accounts حساب دخول']
  ];


  // Full subject phrases after removing a recognized question or navigation prefix.
  const names = {
    about: 'nexcore|nexcore labs|about nexcore|about|من نحن|عن nexcore',
    study: 'study hub|nexcore study hub|مركز الدراسة|مركز الدراسات|مركز nexcore للدراسة',
    projects: 'project hub|projects hub|projects|project|مشاريع|المشاريع|مركز المشاريع',
    careers: 'careers|team|join|join nexcore|join the team|join nexcore labs|join the nexcore team|انضم|انضم للفريق|انضم الي الفريق|انضم الي nexcore|انضم لnexcore|انضم لفريق nexcore|فرص العمل',
    contribute: 'contribute|volunteer|contribute to nexcore|ساهم|اساهم|اتطوع|اساهم في nexcore|المساهمة',
    guide: 'guide|how to use nexcore|دليل الاستخدام|دليل استخدام nexcore',
    account: 'account|accounts|my account|log in|login|sign in|sign in to nexcore|حسابي|حساب|اسجل الدخول|تسجيل الدخول',
    tools: 'tools|nexcore tools|tools does nexcore provide|ادوات|الادوات|ادوات nexcore',
    initiatives: 'initiatives|nexcore initiatives|مبادرات|المبادرات|مبادرات nexcore',
    faq: 'help|support|faq|الاسئلة الشائعة|الدعم|مساعدة|احصل علي الدعم|get support',
    roadmap: 'roadmap|road map|nexcore roadmap|خارطة الطريق|خريطة الطريق',
    history: 'history|nexcore history|تاريخ nexcore'
  };

  const related = {
    about: ['history', 'roadmap', 'initiatives'],
    careers: ['contribute', 'initiatives', 'about'],
    contribute: ['careers', 'projects', 'initiatives'],
    projects: ['contribute', 'guide', 'study'],
    study: ['projects', 'guide', 'initiatives'],
    account: ['guide', 'faq'], faq: ['guide', 'account'],
    tools: ['guide', 'projects'], initiatives: ['roadmap', 'contribute'],
    roadmap: ['initiatives', 'history'], history: ['about', 'roadmap'],
    guide: ['faq', 'account', 'projects']
  };

  const answers = {
    'submit-project': [
      'Sign in, open Dashboard, choose Create project, then complete your project details.',
      'سجّل الدخول، وافتح لوحة التحكم، واختر «إنشاء المشروع»، ثم أكمل تفاصيل مشروعك.'
    ],
    careers: [
      'Open Careers, review the available roles and select “Apply for this role” for one that fits you.',
      'افتح صفحة الانضمام إلى الفريق، وراجع الفرص المتاحة، ثم اختر الدور المناسب وقدّم طلبك.'
    ],
    about: [
      'NexCore Labs is an independent, student-led platform for the SQU community to discover tools, share projects and collaborate.',
      'NexCore Labs منصة مستقلة يديرها طلاب لخدمة مجتمع جامعة السلطان قابوس، وتتيح اكتشاف الأدوات ومشاركة المشاريع والتعاون.'
    ],
    account: ['Open the sign-in page to access your NexCore account.', 'افتح صفحة تسجيل الدخول للوصول إلى حسابك في NexCore.'],
    faq: ['Check the FAQ for common questions or open the guide for help using NexCore.', 'راجع الأسئلة الشائعة أو افتح دليل الاستخدام للمساعدة في استخدام NexCore.']
  };
  const guides = {
    'submit-project': {
      titles: ['Submitting your project', 'تقديم مشروعك'],
      labels: ['Open Dashboard', 'افتح لوحة التحكم'],
      steps: [
        ['Sign in to your NexCore account.', 'Open your Dashboard and choose “Create project”.', 'Complete your project details.'],
        ['سجّل الدخول إلى حسابك في NexCore.', 'افتح لوحة التحكم واختر «إنشاء المشروع».', 'أكمل تفاصيل مشروعك.']
      ]
    },
    careers: {
      titles: ['Joining the NexCore team', 'الانضمام إلى فريق NexCore'],
      labels: ['Explore open roles', 'استعرض الفرص المتاحة'],
      steps: [
        ['Review the open roles on the Careers page.', 'Choose a role that fits you and select “Apply for this role”.'],
        ['راجع الفرص المتاحة في صفحة الانضمام إلى الفريق.', 'اختر الدور المناسب لك وقدّم طلبك.']
      ]
    },
    study: { labels: ['Open Study Hub', 'افتح مركز الدراسة'] },
    projects: { labels: ['Open Project Hub', 'افتح مركز المشاريع'] },
    about: { labels: ['About the initiative', 'عن المبادرة'] }
  };
  return { STUDY_ORIGIN, directory, keywordGroups, names, answers, related, guides };
});
