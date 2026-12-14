export type DecodedLanguage =
  | 'en'
  | 'hi'
  | 'mr'
  | 'hinglish'
  | 'gu'
  | 'pa'
  | 'bn'
  | 'ta'
  | 'te'
  | 'kn'
  | 'ml'
  | 'ur'
  | 'other';

export type DecodedStyle =
  | 'default'
  | 'short'
  | 'bullets'
  | 'detailed'
  | 'formal'
  | 'kids'
  | 'casual'
  | 'poem'
  | 'table';

export interface DecodedQuestion {
  originalQuery: string;
  language: DecodedLanguage;
  languageLabel: string;
  explicitLanguageRequest: string | null;
  style: DecodedStyle;
  styleLabel: string;
  topics: string[];
  searchKeywords: string[];
  targetUrls: string[];
  isPortalSpecific: boolean;
}

export interface MvaWebsiteSection {
  heading: string;
  text: string;
}

export interface MvaCachedPage {
  url: string;
  path: string;
  title: string;
  description: string;
  sections: MvaWebsiteSection[];
  fullText: string;
  fetchedAt: number;
}

export interface WebsiteSearchHit {
  url: string;
  pageTitle: string;
  heading: string;
  snippet: string;
  score: number;
}

export interface WebsiteSearchResult {
  decoded: DecodedQuestion;
  pagesSearchedCount: number;
  hits: WebsiteSearchHit[];
  sources: Array<{ title: string; url: string }>;
}

const MVA_BASE_URL = 'https://www.mvaburhanpur.com';

export const MVA_SITE_CATALOG: Array<{
  path: string;
  title: string;
  topics: string[];
}> = [
  { path: '/', title: 'Macro Vision Academy Home', topics: ['about', 'highlights', 'overview'] },
  { path: '/about', title: 'About MVA & Leadership', topics: ['about', 'leadership', 'history', 'csr'] },
  { path: '/academics', title: 'Academics & Chronosphere', topics: ['academics', 'chronosphere', 'cbse', 'grades', 'results'] },
  { path: '/admissions', title: 'Admissions & Fee Structure', topics: ['admissions', 'fees', 'vmat', 'scholarship', 'results'] },
  { path: '/life-at-mva', title: 'Life at MVA & Hostels', topics: ['residential', 'hostels', 'food', 'swad', 'medical', 'safety'] },
  { path: '/mandatory-public-disclosure', title: 'Mandatory Public Disclosure', topics: ['disclosure', 'cbse', 'principal', 'tc', 'contact'] },
  { path: '/contact', title: 'Contact & Visit MVA', topics: ['contact', 'address', 'admissions', 'phone'] },
  { path: '/beyond-education', title: 'Beyond Education', topics: ['enrichment', 'chronosphere', 'sports', 'culture'] },
  { path: '/mva-culture', title: 'MVA Culture & Enrichment', topics: ['culture', 'enrichment', 'darbaar', 'maharath'] },
  { path: '/mva-culture/mva-darbaar', title: 'MVA Darbaar Sessions', topics: ['darbaar', 'values', 'leadership', 'culture'] },
  { path: '/mva-culture/v-mat', title: 'V-MAT & Financial Literacy', topics: ['vmat', 'admissions', 'reasoning', 'scholarship'] },
  { path: '/mva-culture/maharath', title: 'Maharath Life Skills Program', topics: ['maharath', 'skills', 'vocational', 'culture'] },
  { path: '/mva-culture/sports-and-athletics', title: 'Sports & Athletics (MacField)', topics: ['sports', 'macfield', 'fitness'] },
  { path: '/mva-culture/zenith-circle', title: 'Zenith Circle Leadership', topics: ['zenith', 'leadership', 'mun', 'debate'] },
  { path: '/mva-culture/performing-arts', title: 'AstraNexus Performing Arts', topics: ['arts', 'music', 'dance', 'drama'] },
  { path: '/mva-culture/art-craft', title: 'The Art Sphere (Art & Craft)', topics: ['arts', 'craft', 'creative'] },
  { path: '/mva-culture/value-based-character', title: 'Value-Based Character', topics: ['values', 'character', 'culture'] },
  { path: '/mva-culture/tours', title: 'Educational Tours & Excursions', topics: ['tours', 'excursions', 'culture'] },
  { path: '/mva-culture/cultural-events', title: 'Cultural & School Events', topics: ['events', 'cultural', 'festivals'] },
  { path: '/mva-culture/community-and-csr', title: 'Community & CSR', topics: ['csr', 'community', 'outreach'] },
  { path: '/alumni', title: 'MVA Global Alumni', topics: ['alumni', 'network', 'countries'] },
  { path: '/careers', title: 'Careers at MVA', topics: ['careers', 'hiring', 'jobs'] },
  { path: '/media-releases', title: 'MVA Media Releases', topics: ['media', 'news', 'press'] },
  { path: '/blog', title: 'MVA Voice & Blogs', topics: ['blog', 'news', 'voice'] },
];

