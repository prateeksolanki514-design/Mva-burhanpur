export interface FeeSchedulePreset {
  id: string;
  label: string;
  invoiceTitle: string;
  category: 'Tuition' | 'Annual' | 'Hostel' | 'Lab' | 'Transport';
  amount: number;
  notes: string;
}

export const MVA_HOSTEL_OPTIONS: string[] = [
  'None (Day Scholar)',
  'Vision Divine Hostel & Girls Wing (Girls · Est. 2023)',
  'Vision Petals Hostel (Boys · Est. 2014)',
  'Vision Paradise Hostel (Boys · Est. 2007)',
  'Vision Passion Hostel (Boys · Est. 2017)',
  'Vision Udaan Hostel (Boys · Classes 5–8)',
  'Vision Vista (Staff Stay & Girls Classes)',
];

export const MVA_OFFICIAL_FEE_PRESETS_2027_28: FeeSchedulePreset[] = [
  {
    id: 'reg-fee',
    label: 'Admission Registration',
    invoiceTitle: 'Admission Registration Fee (2027–28)',
    category: 'Annual',
    amount: 15000,
    notes: 'One-time non-refundable entrance registration fee',
  },
  {
    id: 'cls-1',
    label: 'Class 1 Annual Tuition',
    invoiceTitle: 'Annual School Tuition Fee · Class 1 (2027–28)',
    category: 'Tuition',
    amount: 99000,
    notes: 'Mantra Wing · Primary Foundational Program',
  },
  {
    id: 'cls-2-4',
    label: 'Classes 2–4 Annual Tuition',
    invoiceTitle: 'Annual School Tuition Fee · Classes 2–4 (2027–28)',
    category: 'Tuition',
    amount: 109000,
    notes: 'Mantra Wing · CBSE & iPad-enabled learning',
  },
  {
    id: 'cls-5-8',
    label: 'Classes 5–8 Annual Tuition',
    invoiceTitle: 'Annual School Tuition Fee · Classes 5–8 (2027–28)',
    category: 'Tuition',
    amount: 132000,
    notes: 'Primary/Middle School + Chronosphere Coding Track',
  },
  {
    id: 'cls-9-10',
    label: 'Classes 9–10 Annual Tuition',
    invoiceTitle: 'Annual School Tuition Fee · Classes 9–10 (2027–28)',
    category: 'Tuition',
    amount: 175000,
    notes: 'Secondary CBSE Board & Foundation Prep',
  },
  {
    id: 'cls-11-12-comm',
    label: 'Classes 11–12 Commerce',
    invoiceTitle: 'Annual School Tuition Fee · Classes 11–12 Commerce (2027–28)',
    category: 'Tuition',
    amount: 180000,
    notes: 'Senior Secondary Commerce + CA-CPT/CLAT Support',
  },
  {
    id: 'cls-11-12-sci',
    label: 'Classes 11–12 Science',
    invoiceTitle: 'Annual School Tuition Fee · Classes 11–12 Science (2027–28)',
    category: 'Tuition',
    amount: 215000,
    notes: 'Senior Secondary Science + Integrated IIT-JEE/NEET',
  },
  {
    id: 'hostel-annual',
    label: 'Annual Hostel & Mess',
    invoiceTitle: 'Annual Residential Hostel, Swad Sansad Mess & Laundry Fee (2027–28)',
    category: 'Hostel',
    amount: 260000,
    notes: 'Applies to residential boarders (Classes 5–12) in addition to school fee',
  },
];

export const MVA_DISCLOSURE_FACTS = {
  institutionName: 'Macro Vision Academy (MVA), Burhanpur',
  societyName: 'Anand Educational Technical and Vocational Society (AETVS)',
  establishedYear: '2002 (Residential campus since 2007; origins 1998)',
  cbseAffiliationNo: '1030178',
  schoolCode: '50156',
  appleDistinction: 'Apple Distinguished School (since 2015) · 1:1 iPad Learning',
  campusSize: '50+ Acre Co-educational CBSE Day & Residential Campus',
  address: 'Renuka Mata Road, Near All Is Well Hospital, Hatnur, Burhanpur, Madhya Pradesh – 450331',
  officeHours: '9:00 AM – 6:00 PM',
  phones: {
    admissions: '+91 93025 11111 / +91 93001 10033',
    general: '+91 77250 44544',
    careers: '+91 70493 11488',
  },
  emails: {
    general: 'contactus@mvaburhanpur.com',
    principal: 'principal@mvaburhanpur.com',
    careers: 'cv@mvaburhanpur.com',
  },
  moolMantra:
    'Parishram. Parishram. Parishram aur itna parishram ki chah karke bhi aap galat na kar payein.',
  tagline: 'Beyond the Curriculum. Expanding Horizons. Outshine.',
  foundersBelief: 'Where a child comes from does not define where s/he can go in life.',
};

