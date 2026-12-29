/**
 * Generates curated, topic-matched reference links for further study
 * on every Quest lesson step (works both offline/demo and alongside Tavily).
 */

const TRACK_RESOURCES = [
  {
    match: ['python', 'django', 'flask', 'pandas', 'numpy'],
    links: [
      { title: 'Official Python Documentation', url: 'https://docs.python.org/3/tutorial/', kind: 'Docs' },
      { title: 'Real Python — In-Depth Guides', url: 'https://realpython.com/', kind: 'Guide' },
      { title: 'Python Practice on GeeksforGeeks', url: 'https://www.geeksforgeeks.org/python-programming-language/', kind: 'Practice' },
    ],
  },
  {
    match: ['sql', 'database', 'postgres', 'mysql', 'data'],
    links: [
      { title: 'SQLBolt — Interactive SQL Lessons', url: 'https://sqlbolt.com/', kind: 'Practice' },
      { title: 'PostgreSQL Official Documentation', url: 'https://www.postgresql.org/docs/current/tutorial.html', kind: 'Docs' },
      { title: 'Mode SQL Analytics Tutorial', url: 'https://mode.com/sql-tutorial/', kind: 'Guide' },
    ],
  },
  {
    match: ['web', 'html', 'css', 'javascript', 'react', 'frontend', 'node', 'typescript'],
    links: [
      { title: 'MDN Web Docs', url: 'https://developer.mozilla.org/en-US/docs/Learn', kind: 'Docs' },
      { title: 'JavaScript.info — Modern JS Tutorial', url: 'https://javascript.info/', kind: 'Guide' },
      { title: 'React Official Learn Guide', url: 'https://react.dev/learn', kind: 'Docs' },
    ],
  },
  {
    match: ['system design', 'architecture', 'cache', 'redis', 'distributed', 'microservices', 'api'],
    links: [
      { title: 'System Design Primer (GitHub)', url: 'https://github.com/donnemartin/system-design-primer', kind: 'Guide' },
      { title: 'AWS Architecture Center', url: 'https://aws.amazon.com/architecture/', kind: 'Docs' },
      { title: 'High Scalability Case Studies', url: 'https://highscalability.com/', kind: 'Case Study' },
    ],
  },
  {
    match: ['money', 'finance', 'invest', 'budget', 'tax'],
    links: [
      { title: 'Zerodha Varsity — Finance Modules', url: 'https://zerodha.com/varsity/', kind: 'Guide' },
      { title: 'Investopedia — Core Concepts', url: 'https://www.investopedia.com/', kind: 'Reference' },
    ],
  },
];

export function buildReferenceLinks({ skill = '', lessonTitle = '' } = {}) {
  const haystack = `${skill} ${lessonTitle}`.toLowerCase();
  const matched = [];

  for (const group of TRACK_RESOURCES) {
    if (group.match.some((kw) => haystack.includes(kw))) {
      matched.push(...group.links);
    }
  }

  const query = encodeURIComponent(`${skill} ${lessonTitle}`.trim() || 'programming');
  const generic = [
    {
      title: `freeCodeCamp Articles: ${skill || 'Topic'}`,
      url: `https://www.freecodecamp.org/news/search/?query=${query}`,
      kind: 'Articles',
    },
    {
      title: `GeeksforGeeks Study Guide: ${lessonTitle || skill}`,
      url: `https://www.geeksforgeeks.org/search/?gq=${query}`,
      kind: 'Study Guide',
    },
  ];

  const combined = [...matched, ...generic];
  const seen = new Set();
  const deduped = [];
  for (const item of combined) {
    if (!seen.has(item.url)) {
      seen.add(item.url);
      deduped.push(item);
    }
    if (deduped.length >= 4) break;
  }
  return deduped;
}

export function mergeReferenceSources(tavilySources = [], fallbackLinks = []) {
  const seen = new Set();
  const merged = [];
  for (const src of [...(tavilySources || []), ...(fallbackLinks || [])]) {
    if (!src?.url || seen.has(src.url)) continue;
    seen.add(src.url);
    merged.push({
      title: src.title || src.url,
      url: src.url,
      kind: src.kind || 'Reference',
    });
    if (merged.length >= 5) break;
  }
  return merged;
}