interface SemanticRule {
  topic: string;
  patterns: RegExp[];
  keywords: string[];
  routes: string[];
}

const SEMANTIC_RULES: SemanticRule[] = [
  {
    topic: 'leadership',
    patterns: [
      /\b(principal|vice.?principal|founder|chairman|director|leadership|managing director|chouksey|parmar|monika|sheetal|vibha|pratibha|kaun hai)\b/i,
      /(प्रिंसिपल|प्राचार्य|प्रधानाचार्य|चेयरमैन|संस्थापक|डायरेक्टर|निदेशक|मुख्याध्यापक|कौन हैं|कौन है|कोण आहे)/,
    ],
    keywords: ['principal', 'jasvir', 'parmar', 'anand', 'chouksey', 'manjusha', 'kabir', 'monika', 'founder', 'chairman', 'leadership'],
    routes: ['/about', '/mandatory-public-disclosure', '/academics'],
  },
  {
    topic: 'fees',
    patterns: [
      /\b(fee|fees|tuition|cost|price|charge|charges|payment|upi|utr|hostel fee|registration fee|kitni|kitna|shulk|paisa)\b/i,
      /(फीस|शुल्क|भुगतान|रसीद|खर्च|कितनी|पैसे|रुपये)/,
    ],
    keywords: ['fee', 'fees', 'structure', 'tuition', 'hostel', 'registration', 'annual', 'class', 'amount', 'upi'],
    routes: ['/admissions', '/life-at-mva'],
  },
  {
    topic: 'admissions',
    patterns: [
      /\b(admission|admissions|apply|enroll|enrol|joining|register|registration|entrance|date|eligibility|process|dakhila|pravesh)\b/i,
      /(एडमिशन|प्रवेश|दाखिला|भर्ती|पात्रता|रजिस्ट्रेशन|आवेदन)/,
    ],
    keywords: ['admission', 'admissions', 'register', 'journey', 'assessment', 'january', 'eligibility', 'process', 'apply'],
    routes: ['/admissions', '/contact', '/mva-culture/v-mat'],
  },
  {
    topic: 'vmat',
    patterns: [/\b(v-mat|vmat|mental ability|reasoning|financial literacy|aptitude|scholarship)\b/i, /(वी-मैट|तर्क|स्कॉलरशिप|छात्रवृत्ति)/],
    keywords: ['v-mat', 'vmat', 'vision mental ability', 'reasoning', 'quantitative', 'financial literacy', 'grades 1 to 10'],
    routes: ['/mva-culture/v-mat', '/admissions'],
  },
  {
    topic: 'darbaar',
    patterns: [/\b(darbaar|darbar|anand sir|fortnight session)\b/i, /(दरबार|आनंद सर)/],
    keywords: ['darbaar', 'anand', 'fortnight', 'dialogue', 'character', 'values', 'guidance'],
    routes: ['/mva-culture/mva-darbaar', '/mva-culture'],
  },
  {
    topic: 'maharath',
    patterns: [/\b(maharath|life skills?|vocational|welding|pottery|carpentry)\b/i, /(महारथ|जीवन कौशल|व्यावहारिक)/],
    keywords: ['maharath', 'life skills', 'practical', 'crafts', 'pottery', 'welding', 'self-reliance'],
    routes: ['/mva-culture/maharath', '/mva-culture'],
  },
  {
    topic: 'chronosphere',
    patterns: [/\b(chronosphere|robotics|ai lab|imac|apple|coding|stem|innovation|computer lab)\b/i, /(क्रोनोस्फीयर|रोबोटिक्स|कोडिंग|कंप्यूटर|लैब)/],
    keywords: ['chronosphere', 'apple', 'imac', 'ai', 'robotics', 'coding', 'innovation', 'computer'],
    routes: ['/academics', '/beyond-education'],
  },
  {
    topic: 'academics',
    patterns: [
      /\b(academics?|cbse|syllabus|curriculum|exam|exams|result|results|iit|jee|neet|foreign selection|topper|board|grade group|padhai)\b/i,
      /(अकादमिक|पढ़ाई|सिलेबस|पाठ्यक्रम|परीक्षा|रिजल्ट|परिणाम|बोर्ड)/,
    ],
    keywords: ['academics', 'cbse', 'curriculum', 'jee', 'neet', 'iit', 'results', 'selections', 'grade', 'nep'],
    routes: ['/academics', '/admissions', '/mandatory-public-disclosure'],
  },
  {
    topic: 'residential',
    patterns: [
      /\b(hostel|hostels|boarding|boarder|residential|passion|vista|divine|swad sansad|mess|food|dining|nutrition|meal|laundry|sri taj|warden|rahna|khana)\b/i,
      /(हॉस्टल|छात्रावास|बोर्डिंग|भोजन|खाना|मेस|स्वाद संसद|रहना)/,
    ],
    keywords: ['hostel', 'residential', 'passion', 'vista', 'swad sansad', 'fssai', 'food', 'mess', 'nutrition', 'warden', 'accommodation'],
    routes: ['/life-at-mva', '/admissions'],
  },
  {
    topic: 'safety_medical',
    patterns: [/\b(hospital|medical|doctor|nurse|infirmary|safety|security|cctv|all is well|health|suraksha)\b/i, /(अस्पताल|मेडिकल|स्वास्थ्य|डॉक्टर|सुरक्षा|सीसीटीवी)/],
    keywords: ['hospital', 'all is well', 'medical', 'safety', 'cctv', 'security', 'infirmary', 'nabh'],
    routes: ['/life-at-mva', '/about'],
  },
  {
    topic: 'sports',
    patterns: [/\b(sports?|athletics?|macfield|football|cricket|basketball|swimming|gym|badminton|tennis|khel)\b/i, /(खेल|स्पोर्ट्स|फुटबॉल|क्रिकेट|तैराकी)/],
    keywords: ['sports', 'athletics', 'macfield', 'turf', 'football', 'basketball', 'swimming', 'fitness'],
    routes: ['/mva-culture/sports-and-athletics', '/life-at-mva'],
  },
  {
    topic: 'zenith',
    patterns: [/\b(zenith|mun|mvmun|debate|public speaking|model united nations)\b/i, /(जेनिथ|वाद-विवाद|भाषण)/],
    keywords: ['zenith circle', 'leadership', 'communication', 'confidence', 'teamwork', 'mun', 'debate'],
    routes: ['/mva-culture/zenith-circle', '/mva-culture'],
  },
  {
    topic: 'arts',
    patterns: [/\b(art|craft|astranexus|music|dance|drama|performing arts?|theatre|painting|kala|sangeet|nritya)\b/i, /(कला|संगीत|नृत्य|नाटक)/],
    keywords: ['astranexus', 'performing arts', 'art sphere', 'music', 'dance', 'drama', 'craft'],
    routes: ['/mva-culture/performing-arts', '/mva-culture/art-craft'],
  },
  {
    topic: 'tours_events',
    patterns: [/\b(tour|tours|excursion|trip|exchange|cultural event|annual day|festival|value|character|csr|community)\b/i, /(टूर|भ्रमण|यात्रा|सांस्कृतिक|कार्यक्रम|इवेंट|संस्कार)/],
    keywords: ['tours', 'excursions', 'cultural events', 'community', 'csr', 'character', 'values'],
    routes: ['/mva-culture/tours', '/mva-culture/cultural-events', '/mva-culture/community-and-csr', '/mva-culture/value-based-character'],
  },
  {
    topic: 'disclosure',
    patterns: [/\b(disclosure|mandatory|affiliation|1030178|50156|udise|document|trust|society|tc|transfer certificate)\b/i, /(डिस्क्लोजर|मान्यता|एफिलिएशन|टीसी|दस्तावेज)/],
    keywords: ['mandatory public disclosure', '1030178', '50156', 'affiliation', 'documents', 'transfer certificate', 'cbse'],
    routes: ['/mandatory-public-disclosure', '/about'],
  },
  {
    topic: 'contact',
    patterns: [/\b(contact|address|location|where is|how to reach|visit|phone|mobile|email|helpline|burhanpur|map|direction|kahan)\b/i, /(पता|संपर्क|फोन|ईमेल|कहां|लोकेशन|बुरहानपुर)/],
    keywords: ['contact', 'address', 'burhanpur', 'renuka mata', 'all is well', '450331', 'phone', 'email', 'visit'],
    routes: ['/contact', '/mandatory-public-disclosure'],
  },
  {
    topic: 'alumni',
    patterns: [/\b(alumni|alumnus|old student|former student|graduate|countries)\b/i, /(पूर्व छात्र|एलुमनाई)/],
    keywords: ['alumni', '24+ countries', 'network', 'success stories', 'global'],
    routes: ['/alumni'],
  },
  {
    topic: 'careers',
    patterns: [/\b(career|careers|job|jobs|hiring|vacancy|vacancies|apply for teacher|recruitment|work here|naukri|bharti)\b/i, /(नौकरी|भर्ती|करियर|वैकेंसी|रोजगार)/],
    keywords: ['careers', 'hiring', 'teaching positions', 'administrative positions', 'benefits', 'training'],
    routes: ['/careers'],
  },
  {
    topic: 'media_blog',
    patterns: [/\b(media|news|press|times now|blog|article|story|award|recognition|headline)\b/i, /(मीडिया|खबर|समाचार|ब्लॉग|अवार्ड|सम्मान)/],
    keywords: ['media releases', 'times now', 'educationtimes', 'mva voice', 'blog', 'insights'],
    routes: ['/media-releases', '/blog'],
  },
];