export const MVA_LEADERSHIP = [
  {
    name: 'Shri Anand Prakash Chouksey',
    role: 'Founder & Chairman',
    note: '25th International Mother Teresa Awardee; leads AETVS & All Is Well Multispeciality Hospital (est. 2017).',
  },
  {
    name: 'Mrs. Manjusha Chouksey (Manju Ma’am)',
    role: 'Founder, Academic Director & Society President',
    note: 'M.Sc. Botany Gold Medalist; leads competitive exam wing & FSSAI Swad Sansad mess; Times Women Achievers Award 2023.',
  },
  {
    name: 'Mr. Kabir Chouksey',
    role: 'Managing Director & Treasurer',
    note: 'Australian National University grad; leads Chronosphere Robogen Ltd. AI/Robotics hub & Sri Taj Farms.',
  },
  {
    name: 'Mrs. Devanshi Chouksey',
    role: 'Director',
    note: 'Institutional strategy, student wellness, and campus leadership.',
  },
  {
    name: 'Ms. Antra Chouksey',
    role: 'Education Development Manager & HOD Commerce',
    note: 'UCL IOE Master’s graduate; curriculum innovation and commerce leadership.',
  },
  {
    name: 'Mr. Jasvir Singh Parmar',
    role: 'Principal (M.A., B.Ed.)',
    note: '32+ years of academic leadership across CBSE schools and senior wings.',
  },
  {
    name: 'Mrs. Monika Agrawal',
    role: 'Vice-Principal',
    note: '25+ years experience; Academic & Paradise Wing (Classes 9–10 Boys) Head.',
  },
  {
    name: 'Mrs. Vibha Jetly / Mrs. Pratibha Nair / Mrs. Sheetal Popli',
    role: 'Deputy Principals (Wing Heads)',
    note: 'Leading Petals (6–8), Divine Girls (6–12), and Mantra Primary (1–5) wings respectively (22–24+ yrs experience).',
  },
  {
    name: 'Mr. Vijay Sukhwani / Dr. Santosh Siloriya / Dr. Arun Sharma / Mr. Gaurav Chhabra',
    role: 'Senior Executives',
    note: 'COO, Head of Biology, Chief Residential Warden (23+ yrs), and Head of Training & Development.',
  },
];

export const MVA_RESIDENTIAL_WINGS = [
  {
    name: 'Vision Divine (Girls Hostel & Girls Academic Wing)',
    scope: 'Girls Hostel & Girls Classes 6–12 · Est. 2023',
    capacity: '720+ Girls · 162+ AC Rooms & Girls Classrooms',
    highlights: 'Combined Girls Hostel and Girls Academic Wing with 24×7 monitoring, dedicated wardens, in-house salon, and fresh fruit shop.',
  },
  {
    name: 'Vision Petals Hostel',
    scope: 'Boys Hostel · Est. 2014',
    capacity: '96+ Cozy Rooms · 16+ Elevated Classrooms',
    highlights: 'Interactive Flat Panels (IFPs) integrated directly alongside residential living.',
  },
  {
    name: 'Vision Paradise Hostel',
    scope: 'Boys Hostel · Est. 2007',
    capacity: '60 Cozy Rooms',
    highlights: 'Rectangular heritage courtyard structure with circular gardens; alumni favourite.',
  },
  {
    name: 'Vision Passion Hostel',
    scope: 'Central Campus Boys Hostel · Est. 2017',
    capacity: '84 Residential Spaces',
    highlights: 'Built over a campus pond with glass-walled modern classrooms for focused study.',
  },
  {
    name: 'Vision Udaan Hostel',
    scope: 'Boys · Classes 5–8 Hub (2006–2013)',
    capacity: '49 Rooms',
    highlights: 'High-discipline competitive foundation environment for middle-school scholars.',
  },
  {
    name: 'Vision Vista',
    scope: 'Staff Stay & Classes of Girls (beside Josh Club)',
    capacity: 'Faculty Residences + Girls Classrooms',
    highlights: 'Located directly beside Josh Club, housing faculty staff residences, dedicated girls classrooms, Boxing Arena, and science lab.',
  },
];