const EXTRA_CROSS_LINGUAL_TERMS: Array<[RegExp, string[]]> = [
  [/(कितने|कुल|संख्या|how many|total)/i, ['students', 'campus', 'acres', 'selections', 'classes']],
  [/(कब|when|date|schedule|timing|समय)/i, ['date', 'january', 'timing', 'hours', '2027']],
  [/(क्या|what|about|बारे में|माहिती|सांगा)/i, ['overview', 'macro vision academy', 'highlights']],
  [/(कैसे|how|process|steps|तरीका|कसे)/i, ['process', 'journey', 'steps', 'how']],
  [/(क्यों|why|special|खास|विशेष|बेस्ट|best)/i, ['why mva', 'stand out', 'best school', 'apple']],
  [/(बुरहानपुर|burhanpur|mp|madhya pradesh)/i, ['burhanpur', 'madhya pradesh', 'campus']],
  [/(स्थापना|founded|established|history|इतिहास|शुरू)/i, ['1998', '2002', 'story', 'journey', 'society']],
  [/(लड़कियों|girls|boys|लड़कों|mulgi|mulga)/i, ['girls', 'boys', 'divine', 'paradise', 'udaan', 'vista', 'passion']],
];

const STOPWORDS = new Set([
  'the', 'is', 'are', 'was', 'were', 'am', 'be', 'been', 'being', 'a', 'an', 'of', 'to', 'in', 'for', 'on', 'with',
  'at', 'by', 'from', 'up', 'about', 'into', 'over', 'after', 'and', 'or', 'but', 'if', 'as', 'what', 'which', 'who',
  'whom', 'when', 'where', 'why', 'how', 'tell', 'me', 'give', 'explain', 'please', 'can', 'you', 'could', 'would',
  'does', 'do', 'did', 'has', 'have', 'had', 'will', 'shall', 'should', 'my', 'your', 'our', 'their', 'this', 'that',
  'these', 'those', 'short', 'brief', 'detailed', 'detail', 'bullets', 'bullet', 'points', 'point', 'list', 'formal',
  'casual', 'simple', 'kids', 'hindi', 'english', 'marathi', 'hinglish', 'language', 'style', 'answer', 'question',
  'mva', 'school', 'academy', 'burhanpur',
]);

const STYLE_LABELS: Record<DecodedStyle, string> = {
  default: 'Clear & helpful',
  short: 'Short & concise',
  bullets: 'Bullet-point list',
  detailed: 'Detailed & thorough',
  formal: 'Formal / official tone',
  kids: 'Simple & easy-to-understand',
  casual: 'Friendly & conversational',
  poem: 'Creative / poetic / story',
  table: 'Structured comparison',
};

const LANGUAGE_LABELS: Record<DecodedLanguage, string> = {
  en: 'English',
  hi: 'Hindi (हिन्दी)',
  mr: 'Marathi (मराठी)',
  hinglish: 'Hinglish',
  gu: 'Gujarati (ગુજરાતી)',
  pa: 'Punjabi (ਪੰਜਾਬੀ)',
  bn: 'Bengali (বাংলা)',
  ta: 'Tamil (தமிழ்)',
  te: 'Telugu (తెలుగు)',
  kn: 'Kannada (ಕನ್ನಡ)',
  ml: 'Malayalam (മലയാളം)',
  ur: 'Urdu (اردو)',
  other: 'User requested language',
};

export function decodeUserQuestion(rawQuery: string, preferredLang?: string): DecodedQuestion {
  const q = rawQuery.trim();
  const lower = q.toLowerCase();

  // 1. Decode language & explicit language request
  let language: DecodedLanguage = 'en';
  let explicitLanguageRequest: string | null = null;

  const explicitLangMatch = q.match(
    /\b(?:in|into|translate(?:\s+to)?|reply\s+in|answer\s+in|write\s+in|speak\s+in)\s+(hindi|english|marathi|hinglish|gujarati|punjabi|bengali|tamil|telugu|kannada|malayalam|urdu|sanskrit|french|spanish|german|japanese|arabic)\b/i
  );

  if (explicitLangMatch) {
    const reqL = explicitLangMatch[1].toLowerCase();
    explicitLanguageRequest = explicitLangMatch[1];
    if (reqL === 'hindi') language = 'hi';
    else if (reqL === 'marathi') language = 'mr';
    else if (reqL === 'hinglish') language = 'hinglish';
    else if (reqL === 'english') language = 'en';
    else if (reqL === 'gujarati') language = 'gu';
    else if (reqL === 'punjabi') language = 'pa';
    else if (reqL === 'bengali') language = 'bn';
    else if (reqL === 'tamil') language = 'ta';
    else if (reqL === 'telugu') language = 'te';
    else if (reqL === 'kannada') language = 'kn';
    else if (reqL === 'malayalam') language = 'ml';
    else if (reqL === 'urdu') language = 'ur';
    else language = 'other';
  } else if (/(हिंदी में|हिन्दी में|hindi me|hindi mein)/i.test(q)) {
    language = 'hi';
    explicitLanguageRequest = 'Hindi';
  } else if (/(मराठीत|मराठी मध्ये|marathi me|marathi madhe)/i.test(q)) {
    language = 'mr';
    explicitLanguageRequest = 'Marathi';
  } else if (/(hinglish me|hinglish mein)/i.test(q)) {
    language = 'hinglish';
    explicitLanguageRequest = 'Hinglish';
  } else if (/[\u0900-\u097F]/.test(q)) {
    language = /(आहे|आहेत|माहिती|किती|कसे|कशी|कसा|सांगा|शाळा|शिक्षक|विद्यार्थी|शुल्क|माझे|माझा|पाहिजे|बद्दल)/.test(q) ? 'mr' : 'hi';
  } else if (/[\u0A80-\u0AFF]/.test(q)) language = 'gu';
  else if (/[\u0A00-\u0A7F]/.test(q)) language = 'pa';
  else if (/[\u0980-\u09FF]/.test(q)) language = 'bn';
  else if (/[\u0B80-\u0BFF]/.test(q)) language = 'ta';
  else if (/[\u0C00-\u0C7F]/.test(q)) language = 'te';
  else if (/[\u0C80-\u0CFF]/.test(q)) language = 'kn';
  else if (/[\u0D00-\u0D7F]/.test(q)) language = 'ml';
  else if (/[\u0600-\u06FF]/.test(q)) language = 'ur';
  else {
    const hinglishHits = (
      lower.match(
        /\b(kya|kaise|kaisa|kaisi|kitna|kitni|kitne|kaun|kahan|kab|batao|bataiye|bataye|chahiye|mera|meri|mere|hamara|humara|humko|mujhe|aap|tum|hain|hai|nahi|karna|kare|karen|milega|hota|hoti|ke liye|kaunsi|konsa|padhai|shikshak|vidyarthi|kaksha|shulk|naam|samjhao|madad|chhoti|chhota|bada|accha)\b/g
      ) || []
    ).length;
    if (hinglishHits >= 1) {
      language = 'hinglish';
    } else if (preferredLang === 'hi' || preferredLang === 'mr' || preferredLang === 'hinglish') {
      language = preferredLang;
    }
  }

  // 2. Decode requested style & tone
  let style: DecodedStyle = 'default';
  if (/\b(poem|poetry|shayari|rhyme|story|kahani|kavita)\b/i.test(lower) || /(कविता|शायरी|कहानी)/.test(q)) {
    style = 'poem';
  } else if (/\b(table|tabular|compare|comparison|difference between|vs\.?)\b/i.test(lower) || /(तालिका|तुलना|अंतर)/.test(q)) {
    style = 'table';
  } else if (/\b(formal|official|letter|email|application|executive summary)\b/i.test(lower) || /(औपचारिक|पत्र|ईमेल)/.test(q)) {
    style = 'formal';
  } else if (/\b(kid|kids|child|children|eli5|like i.?m 5|super simple|very simple|easy words)\b/i.test(lower) || /(बच्चों|आसान शब्दों|सरल भाषा)/.test(q)) {
    style = 'kids';
  } else if (/\b(short|brief|concise|tldr|tl;dr|quick|summarize|summary|one line|1 line|2 lines?|3 lines?|in short)\b/i.test(lower) || /(संक्षेप|छोटा|कम शब्दों|एक लाइन)/.test(q)) {
    style = 'short';
  } else if (/\b(bullet|bullets|bulleted|points|point wise|pointwise|numbered|steps|step-by-step|step by step|list)\b/i.test(lower) || /(पॉइंट्स|बिंदुओं|लिस्ट|सूची)/.test(q)) {
    style = 'bullets';
  } else if (/\b(detail|detailed|elaborate|in depth|complete|comprehensive|full info|everything|explain thoroughly)\b/i.test(lower) || /(विस्तार|पूरी जानकारी|डिटेल)/.test(q)) {
    style = 'detailed';
  } else if (/\b(casual|friendly|fun|cool|emoji|emojis|gen.?z|chill|warm)\b/i.test(lower) || /(दोस्ताना|मजेदार)/.test(q)) {
    style = 'casual';
  }

  // 3. Semantic topic & route decoding
  const topics: string[] = [];
  const keywordSet = new Set<string>();
  const routeScores = new Map<string, number>();

  for (const rule of SEMANTIC_RULES) {
    if (rule.patterns.some((p) => p.test(q))) {
      topics.push(rule.topic);
      rule.keywords.forEach((kw) => keywordSet.add(kw));
      rule.routes.forEach((r, idx) => {
        routeScores.set(r, (routeScores.get(r) || 0) + (idx === 0 ? 5 : 3));
      });
    }
  }

  for (const [rx, terms] of EXTRA_CROSS_LINGUAL_TERMS) {
    if (rx.test(q)) {
      terms.forEach((t) => keywordSet.add(t));
    }
  }

  // Extract ASCII / alphanumeric content tokens from query directly
  const asciiTokens = lower
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((tok) => tok.length >= 3 && !STOPWORDS.has(tok));
  for (const tok of asciiTokens) {
    keywordSet.add(tok);
  }

  // Detect portal/app-specific live DB lookups or UI/section help
  const rawClassSec = q.match(/(?:class|kaksha|grade|कक्षा\s*)?\b(\d{1,2})\s*[-– ]?\s*([A-Ea-e])\b/i);
  const isFalse3dClassMatch = Boolean(
    rawClassSec &&
      rawClassSec[1] === '3' &&
      rawClassSec[2].toUpperCase() === 'D' &&
      !/\b(class|kaksha|grade)\b|कक्षा|[-–]/i.test(rawClassSec[0])
  );
  const isPortalSpecific = Boolean(
    /\b(STU-[A-Z0-9-]+|TCH-\d+|WH-[A-Z]+|ENR-\d+|FEE-\d+)\b/i.test(q) ||
      (Boolean(rawClassSec) && !isFalse3dClassMatch) ||
      /\b(3gb|3 gb|xlsx|upload|wing head|assign teacher|wing teachers?|class shift|shift(?:ing|ed|s)?\s*(?:class|section)|utr|chronosphere feedback|my marks|my attendance|my homework|my timetable|this app|whole app|all\b[^.!?\n]{0,40}\bsections?|every\b[^.!?\n]{0,40}\bsections?|new user|forgot[^.!?\n]{0,20}password|reset[^.!?\n]{0,20}password|school branding|activity logs?|audit logs?|parent enrollment|parent links?|parent login|wing parents?|cloud workspace|cloud db|id card|print slip|parent messages?|teacher messages?|dark mode|voice assistant|navigate|redirect)\b/i.test(
        lower
      )
  );

  // Choose top target routes on mvaburhanpur.com
  const rankedRoutes = [...routeScores.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([r]) => r);

  // Always include key hub pages if topic wasn't narrowed or as secondary enrichment
  const defaultFallbackRoutes = ['/', '/about', '/academics', '/admissions', '/life-at-mva', '/mandatory-public-disclosure', '/contact'];
  for (const r of defaultFallbackRoutes) {
    if (rankedRoutes.length < 4 && !rankedRoutes.includes(r)) {
      rankedRoutes.push(r);
    }
  }

  const targetUrls = rankedRoutes.slice(0, 5).map((r) => `${MVA_BASE_URL}${r === '/' ? '/' : r}`);

  return {
    originalQuery: q,
    language,
    languageLabel: explicitLanguageRequest || LANGUAGE_LABELS[language],
    explicitLanguageRequest,
    style,
    styleLabel: STYLE_LABELS[style],
    topics: topics.length > 0 ? topics : ['general_school_info'],
    searchKeywords: [...keywordSet].slice(0, 18),
    targetUrls,
    isPortalSpecific,
  };
}