export const MVA_CULTURE_PROGRAMS = [
  {
    title: 'Chronosphere Innovation (AI & Robotics)',
    desc: '18,000+ sq ft creativity hub with 500+ iMacs. Classes 6–8 learn programming, animation, cyber safety & business; Classes 9–12 master Data Science, AI/ML, Robotics, Game Dev & earn AWS / HCL-Jigsaw credentials.',
  },
  {
    title: 'MVA Darbaar & Fortnight Sessions',
    desc: 'Signature fortnight mentorship led by Shri Anand Prakash Chouksey Sir (35+ years tradition), shaping character, empathy, clarity of thought, and resilience.',
  },
  {
    title: 'Maharath (Real-World Vocational Skills)',
    desc: 'Hands-on workshops in pottery, carpentry, automobile basics, safe tool use, electrical & plumbing maintenance, and wall finishing — instilling dignity of labour and self-reliance.',
  },
  {
    title: 'V-MAT & Financial Literacy',
    desc: 'Vision Mental Ability Test (Grades 1–10) for quantitative/logical reasoning (UPSC/CAT/Olympiad edge) paired with practical personal finance, digital banking, credit, taxation & investing.',
  },
  {
    title: 'Zenith Circle & MVMUN',
    desc: 'Structured student leadership, public speaking, debate, critical thinking, and Model United Nations diplomacy conferences.',
  },
  {
    title: 'AstraNexus, Art Sphere & Sports',
    desc: 'Music, dance & theatre at Anhad Anand Auditorium, fine arts at Art Sphere, 90,000 sq ft MacField outdoor turf, Josh Club indoor sports arena, and local/national/international tours.',
  },
];

export const MVA_HIGHLIGHTS_STATS = [
  { value: '550+', label: 'IIT-JEE Selections' },
  { value: '1,900+', label: 'JEE-Mains Selections' },
  { value: '630+', label: 'NEET Selections' },
  { value: '80+', label: 'Foreign University Selections' },
  { value: '150+ / 50+', label: '10th & 12th CBSE >90% (2025)' },
  { value: '67 Countries', label: 'Global Alumni Network' },
];

export const CHRONOSPHERE_LAB_TRACKS = [
  'AI & Machine Learning',
  'Robotics & Embedded Systems',
  'Cybersecurity & Ethical Hacking',
  'Data Science & Python',
  'Game Development & 3D Simulation',
  'Coding, Animation & Business Tech',
  'Apple iPad & Swift Lab',
] as const;

export const CHRONOSPHERE_TERMS = [
  'Term 1 · 2026-27',
  'Term 2 · 2026-27',
  'Mid-Term Lab Sprint',
  'Annual Innovation Showcase',
] as const;

export interface MvaWebsiteTopicRecord {
  id: string;
  title: string;
  url: string;
  keywords: string[];
  summary: string;
}