// =========================================================================
// SSRF-SAFE OFFICIAL WEBSITE CRAWLER & SEARCH ENGINE (mvaburhanpur.com)
// =========================================================================
const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const pageCache = new Map<string, MvaCachedPage>();
const inFlightFetches = new Map<string, Promise<MvaCachedPage | null>>();
let warmupStarted = false;

export function isAllowedMvaUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    if (parsed.port && parsed.port !== '443') return false;
    const host = parsed.hostname.toLowerCase();
    return host === 'www.mvaburhanpur.com' || host === 'mvaburhanpur.com';
  } catch {
    return false;
  }
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&apos;|&rsquo;|&lsquo;/gi, "'")
    .replace(/&ldquo;|&rdquo;/gi, '"')
    .replace(/&ndash;|&mdash;/gi, '–')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) && code > 0 && code < 1114111 ? String.fromCharCode(code) : ' ';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code < 1114111 ? String.fromCharCode(code) : ' ';
    });
}

function stripTags(html: string): string {
  return decodeHtmlEntities(html.replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

function parseMvaHtmlPage(url: string, html: string): MvaCachedPage {
  const parsed = new URL(url);
  const path = parsed.pathname || '/';
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const metaDescMatch =
    html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i) ||
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["']/i);

  const title = titleMatch ? stripTags(titleMatch[1]) : 'Macro Vision Academy Burhanpur';
  const description = metaDescMatch ? stripTags(metaDescMatch[1]) : '';

  const mainMatch = html.match(/<main[^>]*>([\s\S]*?)<\/main>/i);
  const bodyHtml = (mainMatch ? mainMatch[1] : html)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
    .replace(/<header[\s\S]*?<\/header>/gi, ' ')
    .replace(/<footer[\s\S]*?<\/footer>/gi, ' ')
    .replace(/<form[\s\S]*?<\/form>/gi, ' ');

  // Mark headings and structural line breaks so cards (fee-card, contact cards, stats, accordions) stay readable
  const marked = bodyHtml
    .replace(/<(h[1-4])[^>]*>([\s\S]*?)<\/\1>/gi, (_, _tag, inner) => `\n@@H@@${stripTags(inner)}@@/H@@\n`)
    .replace(/<\/(p|li|tr|div|section|article|blockquote|dt|dd)>/gi, '\n')
    .replace(/<(br|hr)\s*\/?>/gi, '\n')
    .replace(/<\/(td|th|span)>/gi, ' ');

  const plain = decodeHtmlEntities(marked.replace(/<[^>]+>/g, ' '));
  const lines = plain
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(
      (l) =>
        l.length >= 2 &&
        !/^(enquire now|register now|explore more|read more|view all|submit inquiry|select class|select state|select gender|home|about us|academics|enrichment|life at mva|admissions)$/i.test(
          l
        )
    );

  const blocks: MvaWebsiteSection[] = [];
  let currentHeading = title;
  let currentLines: string[] = [];

  const flushBlock = () => {
    if (currentLines.length === 0) return;
    const deduped: string[] = [];
    for (const item of currentLines) {
      if (!deduped.includes(item)) deduped.push(item);
    }
    const text = deduped.join(' · ').replace(/\s*·\s*·+/g, ' · ').trim();
    if (text.length >= 22) {
      // Split oversized sections cleanly into ~950-char chunks under same heading
      if (text.length <= 1050) {
        blocks.push({ heading: currentHeading, text });
      } else {
        let idx = 0;
        while (idx < text.length) {
          blocks.push({ heading: currentHeading, text: text.slice(idx, idx + 950).trim() });
          idx += 900;
        }
      }
    }
    currentLines = [];
  };

  for (const line of lines) {
    const hMatch = line.match(/^@@H@@([\s\S]*?)@@\/H@@$/);
    if (hMatch) {
      flushBlock();
      const nextH = hMatch[1].trim();
      if (nextH.length >= 2) {
        currentHeading = nextH;
      }
    } else {
      currentLines.push(line);
    }
  }
  flushBlock();

  const fullText = blocks.map((b) => `${b.heading}: ${b.text}`).join('\n').slice(0, 12000);
  if (blocks.length === 0 && plain.trim().length > 20) {
    blocks.push({ heading: title, text: plain.replace(/\s+/g, ' ').trim().slice(0, 1000) });
  }

  return {
    url,
    path,
    title,
    description,
    sections: blocks,
    fullText,
    fetchedAt: Date.now(),
  };
}

export async function fetchMvaWebsitePage(rawUrl: string): Promise<MvaCachedPage | null> {
  const normalizedUrl = rawUrl.startsWith('/') ? `${MVA_BASE_URL}${rawUrl}` : rawUrl;
  if (!isAllowedMvaUrl(normalizedUrl)) return null;

  const canonical = new URL(normalizedUrl);
  canonical.hash = '';
  const finalUrl = canonical.toString();

  const cached = pageCache.get(finalUrl);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached;
  }

  const existingFlight = inFlightFetches.get(finalUrl);
  if (existingFlight) return existingFlight;

  const task = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    try {
      const res = await fetch(finalUrl, {
        signal: controller.signal,
        headers: {
          'User-Agent': 'MVA-School-Assistant/1.0 (+https://www.mvaburhanpur.com/)',
          Accept: 'text/html,application/xhtml+xml',
        },
      });
      if (!res.ok) return cached || null;
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('text/html') && !contentType.includes('application/xhtml')) {
        return cached || null;
      }
      const html = await res.text();
      const parsed = parseMvaHtmlPage(finalUrl, html);
      pageCache.set(finalUrl, parsed);
      return parsed;
    } catch {
      return cached || null;
    } finally {
      clearTimeout(timer);
      inFlightFetches.delete(finalUrl);
    }
  })();

  inFlightFetches.set(finalUrl, task);
  return task;
}

function triggerBackgroundSiteWarmup(): void {
  if (warmupStarted) return;
  warmupStarted = true;
  // Slowly pre-warm remaining catalog pages in small concurrent batches so all 24 pages become searchable instantly
  setTimeout(async () => {
    const urls = MVA_SITE_CATALOG.map((c) => `${MVA_BASE_URL}${c.path}`);
    const batchSize = 4;
    for (let i = 0; i < urls.length; i += batchSize) {
      const slice = urls.slice(i, i + batchSize);
      await Promise.allSettled(slice.map((u) => fetchMvaWebsitePage(u)));
    }
  }, 500);
}

export async function searchMvaWebsite(rawQueryOrDecoded: string | DecodedQuestion, customKeywords?: string[]): Promise<WebsiteSearchResult> {
  const decoded =
    typeof rawQueryOrDecoded === 'string' ? decodeUserQuestion(rawQueryOrDecoded) : rawQueryOrDecoded;

  triggerBackgroundSiteWarmup();

  // Fetch highest-relevance target pages immediately in parallel (plus any cached pages already loaded)
  const urlsToFetch = [...decoded.targetUrls];
  if (Array.isArray(customKeywords) && customKeywords.length > 0) {
    const customDecoded = decodeUserQuestion(customKeywords.join(' '));
    for (const u of customDecoded.targetUrls) {
      if (!urlsToFetch.includes(u) && urlsToFetch.length < 6) {
        urlsToFetch.push(u);
      }
    }
  }

  await Promise.allSettled(urlsToFetch.map((u) => fetchMvaWebsitePage(u)));

  const keywords = Array.from(
    new Set([
      ...decoded.searchKeywords,
      ...(customKeywords || []).map((k) => k.toLowerCase().trim()).filter((k) => k.length >= 2),
    ])
  );

  // Score every section across all cached pages
  const candidateHits: WebsiteSearchHit[] = [];
  const seenSnippets = new Set<string>();

  for (const page of pageCache.values()) {
    const catalogMeta = MVA_SITE_CATALOG.find((c) => c.path === page.path);
    const topicBoost = catalogMeta
      ? catalogMeta.topics.filter((t) => decoded.topics.includes(t)).length * 4
      : 0;
    const isTargetUrl = decoded.targetUrls.includes(page.url) ? 3 : 0;
    const pathLower = page.path.toLowerCase();
    const titleLower = page.title.toLowerCase();
    const slugMatchBoost = keywords.some((kw) => kw.length >= 4 && (pathLower.includes(kw) || titleLower.includes(kw))) ? 8 : 0;

    for (const sec of page.sections) {
      const headingLower = sec.heading.toLowerCase();
      const textLower = sec.text.toLowerCase();
      let score = topicBoost + isTargetUrl + slugMatchBoost;

      let kwHits = 0;
      for (const kw of keywords) {
        if (kw.length < 2) continue;
        if (headingLower.includes(kw)) {
          score += 5;
          kwHits++;
        }
        if (textLower.includes(kw)) {
          score += 3;
          kwHits++;
        }
      }

      // Skip totally unrelated boilerplate if zero keyword hits unless it's the direct primary page lead section
      if (kwHits === 0 && isTargetUrl === 0) continue;
      if (kwHits === 0 && sec.text.length < 70) continue;

      const dedupeKey = sec.text.slice(0, 90).toLowerCase();
      if (seenSnippets.has(dedupeKey)) continue;
      seenSnippets.add(dedupeKey);

      candidateHits.push({
        url: page.url,
        pageTitle: page.title,
        heading: sec.heading,
        snippet: sec.text.length > 460 ? `${sec.text.slice(0, 457).trim()}...` : sec.text,
        score,
      });
    }
  }

  candidateHits.sort((a, b) => b.score - a.score);
  const topHits = candidateHits.slice(0, 6);

  const uniqueSources: Array<{ title: string; url: string }> = [];
  for (const h of topHits) {
    if (!uniqueSources.some((s) => s.url === h.url)) {
      uniqueSources.push({ title: h.pageTitle.replace(/\s*\|\s*Macro Vision Academy.*$/i, '').trim() || h.pageTitle, url: h.url });
    }
    if (uniqueSources.length >= 3) break;
  }

  return {
    decoded,
    pagesSearchedCount: pageCache.size,
    hits: topHits,
    sources: uniqueSources,
  };
}