export const MVA_WEBSITE_KNOWLEDGE_INDEX: MvaWebsiteTopicRecord[] = [
  {
    id: 'darbaar',
    title: 'MVA Darbaar & Fortnight Sessions',
    url: 'https://www.mvaburhanpur.com/mva-culture/mva-darbaar',
    keywords: ['darbaar', 'darbar', 'anand sir', 'fortnight', 'dialogue', 'दरबार', 'आनंद सर'],
    summary:
      "Anand Sir's Darbaar Sessions (35+ years tradition led by Founder & Chairman Shri Anand Prakash Chouksey Sir) offer open dialogue where students ask questions about finance, careers, culture, science & technology, mental health, and life management while imbibing humility, discipline, and leadership.",
  },
  {
    id: 'maharath',
    title: 'Maharath Life Skills Program',
    url: 'https://www.mvaburhanpur.com/mva-culture/maharath',
    keywords: ['maharath', 'life skills', 'welding', 'pottery', 'carpentry', 'vocational', 'महारथ', 'कौशल'],
    summary:
      'Maharath equips students with real-world practical skills — pottery making, carpentry, basic welding & electrical/plumbing maintenance, crafts, and self-reliance — building confidence and respect for hands-on work.',
  },
  {
    id: 'vmat',
    title: 'V-MAT & Financial Literacy',
    url: 'https://www.mvaburhanpur.com/mva-culture/v-mat',
    keywords: ['v-mat', 'vmat', 'mental ability', 'reasoning', 'financial literacy', 'वी-मैट', 'तर्क'],
    summary:
      'V-MAT (Vision Mental Ability Test) builds quantitative, logical, and verbal reasoning for Grades 1–10 (preparing early for UPSC, CAT, and Olympiads), paired with practical Financial Literacy.',
  },
  {
    id: 'zenith',
    title: 'Zenith Circle Leadership & MVMUN',
    url: 'https://www.mvaburhanpur.com/mva-culture/zenith-circle',
    keywords: ['zenith', 'mun', 'mvmun', 'debate', 'public speaking', 'leadership', 'जेनिथ'],
    summary:
      'Zenith Circle develops student communication, confidence, critical thinking, teamwork, public speaking, and Model United Nations (MVMUN) leadership through structured workshops and responsibilities.',
  },
  {
    id: 'arts',
    title: 'AstraNexus Performing Arts & Art Sphere',
    url: 'https://www.mvaburhanpur.com/mva-culture/performing-arts',
    keywords: ['astranexus', 'performing arts', 'music', 'dance', 'drama', 'art sphere', 'craft', 'कला', 'संगीत'],
    summary:
      'AstraNexus nurtures music, dance, and theatre while The Art Sphere encourages fine arts, sketching, painting, and creative craft expression.',
  },
  {
    id: 'sports',
    title: 'Sports & Athletics (MacField)',
    url: 'https://www.mvaburhanpur.com/mva-culture/sports-and-athletics',
    keywords: ['sports', 'athletics', 'macfield', 'football', 'basketball', 'cricket', 'swimming', 'खेल'],
    summary:
      'MVA promotes daily fitness, discipline, and competitive team spirit on the 90,000 sq ft MacField outdoor turf, basketball courts, athletic tracks, and indoor Josh Club sports arena.',
  },
  {
    id: 'tours',
    title: 'Tours, Exchange & Cultural Events',
    url: 'https://www.mvaburhanpur.com/mva-culture/tours',
    keywords: ['tour', 'tours', 'excursion', 'trip', 'exchange', 'cultural', 'csr', 'community', 'टूर', 'भ्रमण'],
    summary:
      'Students participate in local Burhanpur heritage tours, national educational excursions, international exchange exposure, cultural celebrations, and Community CSR outreach.',
  },
  {
    id: 'contact',
    title: 'Contact & How to Visit MVA Burhanpur',
    url: 'https://www.mvaburhanpur.com/contact',
    keywords: ['contact', 'address', 'visit', 'airport', 'indore', 'jalgaon', 'train', 'railway', 'phone', 'पता', 'संपर्क'],
    summary:
      'Located on Renuka Mata Road near All Is Well Hospital, Burhanpur (MP – 450331). Reachable via Burhanpur Railway Station, Jalgaon Airport (~92 km / 2.5 hrs), or Indore Airport (~180 km / 3.5–4 hrs). Helpline: +91 77250 44544 / +91 93025 11111 · Email: contactus@mvaburhanpur.com.',
  },
  {
    id: 'disclosure',
    title: 'Mandatory Public Disclosure & TC',
    url: 'https://www.mvaburhanpur.com/mandatory-public-disclosure',
    keywords: ['disclosure', 'mandatory', '1030178', '50156', 'affiliation', 'tc', 'transfer certificate', 'डिस्क्लोजर', 'मान्यता'],
    summary:
      'CBSE Affiliation Number: 1030178 | School Code: 50156 | Principal: Mr. Jasvir Singh Parmar (M.A., B.Ed.). Statutory documents, results, and Transfer Certificates are published transparently per CBSE norms.',
  },
  {
    id: 'alumni',
    title: 'MVA Global Alumni Association',
    url: 'https://www.mvaburhanpur.com/alumni',
    keywords: ['alumni', 'countries', 'network', 'graduate', 'पूर्व छात्र'],
    summary:
      'MVA Alumni span across 24+ (and up to 67) countries worldwide across engineering, medicine, civil services, entrepreneurship, and global leadership, staying connected with the Burhanpur campus.',
  },
  {
    id: 'careers',
    title: 'Careers & Teaching Openings at MVA',
    url: 'https://www.mvaburhanpur.com/careers',
    keywords: ['career', 'careers', 'job', 'hiring', 'vacancy', 'teacher opening', 'resume', 'cv', 'नौकरी', 'भर्ती'],
    summary:
      'Macro Vision Academy invites dedicated teachers and administrative professionals with structured training, campus benefits, and collaborative academic growth. Careers helpline: +91 70493 11488 · Email: cv@mvaburhanpur.com.',
  },
  {
    id: 'admissions',
    title: 'Admissions & 2027–28 Fee Structure',
    url: 'https://www.mvaburhanpur.com/admissions',
    keywords: ['admission', 'admissions', 'fee', 'fees', 'tuition', 'hostel fee', 'register', 'एडमिशन', 'प्रवेश', 'फीस'],
    summary:
      'CBSE day & residential admissions (Classes 1–12): Registration ₹15,000; Annual tuition ₹99,000 (Class 1) to ₹2,15,000 (Classes 11–12 Science); Uniform Annual Hostel Fee ₹2,60,000/yr for Classes 5–12 boarders including Swad Sansad mess & laundry.',
  },
  {
    id: 'life',
    title: 'Life at MVA, Residential Wings & Swad Sansad',
    url: 'https://www.mvaburhanpur.com/life-at-mva',
    keywords: ['life at mva', 'hostel', 'residential', 'food', 'swad sansad', 'mess', 'medical', 'safety', 'हॉस्टल', 'भोजन'],
    summary:
      'Residential life since 2007 offers dedicated boys & girls wings, wardens, 24×7 CCTV, Swad Sansad FSSAI-certified pure-vegetarian mess, Sri Taj Farms dairy/produce, and medical care next to the 360-bed NABH All Is Well Hospital.',
  },
];

