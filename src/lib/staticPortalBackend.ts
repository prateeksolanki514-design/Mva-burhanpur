import {
  AuditLogItem,
  AuthUser,
  CalendarDocumentItem,
  ChronosphereFeedbackItem,
  ClassItem,
  ClassSubjectAllocation,
  EventItem,
  ExamItem,
  FeeInvoice,
  GalleryItem,
  HomeworkItem,
  MarkRecord,
  MessageItem,
  NoticeItem,
  NotificationItem,
  PortalAccountRecord,
  RemarkItem,
  SchoolSettings,
  StudentClassHistoryItem,
  StudentRecord,
  StudyNoteItem,
  SubjectItem,
  TimetableRow,
  UserRole,
  WingItem,
} from '../types';
import {
  CHRONOSPHERE_LAB_TRACKS,
  MVA_DISCLOSURE_FACTS,
  MVA_LEADERSHIP,
  MVA_OFFICIAL_FEE_PRESETS_2027_28,
  MVA_RESIDENTIAL_WINGS,
  MVA_WEBSITE_KNOWLEDGE_INDEX,
} from './mvaOfficialData';
import { formatCompleteAppGuideForRole, getRoleGuide } from './mvaAppGuideData';

// Precomputed salted SHA-256 digests (no plaintext secrets embedded in client bundle)
const DEFAULT_PASS_DIGESTS: Record<
  'admin' | 'teacher' | 'student' | 'winghead' | 'enroll' | 'fee',
  string
> = {
  admin: 'sha256:mva26_admin:3228e5d0def793bc282565584275cebec20f3e5e69c016cc10d3ad0ae4ca03ea',
  teacher: 'sha256:mva26_teacher:202ed1c67b3c165f35d6e9eb275e0a5f92c6cd9f66702e8afd0e4ac4adf58a6b',
  student: 'sha256:mva26_student:0a124c0fe7a82bc264922ecd079a4346522696d8c8444852d8c55eade7bb2698',
  winghead: 'sha256:mva26_winghead:6f57efa8b0c57e4b458dd0bdb47b069e58026be2a47b7366e6bf56e984cc8c8f',
  enroll: 'sha256:mva26_enroll:d1545934bb8dd5825bb1661f45f9ae9d18a9adb3c636ff100710c320142c2513',
  fee: 'sha256:mva26_fee:9c29b73720c0e244bbeb0aca569064efa4320c9db799e2d99047583e18f649ab',
};

const STORE_STORAGE_KEY = 'mva_static_portal_state_v2';
const STATIC_SESSION_KEY = 'mva_static_session_user_id';

interface InternalUser extends PortalAccountRecord {
  passwordDigest: string;
}

interface InternalCloudNote {
  id: number;
  studentId: number;
  category: string;
  content: string;
  attachmentName?: string;
  attachmentUrl?: string;
  attachmentSize?: number;
  attachmentMime?: string;
  createdAt: string;
}

interface StaticChunkUploadSession {
  uploadId: string;
  fileName: string;
  mimeType: string;
  expectedSize: number;
  receivedBytes: number;
  chunks: BlobPart[];
}

const staticChunkUploadSessions = new Map<string, StaticChunkUploadSession>();
const STATIC_MAX_UPLOAD_BYTES = 4 * 1024 * 1024 * 1024;
const STATIC_CHUNK_BYTES = 8 * 1024 * 1024;

interface InternalActivity {
  id: number;
  studentId: number;
  title: string;
  date: string;
  description: string;
  mediaUrl: string;
  mediaType: 'image' | 'video';
  uploadedBy: string;
}

interface InternalAttendance {
  id: number;
  studentId: number;
  classId: number;
  date: string;
  status: 'Present' | 'Absent' | 'Late' | 'Excused' | 'Holiday';
  note: string;
}

interface PersistedOverlay {
  settings: SchoolSettings;
  wings: WingItem[];
  classes: ClassItem[];
  subjects: SubjectItem[];
  allocations: ClassSubjectAllocation[];
  users: InternalUser[];
  addedStudents: StudentRecord[];
  editedStudents: Record<number, Partial<StudentRecord>>;
  deletedStudentIds: number[];
  studentPasswordOverrides: Record<string, { digest: string; status: 'ACTIVE' | 'DISABLED'; mustChange: boolean }>;
  classHistory: StudentClassHistoryItem[];
  fees: FeeInvoice[];
  editedFees: Record<number, Partial<FeeInvoice>>;
  deletedFeeIds: number[];
  marks: MarkRecord[];
  deletedMarkIds: number[];
  attendanceOverrides: Record<string, InternalAttendance>;
  remarks: RemarkItem[];
  deletedRemarkIds: number[];
  chronosphereFeedback: ChronosphereFeedbackItem[];
  editedChronosphere: Record<number, Partial<ChronosphereFeedbackItem>>;
  deletedChronosphereIds: number[];
  activities: InternalActivity[];
  deletedActivityIds: number[];
  performanceVideos: Array<{
    id: number;
    studentId: number;
    classId: number;
    title: string;
    description: string;
    date: string;
    mediaUrl: string;
    webUrl: string;
    mediaType: 'video';
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    uploadedBy: string;
    uploadedById: number;
    createdAt: string;
  }>;
  cloudNotes: InternalCloudNote[];
  deletedCloudNoteIds: number[];
  homework: HomeworkItem[];
  notes: StudyNoteItem[];
  notices: NoticeItem[];
  exams: ExamItem[];
  events: EventItem[];
  calendarDocuments: CalendarDocumentItem[];
  gallery: GalleryItem[];
  timetableAdded: TimetableRow[];
  editedTimetable: Record<number, Partial<TimetableRow>>;
  deletedTimetableIds: number[];
  messages: MessageItem[];
  notifications: NotificationItem[];
  readNotificationIds: number[];
  auditLogs: AuditLogItem[];
  nextId: number;
}

const MALE_FIRST_NAMES = [
  'Aarav', 'Vivaan', 'Aditya', 'Vihaan', 'Arjun', 'Sai', 'Reyansh', 'Ayaan',
  'Krishna', 'Ishaan', 'Shaurya', 'Atharv', 'Advik', 'Pranav', 'Kabir', 'Rohan',
  'Siddharth', 'Yash', 'Karan', 'Devansh', 'Tanmay', 'Manav', 'Harshvardhan', 'Nikhil',
  'Omkar', 'Parth', 'Rishabh', 'Samarth', 'Tejas', 'Uday', 'Varun', 'Aryan',
  'Bhavesh', 'Chirag', 'Darshan', 'Eklavya', 'Gaurav', 'Hemant', 'Jayesh', 'Kunal',
  'Lakshya', 'Mihir', 'Naman', 'Ojas', 'Piyush', 'Raghav', 'Sahil', 'Tushar',
  'Utkarsh', 'Vedant', 'Yuvraj', 'Anirudh', 'Dev', 'Dhruv', 'Hrithik', 'Kartik',
  'Mayank', 'Neeraj', 'Pratik', 'Shubham',
];

const FEMALE_FIRST_NAMES = [
  'Aadhya', 'Ananya', 'Diya', 'Pari', 'Myra', 'Aarohi', 'Anvi', 'Saanvi',
  'Prisha', 'Riya', 'Kavya', 'Navya', 'Ishita', 'Meera', 'Nandini', 'Tanvi',
  'Shruti', 'Sneha', 'Pooja', 'Neha', 'Kriti', 'Divya', 'Aditi', 'Bhavna',
  'Chhavi', 'Damini', 'Ekta', 'Gargi', 'Harshita', 'Janhavi', 'Khushi', 'Lavanya',
  'Mansi', 'Nidhi', 'Ojaswi', 'Palak', 'Radhika', 'Sakshi', 'Tanya', 'Urvi',
  'Vaishnavi', 'Yashika', 'Zoya', 'Akshita', 'Bhumika', 'Charvi', 'Devika', 'Esha',
  'Gunjan', 'Himani', 'Ira', 'Kajal', 'Mahima', 'Niharika', 'Payal', 'Roshni',
  'Sanjana', 'Trisha', 'Unnati', 'Vidhi',
];

const SURNAMES = [
  'Sharma', 'Verma', 'Patel', 'Patidar', 'Kulkarni', 'Deshmukh', 'Tiwari', 'Chouhan',
  'Rathore', 'Dubey', 'Agrawal', 'Joshi', 'Nair', 'Gupta', 'Solanki', 'Thakur',
  'Kushwah', 'Mahajan', 'Pawar', 'Bhawsar', 'Mandloi', 'Raghuwanshi', 'Suryavanshi', 'Jaiswal',
  'Soni', 'Malviya', 'Shrivastava', 'Saxena', 'Pandey', 'Shukla', 'Tripathi', 'Mishra',
  'Rajput', 'Tomar', 'Parmar', 'Bundela', 'Sisodia', 'Yadav', 'Ahirwar', 'Bairagi',
  'Gehlot', 'Choudhary', 'Pareek', 'Jain', 'Goyal', 'Maheshwari', 'Khatri', 'Chouksey',
];

const FATHER_FIRST_NAMES = [
  'Vikram', 'Rajendra', 'Suresh', 'Mahesh', 'Ramesh', 'Dinesh', 'Prakash', 'Santosh',
  'Ashok', 'Anil', 'Sunil', 'Manoj', 'Pankaj', 'Deepak', 'Sanjay', 'Vijay',
  'Vinod', 'Mukesh', 'Nitin', 'Kamlesh', 'Harish', 'Girish', 'Kailash', 'Mohan',
];

const MOTHER_FIRST_NAMES = [
  'Sunita', 'Kavita', 'Anita', 'Savita', 'Rekha', 'Meena', 'Seema', 'Neeta',
  'Geeta', 'Smita', 'Pooja', 'Neha', 'Archana', 'Vandana', 'Kiran', 'Jyoti',
  'Priya', 'Shobha', 'Usha', 'Asha', 'Bharti', 'Madhu', 'Ritu', 'Suman',
];

const TEACHER_NAMES_60 = [
  'Prof. Meera Kulkarni', 'Mr. Rajesh Deshmukh', 'Mrs. Sunita Verma', 'Dr. Arvind Joshi', 'Ms. Kavita Patidar',
  'Mr. Sanjay Tiwari', 'Mrs. Neha Sharma', 'Mr. Pradeep Rathore', 'Ms. Anjali Dubey', 'Mr. Vivek Chouhan',
  'Dr. Alok Saxena', 'Mrs. Deepika Choubey', 'Mr. Harishankar Mishra', 'Ms. Pallavi Shrivastava', 'Prof. Nitin Raghuwanshi',
  'Mrs. Kalpana Patidar', 'Mr. Devendra Solanki', 'Ms. Ritu Agrawal', 'Mr. Yogeshwar Kulkarni', 'Mrs. Vandana Deshmukh',
  'Mr. Sudhir Mahajan', 'Ms. Swati Tiwari', 'Dr. Pramod Pandey', 'Mrs. Bhavna Rathore', 'Mr. Gaurav Soni',
  'Ms. Kritika Mandloi', 'Mr. Ashutosh Shukla', 'Mrs. Shobha Jaiswal', 'Mr. Tarun Yadav', 'Ms. Pooja Maheshwari',
  'Mr. Ravindra Pawar', 'Mrs. Sarita Malviya', 'Dr. Pankaj Tripathi', 'Ms. Namrata Joshi', 'Mr. Lokesh Choudhary',
  'Mrs. Rashmi Bundela', 'Mr. Hemant Rajput', 'Ms. Snehal Bhawsar', 'Mr. Abhinav Tomar', 'Mrs. Manisha Parmar',
  'Mr. Dhiraj Sisodia', 'Ms. Anushka Jain', 'Dr. Kshitij Goyal', 'Mrs. Aparna Gupta', 'Mr. Naveen Thakur',
  'Ms. Shikha Verma', 'Mr. Sandeep Kushwah', 'Mrs. Meenakshi Sharma', 'Mr. Ritesh Khatri', 'Ms. Garima Pareek',
  'Prof. Saurabh Suryavanshi', 'Mrs. Kiran Ahirwar', 'Mr. Vivek Gehlot', 'Ms. Sakshi Bairagi', 'Mr. Rohitashwa Patel',
  'Mrs. Jyoti Dubey', 'Mr. Praveen Nair', 'Ms. Shraddha Chouksey', 'Mr. Vikramaditya Chouhan', 'Mrs. Madhulika Goyal',
];

const CITIES = ['Burhanpur', 'Khandwa', 'Indore', 'Bhopal', 'Jalgaon', 'Nepanagar', 'Shahpur', 'Khargone'];
const LOCALITIES = [
  'Shanwara Gate', 'Lalbagh Road', 'Sindhi Basti', 'Shikarpura', 'Indira Colony',
  'Mahajan Peth', 'Civil Lines', 'Pratap Pura', 'Hatnur Road', 'Renuka Mata Colony',
];

const CHRONO_TRACKS = [
  'AI & Machine Learning',
  'Autonomous Robotics & IoT',
  'Python & Data Science',
  'Apple iMac & Swift Coding',
  'Drone & Embedded Sensors',
  'V-MAT & Algorithmic Logic',
];

const CHRONO_PROJECTS = [
  'Smart Campus Attendance Vision Model',
  'Autonomous Line-Follower & Ultrasonic Rover',
  'Classroom Energy & Solar Telemetry Dashboard',
  'Python Quiz Engine & Flashcard Recommender',
  'Smart Polyhouse Soil Moisture IoT Controller',
  'Waste Segregation Classifier in Python',
  'Burhanpur Heritage AR Map Concept',
  'Automated Library Barcode & Inventory Tool',
];

const CHRONO_STRENGTHS = [
  'Structured Python pipeline, clear dataset decomposition, confident presentation',
  'Accurate circuit wiring, clean calibration, collaborative lab leadership',
  'Rapid debugging skill, strong algorithmic thinking, documented test cases',
  'Creative UI prototyping, proactive experimentation, supportive peer mentoring',
];

const CHRONO_IMPROVEMENTS = [
  'Optimize loop complexity and add edge-case unit validations',
  'Document sensor calibration offsets neatly in the lab journal',
  'Focus on modular function reuse and cleaner variable naming',
  'Practice timed prototype pitching ahead of the annual STEM Expo',
];

let cachedOverlay: PersistedOverlay | null = null;
let cachedBaseStudents: StudentRecord[] | null = null;
let cachedBaseChronosphere: ChronosphereFeedbackItem[] | null = null;
let cachedBaseFees: FeeInvoice[] | null = null;
let cachedBaseTimetable: TimetableRow[] | null = null;
let cachedBaseAttendanceTodayCount: number | null = null;
let cachedSchoolDates: string[] | null = null;

function computeGrade(pct: number): string {
  if (pct >= 91) return 'A1';
  if (pct >= 81) return 'A2';
  if (pct >= 71) return 'B1';
  if (pct >= 61) return 'B2';
  if (pct >= 51) return 'C1';
  if (pct >= 41) return 'C2';
  if (pct >= 33) return 'D';
  return 'E';
}

function feeForGrade(gradeNum: number): number {
  if (gradeNum <= 5) return 58500;
  if (gradeNum <= 8) return 68500;
  if (gradeNum <= 10) return 87500;
  return 96500;
}

function getSchoolDates(): string[] {
  if (cachedSchoolDates) return cachedSchoolDates;
  const dates: string[] = [];
  const today = new Date();
  for (let d = 0; dates.length < 8 && d < 20; d++) {
    const dt = new Date(today);
    dt.setDate(today.getDate() - d);
    if (dt.getDay() === 0) continue;
    dates.push(dt.toISOString().slice(0, 10));
  }
  cachedSchoolDates = dates;
  return dates;
}

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function hashPasswordClient(password: string): Promise<string> {
  const saltBytes = new Uint8Array(8);
  crypto.getRandomValues(saltBytes);
  const salt = Array.from(saltBytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  const digest = await sha256Hex(`${salt}:${password}`);
  return `sha256:${salt}:${digest}`;
}

async function verifyPasswordClient(password: string, storedDigest: string): Promise<boolean> {
  if (!storedDigest || storedDigest === 'UNASSIGNED') return false;
  if (!storedDigest.startsWith('sha256:')) return false;
  const parts = storedDigest.split(':');
  if (parts.length !== 3) return false;
  const [, salt, expectedHex] = parts;
  const actual = await sha256Hex(`${salt}:${password}`);
  return actual === expectedHex;
}

function createInitialOverlay(): PersistedOverlay {
  const nowIso = new Date().toISOString();
  const settings: SchoolSettings = {
    id: 1,
    schoolName: 'Macro Vision Academy Burhanpur',
    currentAcademicYear: '2026-2027',
    tagline: 'Everything about your child’s school journey — in one place.',
    schoolEmail: 'contactus@mvaburhanpur.com',
    schoolPhone: '+91 93025 11111',
    address: 'Renuka Mata Road, Near All Is Well Hospital, Burhanpur, Madhya Pradesh 450331',
    primaryColor: '#1E3A8A',
    accentColor: '#F59E0B',
    merchantUpiId: 'mvaburhanpur@icici',
    merchantPayeeName: 'Macro Vision Academy Burhanpur',
    bankAccountSummary: 'ICICI Bank Burhanpur · A/C •••• 4821 · IFSC ICIC0001492',
    logoUrl: '/src/assets/images/mva_crest_1796037002194.jpg',
    cbseAffiliationNo: '1030178',
    schoolCode: '50156',
    principalName: 'Mr. Jasvir Singh Parmar (M.A., B.Ed.)',
    motto: 'Beyond the Curriculum. Expanding Horizons. Outshine.',
    establishedYear: '2002',
  };

  const users: InternalUser[] = [
    {
      id: 1,
      username: 'Adminmva',
      role: 'ADMIN',
      fullName: 'Shri Anand Prakash Chouksey (Founder & Chairman)',
      email: 'admin@mvaburhanpur.com',
      phone: '+91 93025 11111',
      assignedClassId: null,
      assignedClassName: null,
      wingId: null,
      designation: 'Founder & Chairman',
      department: 'Administration',
      qualification: 'Visionary Educator',
      address: 'Macro Vision Academy Campus, Burhanpur',
      joiningDate: '2002-04-01',
      notes: 'Founder & Campus Director.',
      status: 'ACTIVE',
      hasPassword: true,
      mustChangePassword: false,
      createdAt: nowIso,
      passwordDigest: DEFAULT_PASS_DIGESTS.admin,
    },
    {
      id: 2,
      username: 'ENR-01',
      role: 'ENROLLMENT_STAFF',
      fullName: 'Mr. Vikram Patidar (Enrollment Desk)',
      email: 'enrollment@mvaburhanpur.com',
      phone: '+91 93025 11112',
      assignedClassId: null,
      designation: 'Admissions Officer',
      department: 'Admissions & Student Records',
      qualification: 'MBA (Education Management)',
      address: 'MVA Admin Block, Burhanpur',
      joiningDate: '2021-04-01',
      notes: 'Primary admissions and transfer certificate desk officer.',
      status: 'ACTIVE',
      hasPassword: true,
      mustChangePassword: false,
      createdAt: nowIso,
      passwordDigest: DEFAULT_PASS_DIGESTS.enroll,
    },
    {
      id: 3,
      username: 'ENR-02',
      role: 'ENROLLMENT_STAFF',
      fullName: 'Mrs. Snehal Deshpande (Admissions Coordinator)',
      email: 'admissions.west@mvaburhanpur.com',
      phone: '+91 93025 11114',
      assignedClassId: null,
      designation: 'Senior Admissions Officer',
      department: 'Admissions & Student Records',
      qualification: 'M.A., PGDCA',
      address: 'MVA Admin Block · Wing A, Burhanpur',
      joiningDate: '2022-04-01',
      notes: 'Handles Classes 6–12 new admissions, APAAR/PEN verification, and parent onboarding.',
      status: 'ACTIVE',
      hasPassword: true,
      mustChangePassword: false,
      createdAt: nowIso,
      passwordDigest: DEFAULT_PASS_DIGESTS.enroll,
    },
    {
      id: 4,
      username: 'ENR-03',
      role: 'ENROLLMENT_STAFF',
      fullName: 'Mr. Kamlesh Solanki (TC & Records Desk)',
      email: 'records@mvaburhanpur.com',
      phone: '+91 93025 11115',
      assignedClassId: null,
      designation: 'Transfer & CBSE Registration Officer',
      department: 'Admissions & Student Records',
      qualification: 'M.Com, B.Ed.',
      address: 'MVA Admin Block · Ground Desk, Burhanpur',
      joiningDate: '2020-07-10',
      notes: 'Manages Transfer Certificates, Samagra/CBSE LOC filings, and section segregation.',
      status: 'ACTIVE',
      hasPassword: true,
      mustChangePassword: false,
      createdAt: nowIso,
      passwordDigest: DEFAULT_PASS_DIGESTS.enroll,
    },
    {
      id: 5,
      username: 'FEE-01',
      role: 'FEE_STAFF',
      fullName: 'Mr. Ramesh Patidar (Fee & Accounts Officer)',
      email: 'fees@mvaburhanpur.com',
      phone: '+91 93025 11113',
      assignedClassId: null,
      designation: 'Accounts Officer',
      department: 'Finance & Fee Ledger',
      qualification: 'M.Com, CA Inter',
      address: 'MVA Accounts Counter, Burhanpur',
      joiningDate: '2020-06-15',
      notes: 'UPI verification, receipt generation, and scholarship concession desk.',
      status: 'ACTIVE',
      hasPassword: true,
      mustChangePassword: false,
      createdAt: nowIso,
      passwordDigest: DEFAULT_PASS_DIGESTS.fee,
    },
    {
      id: 6,
      username: 'FEE-02',
      role: 'FEE_STAFF',
      fullName: 'Ms. Kavita Mahajan (UPI Reconciliation Officer)',
      email: 'upi.accounts@mvaburhanpur.com',
      phone: '+91 93025 11116',
      assignedClassId: null,
      designation: 'Deputy Accounts Officer',
      department: 'Finance & Fee Ledger',
      qualification: 'M.Com, Tally & GST Certified',
      address: 'MVA Accounts Counter 2, Burhanpur',
      joiningDate: '2021-06-01',
      notes: 'Audits ICICI UPI UTR confirmations and approves hostel/transport fee invoices.',
      status: 'ACTIVE',
      hasPassword: true,
      mustChangePassword: false,
      createdAt: nowIso,
      passwordDigest: DEFAULT_PASS_DIGESTS.fee,
    },
    {
      id: 7,
      username: 'FEE-03',
      role: 'FEE_STAFF',
      fullName: 'Mr. Prakash Raghuwanshi (Hostel & Scholarship Ledger)',
      email: 'hostelfees@mvaburhanpur.com',
      phone: '+91 93025 11117',
      assignedClassId: null,
      designation: 'Accounts & Scholarship Coordinator',
      department: 'Finance & Fee Ledger',
      qualification: 'MBA (Finance)',
      address: 'MVA Accounts Wing, Burhanpur',
      joiningDate: '2019-08-12',
      notes: 'Coordinates V-MAT scholarship waivers, sibling concessions, and hostel fee billing.',
      status: 'ACTIVE',
      hasPassword: true,
      mustChangePassword: false,
      createdAt: nowIso,
      passwordDigest: DEFAULT_PASS_DIGESTS.fee,
    },
  ];

  const wingSeeds: Array<{
    id: number;
    name: string;
    gradeRangeLabel: string;
    minGrade: number;
    maxGrade: number;
    genderScope: 'Both' | 'Boys' | 'Girls';
    headUsername: string;
    headName: string;
    headDesignation: string;
    email: string;
    phone: string;
  }> = [
    {
      id: 1,
      name: 'Mantra Wing',
      gradeRangeLabel: 'Classes 1–5 (Both)',
      minGrade: 1,
      maxGrade: 5,
      genderScope: 'Both',
      headUsername: 'WH-MANTRA',
      headName: 'Ms. Sheetal Popli',
      headDesignation: 'Deputy Principal',
      email: 'mantra.head@mvaburhanpur.com',
      phone: '+91 93025 11121',
    },
    {
      id: 2,
      name: 'Petal Wing',
      gradeRangeLabel: 'Classes 6–8',
      minGrade: 6,
      maxGrade: 8,
      genderScope: 'Both',
      headUsername: 'WH-PETAL',
      headName: 'Ms. Vibha Jetli',
      headDesignation: 'Deputy Principal',
      email: 'petal.head@mvaburhanpur.com',
      phone: '+91 93025 11122',
    },
    {
      id: 3,
      name: 'Paradise Wing',
      gradeRangeLabel: 'Classes 9–10 (Boys)',
      minGrade: 9,
      maxGrade: 10,
      genderScope: 'Boys',
      headUsername: 'WH-PARADISE',
      headName: 'Ms. Monika Agrawal',
      headDesignation: 'Vice Principal',
      email: 'paradise.head@mvaburhanpur.com',
      phone: '+91 93025 11123',
    },
    {
      id: 4,
      name: 'Divine Wing',
      gradeRangeLabel: 'Classes 6–12 (Girls)',
      minGrade: 6,
      maxGrade: 12,
      genderScope: 'Girls',
      headUsername: 'WH-DIVINE',
      headName: 'Ms. Pratibha Nair',
      headDesignation: 'Deputy Principal',
      email: 'divine.head@mvaburhanpur.com',
      phone: '+91 93025 11124',
    },
    {
      id: 5,
      name: 'Udaan Wing',
      gradeRangeLabel: 'Classes 11–12 (Boys)',
      minGrade: 11,
      maxGrade: 12,
      genderScope: 'Boys',
      headUsername: 'WH-UDAAN',
      headName: 'Mrs. Jasveer Singh Parmar',
      headDesignation: 'Principal',
      email: 'udaan.head@mvaburhanpur.com',
      phone: '+91 93025 11125',
    },
  ];

  let nextUserId = 10;
  const wings: WingItem[] = wingSeeds.map((w) => {
    const uid = nextUserId++;
    users.push({
      id: uid,
      username: w.headUsername,
      role: 'WING_HEAD',
      fullName: w.headName,
      email: w.email,
      phone: w.phone,
      assignedClassId: null,
      wingId: w.id,
      wingName: w.name,
      wingGradeRange: w.gradeRangeLabel,
      designation: w.headDesignation,
      department: `${w.name} Leadership`,
      qualification: 'M.A., M.Ed.',
      address: 'Macro Vision Academy Campus, Burhanpur',
      joiningDate: '2019-04-01',
      notes: `Head of ${w.name} (${w.gradeRangeLabel})`,
      status: 'ACTIVE',
      hasPassword: true,
      mustChangePassword: false,
      createdAt: nowIso,
      passwordDigest: DEFAULT_PASS_DIGESTS.winghead,
    });
    return {
      id: w.id,
      name: w.name,
      gradeRangeLabel: w.gradeRangeLabel,
      minGrade: w.minGrade,
      maxGrade: w.maxGrade,
      genderScope: w.genderScope,
      headUserId: uid,
      headName: w.headName,
      headUsername: w.headUsername,
      headDesignation: w.headDesignation,
      headPhone: w.phone,
      hasHeadPassword: true,
      headStatus: 'ACTIVE',
      createdAt: nowIso,
    };
  });

  const sections = ['A', 'B', 'C', 'D', 'E'];
  const classes: ClassItem[] = [];
  let classId = 1;
  for (let grade = 1; grade <= 12; grade++) {
    for (let sIdx = 0; sIdx < sections.length; sIdx++) {
      const sec = sections[sIdx];
      let wingId = 1;
      if (grade <= 5) wingId = 1;
      else if (sec === 'D' || sec === 'E') wingId = 4;
      else if (grade <= 8) wingId = 2;
      else if (grade <= 10) wingId = 3;
      else wingId = 5;
      const wingObj = wings.find((w) => w.id === wingId)!;
      classes.push({
        id: classId++,
        name: `Class ${grade}`,
        section: sec,
        roomNumber: String(100 + grade * 10 + sIdx + 1),
        classTeacherId: null,
        wingId,
        wingName: wingObj.name,
      });
    }
  }

  const findClassIdx = (grade: number, sec: string) =>
    classes.findIndex((c) => c.name === `Class ${grade}` && c.section === sec);
  const priorityOrder = [
    findClassIdx(10, 'A'),
    findClassIdx(10, 'B'),
    findClassIdx(9, 'A'),
    findClassIdx(11, 'A'),
    findClassIdx(12, 'A'),
    findClassIdx(8, 'A'),
    findClassIdx(7, 'A'),
    findClassIdx(6, 'A'),
    findClassIdx(5, 'A'),
    findClassIdx(10, 'C'),
  ].filter((idx) => idx >= 0);

  const orderedClasses = [
    ...priorityOrder.map((i) => classes[i]),
    ...classes.filter((_, i) => !priorityOrder.includes(i)),
  ];

  const depts = ['Mathematics', 'Sciences & Robotics', 'English Literature', 'Social Studies', 'Chronosphere AI & CS', 'Hindi & Languages'];
  const quals = ['M.Sc., B.Ed.', 'M.A., M.Ed.', 'B.Tech., B.Ed.', 'Ph.D., M.Sc.', 'M.C.A., B.Ed.', 'M.A., NET'];

  orderedClasses.forEach((cls, idx) => {
    const code = `TCH-${String(idx + 1).padStart(2, '0')}`;
    const uid = nextUserId++;
    const fullName = TEACHER_NAMES_60[idx % TEACHER_NAMES_60.length];
    const wingObj = wings.find((w) => w.id === cls.wingId);
    cls.classTeacherId = uid;
    cls.classTeacherName = fullName;
    cls.classTeacherSchoolId = code;
    users.push({
      id: uid,
      username: code,
      role: 'TEACHER',
      fullName,
      email: `${code.toLowerCase()}@mvaburhanpur.com`,
      phone: `+91 9826${String(100000 + idx * 1357).slice(0, 6)}`,
      assignedClassId: cls.id,
      assignedClassName: `${cls.name} - ${cls.section}`,
      wingId: cls.wingId ?? null,
      wingName: wingObj?.name ?? null,
      wingGradeRange: wingObj?.gradeRangeLabel ?? null,
      designation: `Homeroom Teacher · ${wingObj?.name || 'Campus Wing'}`,
      department: depts[idx % depts.length],
      qualification: quals[idx % quals.length],
      address: `${22 + ((idx * 7) % 140)}, Faculty Enclave · Macro Vision Academy, Burhanpur`,
      joiningDate: `${2018 + (idx % 7)}-0${(idx % 6) + 3}-01`,
      notes: 'Class Homeroom Teacher & Chronosphere / Academic Mentor.',
      status: 'ACTIVE',
      hasPassword: true,
      mustChangePassword: false,
      createdAt: nowIso,
      passwordDigest: DEFAULT_PASS_DIGESTS.teacher,
    });
  });

  const subjects: SubjectItem[] = [
    { id: 1, name: 'Mathematics', code: 'MATH-101', department: 'Mathematics' },
    { id: 2, name: 'Science & Robotics', code: 'SCI-102', department: 'Sciences' },
    { id: 3, name: 'English Literature', code: 'ENG-103', department: 'Languages' },
    { id: 4, name: 'Social Studies', code: 'SST-104', department: 'Humanities' },
    { id: 5, name: 'Computer Science & AI', code: 'CS-105', department: 'Technology' },
    { id: 6, name: 'Hindi Sahitya', code: 'HIN-106', department: 'Languages' },
  ];

  const allocations: ClassSubjectAllocation[] = [];
  let allocId = 1;
  const teachersOnly = users.filter((u) => u.role === 'TEACHER');
  classes.forEach((cls) => {
    subjects.forEach((subj, sIdx) => {
      const t =
        sIdx === 0
          ? users.find((u) => u.id === cls.classTeacherId) || teachersOnly[0]
          : teachersOnly[(cls.id + sIdx) % teachersOnly.length];
      allocations.push({
        id: allocId++,
        classId: cls.id,
        className: `${cls.name} - ${cls.section}`,
        subjectId: subj.id,
        subjectName: subj.name,
        subjectCode: subj.code,
        teacherId: t.id,
        teacherName: t.fullName,
        teacherSchoolId: t.username,
      });
    });
  });

  // Exams across all 60 classes
  const exams: ExamItem[] = [];
  let exId = 1;
  classes.forEach((cls) => {
    exams.push({
      id: exId++,
      title: 'Mid-Term Assessment 2026',
      classId: cls.id,
      className: `${cls.name} - ${cls.section}`,
      subjectId: 1,
      subjectName: 'Mathematics',
      date: '2026-10-12',
      startTime: '09:00 AM',
      durationMin: 180,
      roomHall: `${cls.wingName || 'Campus'} · Room ${cls.roomNumber}`,
      maxMarks: 100,
    });
    exams.push({
      id: exId++,
      title: 'Term-2 Assessment 2026',
      classId: cls.id,
      className: `${cls.name} - ${cls.section}`,
      subjectId: 2,
      subjectName: 'Science & Robotics',
      date: '2026-12-12',
      startTime: '09:00 AM',
      durationMin: 180,
      roomHall: `${cls.wingName || 'Campus'} · Room ${cls.roomNumber}`,
      maxMarks: 100,
    });
  });

  // Homework & Study Notes across all 60 classes (180 each, compact ~70KB)
  const homework: HomeworkItem[] = [];
  const notes: StudyNoteItem[] = [];
  let hwId = 1;
  let noteId = 1;
  classes.forEach((cls) => {
    const ct = users.find((u) => u.id === cls.classTeacherId) || teachersOnly[0];
    const clsName = `${cls.name} - ${cls.section}`;
    homework.push(
      {
        id: hwId++,
        classId: cls.id,
        className: clsName,
        subjectId: 1,
        subjectName: 'Mathematics',
        teacherId: ct.id,
        teacherName: ct.fullName,
        title: `${cls.name} Problem Solving Set · Unit 4`,
        instructions: `Solve questions 1 to 12 for ${clsName} and highlight reasoning steps cleanly.`,
        dueDate: '2026-12-09',
        priority: 'High',
        maxScore: 25,
        attachmentName: `math_${cls.id}_set4.pdf`,
        createdAt: nowIso,
      },
      {
        id: hwId++,
        classId: cls.id,
        className: clsName,
        subjectId: 2,
        subjectName: 'Science & Robotics',
        teacherId: ct.id,
        teacherName: ct.fullName,
        title: `${cls.name} Observation & Lab Journal`,
        instructions: `Complete practical circuit diagram and inference table for this week’s lab session.`,
        dueDate: '2026-12-11',
        priority: 'Medium',
        maxScore: 20,
        attachmentName: `science_${cls.id}_lab.pdf`,
        createdAt: nowIso,
      },
      {
        id: hwId++,
        classId: cls.id,
        className: clsName,
        subjectId: 5,
        subjectName: 'Computer Science & AI',
        teacherId: ct.id,
        teacherName: ct.fullName,
        title: `Chronosphere Python & Logic Worksheet`,
        instructions: `Implement iterative practice tasks in Python and prepare for lab viva.`,
        dueDate: '2026-12-13',
        priority: 'High',
        maxScore: 30,
        attachmentName: `chrono_${cls.id}_task.py`,
        createdAt: nowIso,
      }
    );

    notes.push(
      {
        id: noteId++,
        classId: cls.id,
        className: clsName,
        subjectId: 1,
        subjectName: 'Mathematics',
        teacherId: ct.id,
        teacherName: ct.fullName,
        chapter: 'Chapter 4 · Core Concepts',
        topic: `${cls.name} Formula & Concept Digest`,
        summary: `Comprehensive revision notes and solved CBSE exemplar questions curated for ${clsName}.`,
        fileName: `math_notes_${cls.id}.pdf`,
        createdAt: nowIso,
      },
      {
        id: noteId++,
        classId: cls.id,
        className: clsName,
        subjectId: 2,
        subjectName: 'Science & Robotics',
        teacherId: ct.id,
        teacherName: ct.fullName,
        chapter: 'Unit 3 · Applied Science',
        topic: `${cls.name} Diagrams & Experiment Guide`,
        summary: `Key principles, labelled diagrams, and practical viva checkpoints.`,
        fileName: `sci_notes_${cls.id}.pdf`,
        createdAt: nowIso,
      },
      {
        id: noteId++,
        classId: cls.id,
        className: clsName,
        subjectId: 3,
        subjectName: 'English Literature',
        teacherId: ct.id,
        teacherName: ct.fullName,
        chapter: 'Reader & Writing Skills',
        topic: `Comprehension & Grammar Reference`,
        summary: `Formal letter templates, grammar rules, and literature annotations.`,
        fileName: `eng_notes_${cls.id}.pdf`,
        createdAt: nowIso,
      }
    );
  });

  const notices: NoticeItem[] = [
    {
      id: 1,
      title: 'Winter Term Parent–Teacher Meeting (PTM)',
      description: 'Parents of Classes 1 to 12 are invited to meet homeroom teachers on Saturday, 12 December from 9:00 AM to 1:30 PM at the Main Academic Block.',
      category: 'PTM',
      priority: 'Important',
      audience: 'All Users',
      pinned: true,
      authorName: 'Shri Anand Prakash Chouksey',
      createdAt: nowIso,
    },
    {
      id: 2,
      title: 'Chronosphere Apple iMac & AI Lab Evaluations Open',
      description: 'All Class Teachers (Classes 1–12) have published Term 1 Chronosphere Lab proficiency ratings and mentor feedback across portals.',
      category: 'Announcement',
      priority: 'Important',
      audience: 'All Users',
      pinned: true,
      authorName: 'Ms. Sheetal Popli',
      createdAt: nowIso,
    },
    {
      id: 3,
      title: 'Annual STEM & Robotics Innovation Expo 2026',
      description: 'Student project teams from Classes 6–12 will demonstrate solar rovers, IoT weather stations, and AI study tools at the Marble Dome Courtyard.',
      category: 'Event',
      priority: 'Normal',
      audience: 'All Users',
      pinned: true,
      authorName: 'Prof. Meera Kulkarni',
      createdAt: nowIso,
    },
    {
      id: 4,
      title: 'Pre-Board Date Sheet Released for Class 10 & 12',
      description: 'Check the Exam Timetable tab for reporting times, hall numbers, and CBSE practical submission deadlines.',
      category: 'Exam',
      priority: 'Urgent',
      audience: 'Parents',
      pinned: false,
      authorName: 'Examination Cell',
      createdAt: nowIso,
    },
    {
      id: 5,
      title: 'Term 2 Online UPI Fee Window & 0% Surcharge',
      description: 'Parents can settle Term 2 Tuition & Lab invoices via PhonePe/GPay/BHIM UPI QR directly in the Student & Family Portal for instant receipt generation.',
      category: 'Announcement',
      priority: 'Important',
      audience: 'Parents',
      pinned: false,
      authorName: 'Mr. Ramesh Patidar',
      createdAt: nowIso,
    },
  ];

  const events: EventItem[] = [
    { id: 1, title: 'Pre-Board Mathematics Examination', category: 'Exam', date: '2026-12-08', startTime: '09:00 AM', location: 'Main Block · Hall 201', description: 'Three-hour descriptive board pattern assessment.' },
    { id: 2, title: 'Winter Parent–Teacher Meeting', category: 'PTM', date: '2026-12-12', startTime: '09:00 AM', location: 'Respective Homerooms', description: 'Review Term 1 report cards and attendance records.' },
    { id: 3, title: 'Inter-House Robotics & Coding Olympiad', category: 'Competition', date: '2026-12-19', startTime: '10:30 AM', location: 'iMac & Robotics Lab', description: 'Nalanda, Takshashila, Vikramshila, and Ujjaini house teams compete.' },
    { id: 4, title: 'Annual Cultural & Sports Day', category: 'School Event', date: '2026-12-23', startTime: '08:30 AM', location: 'Central Stadium Ground', description: 'March past, track finals, and cultural showcase.' },
  ];

  const gallery: GalleryItem[] = [
    { id: 1, title: 'Annual STEM & Solar Rover Exhibition', category: 'Science Fair', date: '2026-11-18', description: 'Class 10 innovators demonstrating photovoltaic rover telemetry models.', mediaUrl: '/src/assets/images/gallery_science_fair_1796037003790.jpg', mediaType: 'image', uploadedBy: 'Prof. Meera Kulkarni' },
    { id: 2, title: 'Apple iMac & Autonomous Robotics Lab', category: 'Robotics Lab', date: '2026-11-22', description: 'Students programming autonomous vision bots at the MVA Technology Center.', mediaUrl: '/src/assets/images/gallery_computer_lab_1796037004291.jpg', mediaType: 'image', uploadedBy: 'Ms. Kavita Patidar' },
    { id: 3, title: 'Burhanpur Main Campus Aerial Showcase', category: 'Campus', date: '2026-11-10', description: 'Morning view of the Main Academic Block, Marble Dome Pavilion, West Wings, and Bus Courtyard.', mediaUrl: '/src/assets/images/campus_aerial_1796037002865.jpg', mediaType: 'image', uploadedBy: 'Adminmva' },
  ];

  const messages: MessageItem[] = [];
  const notifications: NotificationItem[] = [];
  let msgId = 1;
  let notifId = 1;
  const adminUser = users[0];

  users.forEach((u) => {
    if (u.id === adminUser.id) return;
    if (u.role === 'WING_HEAD' || u.role === 'ENROLLMENT_STAFF' || u.role === 'FEE_STAFF' || u.role === 'TEACHER') {
      messages.push({
        id: msgId++,
        senderId: adminUser.id,
        recipientId: u.id,
        senderName: adminUser.fullName,
        senderRole: 'ADMIN',
        recipientName: u.fullName,
        subject: `2026–27 Campus Sync & Desk Readiness (${u.username})`,
        body: `Dear ${u.fullName}, all 60 classes, 3,600 student profiles, attendance registers, and Chronosphere evaluations are active for your review.`,
        createdAt: nowIso,
        readAt: null,
      });
      notifications.push({
        id: notifId++,
        userId: u.id,
        title: 'Campus Data & Registers Synchronized',
        body: '60 homeroom rosters, attendance logs, fees, and Chronosphere evaluations are loaded.',
        category: 'Campus',
        targetTab: u.role === 'WING_HEAD' ? 'classes' : u.role === 'FEE_STAFF' ? 'fees' : u.role === 'ENROLLMENT_STAFF' ? 'students' : 'teacher-attendance',
        isRead: false,
        createdAt: nowIso,
      });
    }
  });

  notifications.push({
    id: notifId++,
    userId: adminUser.id,
    title: '60-Class Full Campus Dataset Active',
    body: 'All 60 classes, 3,600 students, 5 Wing Heads, Enrollment/Fee desks, and Chronosphere cards are active.',
    category: 'System',
    targetTab: 'overview',
    isRead: false,
    createdAt: nowIso,
  });

  return {
    settings,
    wings,
    classes,
    subjects,
    allocations,
    users,
    addedStudents: [],
    editedStudents: {},
    deletedStudentIds: [],
    studentPasswordOverrides: {},
    classHistory: [],
    fees: [],
    editedFees: {},
    deletedFeeIds: [],
    marks: [],
    deletedMarkIds: [],
    attendanceOverrides: {},
    remarks: [],
    deletedRemarkIds: [],
    chronosphereFeedback: [],
    editedChronosphere: {},
    deletedChronosphereIds: [],
    activities: [],
    deletedActivityIds: [],
    performanceVideos: [],
    cloudNotes: [],
    deletedCloudNoteIds: [],
    homework,
    notes,
    notices,
    exams,
    events,
    calendarDocuments: [],
    gallery,
    timetableAdded: [],
    editedTimetable: {},
    deletedTimetableIds: [],
    messages,
    notifications,
    readNotificationIds: [],
    auditLogs: [
      {
        id: 1,
        actorUsername: 'Adminmva',
        actorRole: 'ADMIN',
        action: 'DEMO_ALL_SECTIONS_V2_SEEDED',
        target: '60 Classes · 5 Wing Heads · 60 Teachers · 3,600 Students',
        details: 'Initialized all 60 classes, 5 Wing Heads, Enrollment/Fee staff, 3,600 student dossiers, Attendance, Marks, Chronosphere, Fees, Timetable, and Homework.',
        createdAt: nowIso,
      },
      {
        id: 2,
        actorUsername: 'WH-MANTRA',
        actorRole: 'WING_HEAD',
        action: 'WING_ROSTER_VERIFIED',
        target: 'Mantra Wing (Classes 1–5)',
        details: 'Verified homeroom faculty allocation across all 25 Mantra Wing sections.',
        createdAt: nowIso,
      },
      {
        id: 3,
        actorUsername: 'FEE-01',
        actorRole: 'FEE_STAFF',
        action: 'FEE_LEDGER_GENERATED',
        target: '3,600 Student Ledgers',
        details: 'Synced Term 1 Paid receipts and Term 2 fee ledgers across 60 classes.',
        createdAt: nowIso,
      },
    ],
    nextId: 500000,
  };
}

function getState(): PersistedOverlay {
  if (cachedOverlay) return cachedOverlay;
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(STORE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as PersistedOverlay;
        if (!parsed.editedTimetable) parsed.editedTimetable = {};
        if (!Array.isArray(parsed.deletedTimetableIds)) parsed.deletedTimetableIds = [];
        if (!Array.isArray(parsed.performanceVideos)) parsed.performanceVideos = [];
        if (!Array.isArray(parsed.calendarDocuments)) parsed.calendarDocuments = [];
        if (Array.isArray(parsed.users)) {
          parsed.users = parsed.users.filter((u) => (u.role as string) !== 'PARENT');
        }
        delete (parsed as unknown as Record<string, unknown>).parentLinks;
        cachedOverlay = parsed;
        return cachedOverlay;
      }
    } catch {
      // ignore storage errors
    }
  }
  cachedOverlay = createInitialOverlay();
  return cachedOverlay;
}

function saveState(state: PersistedOverlay): void {
  cachedOverlay = state;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORE_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore quota errors
    }
  }
}

function getBaseStudents(state: PersistedOverlay): StudentRecord[] {
  if (cachedBaseStudents) return cachedBaseStudents;
  const list: StudentRecord[] = [];
  const streams = ['PCM (Science)', 'PCB (Medical)', 'Commerce', 'Humanities'];
  const langs = ['Hindi', 'Sanskrit', 'French', 'Information Technology'];
  const bloods = ['O+', 'A+', 'B+', 'AB+', 'O-', 'A-'];

  for (const cls of state.classes) {
    const gradeNum = parseInt(cls.name.replace(/\D+/g, ''), 10) || 1;
    const secUpper = cls.section.trim().toUpperCase();
    const gradePad = String(gradeNum).padStart(2, '0');
    const wing = state.wings.find((w) => w.id === cls.wingId);

    for (let roll = 1; roll <= 60; roll++) {
      const id = (cls.id - 1) * 60 + roll;
      const rollPad = String(roll).padStart(3, '0');
      const schoolId = `STU-${gradePad}${secUpper}-${rollPad}`;
      const seed = cls.id * 131 + roll * 37 + gradeNum * 17;
      const gender: 'Male' | 'Female' =
        wing?.genderScope === 'Girls'
          ? 'Female'
          : wing?.genderScope === 'Boys'
          ? 'Male'
          : (roll + cls.id) % 2 === 0
          ? 'Female'
          : 'Male';
      const firstPool = gender === 'Female' ? FEMALE_FIRST_NAMES : MALE_FIRST_NAMES;
      const firstName = firstPool[(roll * 7 + cls.id * 3) % firstPool.length];
      const surname = SURNAMES[(roll * 5 + cls.id * 11) % SURNAMES.length];
      const fatherFirst = FATHER_FIRST_NAMES[(seed * 3 + roll) % FATHER_FIRST_NAMES.length];
      const motherFirst = MOTHER_FIRST_NAMES[(seed * 5 + cls.id) % MOTHER_FIRST_NAMES.length];
      const city = CITIES[(seed + roll * 2) % CITIES.length];
      const locality = LOCALITIES[(seed * 3 + roll) % LOCALITIES.length];
      const fatherDigits = String(9826000000 + ((seed * 73 + roll * 19) % 89999999)).padStart(10, '9');
      const motherDigits = String(9755000000 + ((seed * 59 + roll * 23) % 89999999)).padStart(10, '9');
      const fatherPhone = `+91 ${fatherDigits.slice(0, 5)} ${fatherDigits.slice(5)}`;
      const motherPhone = `+91 ${motherDigits.slice(0, 5)} ${motherDigits.slice(5)}`;
      const isHostel = gradeNum >= 5 && (seed + roll) % 5 < 2;
      const avgScore = Number((64 + ((seed * 13 + roll * 7) % 33) + (roll % 10) * 0.1).toFixed(1));
      const attendanceRate = Number((82 + ((seed * 7 + roll * 5) % 17) + (roll % 9) * 0.1).toFixed(1));

      list.push({
        id,
        schoolId,
        admissionNumber: `MVA-ADM-2026-${String(id).padStart(5, '0')}`,
        academicSession: '2026-2027',
        fullName: `${firstName} ${surname}`,
        classId: cls.id,
        className: `${cls.name} - ${cls.section}`,
        rollNumber: roll,
        dob: `${2026 - (5 + gradeNum)}-${String(((seed + roll) % 12) + 1).padStart(2, '0')}-${String(((seed * 3 + roll) % 28) + 1).padStart(2, '0')}`,
        birthPlace: city,
        admissionDate: `2025-04-${String(((roll * 3) % 25) + 1).padStart(2, '0')}`,
        gender,
        bloodGroup: bloods[(seed + roll) % bloods.length],
        nationality: 'Indian',
        religion: 'Hindu',
        category: (seed + roll) % 3 === 0 ? 'OBC' : 'General',
        motherTongue: 'Hindi',
        stream: gradeNum >= 11 ? streams[(seed + roll) % streams.length] : 'General',
        secondLanguage: langs[(seed + roll) % langs.length],
        admissionType: 'Regular Admission',
        aadhaarMasked: `XXXX-XXXX-${String(1000 + ((seed * 17 + roll * 97) % 8999))}`,
        apaarId: `94${String(1000000000 + ((seed * 7919 + roll * 101) % 8999999999)).padStart(10, '0')}`,
        penNumber: `2348${String(1000000 + ((seed * 3571 + roll * 53) % 8999999)).padStart(7, '0')}`,
        samagraId: `14${String(1000000 + ((seed * 2903 + roll * 41) % 8999999)).padStart(7, '0')}`,
        boardRegistrationNo: gradeNum >= 9 ? `CBSE-${gradePad}-${id}` : '',
        previousSchool: 'MVA Junior Wing',
        previousSchoolBoard: 'CBSE',
        previousSchoolUdise: '',
        previousClassPassed: gradeNum > 1 ? `Class ${gradeNum - 1}` : 'UKG',
        tcNumber: '',
        tcIssueDate: '',
        tcStatus: 'Internal Promotion',
        fatherName: `Mr. ${fatherFirst} ${surname}`,
        fatherOccupation: 'Business / Professional',
        fatherQualification: 'Graduate',
        fatherPhone,
        motherName: `Mrs. ${motherFirst} ${surname}`,
        motherOccupation: 'Homemaker',
        motherQualification: 'Graduate',
        motherPhone,
        guardianPhone: fatherPhone,
        alternatePhone: motherPhone,
        emergencyContact: motherPhone,
        guardianEmail: `${fatherFirst.toLowerCase()}.${surname.toLowerCase()}.${gradePad}${secUpper.toLowerCase()}${roll}@family.mvaburhanpur.com`,
        annualFamilyIncome: '₹10–15 LPA',
        address: `${10 + ((seed * 7 + roll * 13) % 340)}, ${locality}, ${city}`,
        city,
        district: city === 'Burhanpur' || city === 'Nepanagar' || city === 'Shahpur' ? 'Burhanpur' : city,
        state: 'Madhya Pradesh',
        pinCode: '450331',
        permanentAddress: `${10 + ((seed * 7 + roll * 13) % 340)}, ${locality}, ${city}, Madhya Pradesh - 450331`,
        studentMode: isHostel ? 'Hostel Boarder' : 'Day Scholar',
        hostelName: isHostel ? (gender === 'Female' && gradeNum >= 6 ? 'Vision Divine Hostel' : 'Vision Paradise Hostel') : 'None (Day Scholar)',
        transportRoute: isHostel ? 'Campus Hostel Resident' : `Route ${String(((seed + roll) % 12) + 1).padStart(2, '0')} - ${locality}`,
        ewsScholarship: 'None',
        medicalNotes: 'Medically Fit',
        allergies: 'None',
        heightCm: String(115 + gradeNum * 5),
        weightKg: String(22 + gradeNum * 3),
        documentsVerified: 'Birth Certificate, Aadhaar Card, Samagra ID, Photos',
        portalEnabled: true,
        hasPortalPassword: true,
        portalAccountStatus: 'ACTIVE',
        mustChangePassword: false,
        attendanceRate,
        avgScore,
        status: 'ACTIVE',
      });
    }
  }
  cachedBaseStudents = list;
  return list;
}

function getAllStudents(state: PersistedOverlay): StudentRecord[] {
  const deletedSet = new Set(state.deletedStudentIds);
  const classNameMap = new Map(state.classes.map((c) => [c.id, `${c.name} - ${c.section}`]));
  const base = getBaseStudents(state)
    .filter((s) => !deletedSet.has(s.id))
    .map((s) => {
      const edit = state.editedStudents[s.id];
      const merged = edit ? { ...s, ...edit } : { ...s };
      merged.className = classNameMap.get(merged.classId) || merged.className;
      const ov = state.studentPasswordOverrides[merged.schoolId.toUpperCase()];
      if (ov) {
        merged.hasPortalPassword = ov.digest !== 'UNASSIGNED';
        merged.portalAccountStatus = ov.status;
        merged.mustChangePassword = ov.mustChange;
      }
      return merged;
    });
  const added = state.addedStudents
    .filter((s) => !deletedSet.has(s.id))
    .map((s) => {
      const edit = state.editedStudents[s.id];
      const merged = edit ? { ...s, ...edit } : { ...s };
      merged.className = classNameMap.get(merged.classId) || merged.className;
      const ov = state.studentPasswordOverrides[merged.schoolId.toUpperCase()];
      if (ov) {
        merged.hasPortalPassword = ov.digest !== 'UNASSIGNED';
        merged.portalAccountStatus = ov.status;
        merged.mustChangePassword = ov.mustChange;
      }
      return merged;
    });
  return [...base, ...added];
}

function getBaseChronosphere(state: PersistedOverlay): ChronosphereFeedbackItem[] {
  if (cachedBaseChronosphere) return cachedBaseChronosphere;
  const students = getBaseStudents(state);
  const classMap = new Map(state.classes.map((c) => [c.id, c]));
  const nowIso = new Date().toISOString();
  cachedBaseChronosphere = students.map((st) => {
    const cls = classMap.get(st.classId);
    const seed = st.id * 19 + st.classId * 7 + st.rollNumber * 3;
    const techScore = 70 + (seed % 28);
    const codingRating = techScore >= 90 ? 5 : techScore >= 78 ? 4 : 3;
    const roboticsRating = techScore >= 88 ? 5 : techScore >= 76 ? 4 : 3;
    const innovationRating = techScore >= 92 ? 5 : techScore >= 80 ? 4 : 3;
    const proficiencyLevel: 'Developing' | 'Proficient' | 'Exemplary' =
      techScore >= 90 ? 'Exemplary' : techScore >= 78 ? 'Proficient' : 'Developing';
    const labTrack = CHRONO_TRACKS[seed % CHRONO_TRACKS.length];
    const projectTitle = CHRONO_PROJECTS[seed % CHRONO_PROJECTS.length];
    return {
      id: st.id,
      studentId: st.id,
      studentSchoolId: st.schoolId,
      studentName: st.fullName,
      rollNumber: st.rollNumber,
      className: st.className,
      teacherId: cls?.classTeacherId || 10,
      teacherName: cls?.classTeacherName || 'Prof. Meera Kulkarni',
      labTrack,
      termLabel: 'Term 1 · 2026-27',
      projectTitle,
      technicalScore: techScore,
      codingRating,
      roboticsRating,
      innovationRating,
      proficiencyLevel,
      strengths: CHRONO_STRENGTHS[seed % CHRONO_STRENGTHS.length],
      areasToImprove: CHRONO_IMPROVEMENTS[seed % CHRONO_IMPROVEMENTS.length],
      mentorComment: `${st.fullName.split(' ')[0]} demonstrated ${proficiencyLevel.toLowerCase()} engagement in ${labTrack} inside the Chronosphere Lab on "${projectTitle}".`,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  });
  return cachedBaseChronosphere;
}

function getAllChronosphere(state: PersistedOverlay): ChronosphereFeedbackItem[] {
  const deleted = new Set(state.deletedChronosphereIds);
  const allStudents = new Map(getAllStudents(state).map((s) => [s.id, s]));
  const base = getBaseChronosphere(state)
    .filter((cf) => !deleted.has(cf.id) && allStudents.has(cf.studentId))
    .map((cf) => {
      const ed = state.editedChronosphere[cf.id];
      const merged = ed ? { ...cf, ...ed } : cf;
      const st = allStudents.get(merged.studentId);
      return st
        ? { ...merged, studentSchoolId: st.schoolId, studentName: st.fullName, rollNumber: st.rollNumber, className: st.className }
        : merged;
    });
  const added = state.chronosphereFeedback
    .filter((cf) => !deleted.has(cf.id))
    .map((cf) => {
      const ed = state.editedChronosphere[cf.id];
      const merged = ed ? { ...cf, ...ed } : cf;
      const st = allStudents.get(merged.studentId);
      return st
        ? { ...merged, studentSchoolId: st.schoolId, studentName: st.fullName, rollNumber: st.rollNumber, className: st.className }
        : merged;
    });
  return [...added, ...base];
}

function getBaseFees(state: PersistedOverlay): FeeInvoice[] {
  if (cachedBaseFees) return cachedBaseFees;
  const students = getBaseStudents(state);
  const out: FeeInvoice[] = [];
  for (const st of students) {
    const gradeNum = parseInt(st.className.replace(/\D+/g, ''), 10) || 5;
    const amount = feeForGrade(gradeNum);
    const id1 = (st.id - 1) * 2 + 1;
    const id2 = id1 + 1;
    out.push({
      id: id1,
      studentId: st.id,
      studentSchoolId: st.schoolId,
      studentName: st.fullName,
      className: st.className,
      title: `Term 1 Tuition Fee (Class ${gradeNum})`,
      category: 'Tuition',
      amount,
      dueDate: '2026-07-15',
      status: 'Paid',
      receiptNumber: `MVA-REC-2026-${String(st.id).padStart(5, '0')}`,
      utrRef: `UTR26T1${String(st.id).padStart(6, '0')}`,
      paymentMethod: 'UPI Verified',
      payerName: st.fatherName,
      payerMobile: st.fatherPhone,
      paidAt: '2026-07-12T10:15:00.000Z',
    });

    const slot = st.id % 20;
    if (slot < 4) {
      out.push({
        id: id2,
        studentId: st.id,
        studentSchoolId: st.schoolId,
        studentName: st.fullName,
        className: st.className,
        title: 'Term 2 Tuition & Chronosphere Lab Fee',
        category: 'Tuition',
        amount,
        dueDate: '2026-12-20',
        status: 'Paid',
        receiptNumber: `MVA-REC-2026-T2-${String(st.id).padStart(5, '0')}`,
        utrRef: `UTR26T2${String(st.id).padStart(6, '0')}`,
        paymentMethod: 'UPI Verified',
        payerName: st.fatherName,
        payerMobile: st.fatherPhone,
        paidAt: '2026-11-28T11:20:00.000Z',
      });
    } else if (slot >= 4 && slot < 7) {
      out.push({
        id: id2,
        studentId: st.id,
        studentSchoolId: st.schoolId,
        studentName: st.fullName,
        className: st.className,
        title: 'Term 2 Tuition & Chronosphere Lab Fee',
        category: 'Tuition',
        amount,
        dueDate: '2026-12-20',
        status: 'Pending Verification',
        receiptNumber: null,
        utrRef: `UTR26PV${String(st.id).padStart(6, '0')}`,
        paymentMethod: 'UPI QR Submit',
        payerName: st.fatherName,
        payerMobile: st.fatherPhone,
        paidAt: null,
      });
    } else if (slot >= 7 && slot < 9) {
      out.push({
        id: id2,
        studentId: st.id,
        studentSchoolId: st.schoolId,
        studentName: st.fullName,
        className: st.className,
        title: 'Term 2 Tuition & Annual Lab Charge',
        category: 'Annual',
        amount,
        dueDate: '2026-11-15',
        status: 'Overdue',
        receiptNumber: null,
        utrRef: null,
        paymentMethod: null,
        payerName: null,
        payerMobile: null,
        paidAt: null,
      });
    } else {
      out.push({
        id: id2,
        studentId: st.id,
        studentSchoolId: st.schoolId,
        studentName: st.fullName,
        className: st.className,
        title: 'Term 2 Tuition & Chronosphere Lab Fee',
        category: 'Tuition',
        amount,
        dueDate: '2026-12-20',
        status: 'Pending',
        receiptNumber: null,
        utrRef: null,
        paymentMethod: null,
        payerName: null,
        payerMobile: null,
        paidAt: null,
      });
    }
  }
  cachedBaseFees = out;
  return out;
}

function getAllFees(state: PersistedOverlay): FeeInvoice[] {
  const deleted = new Set(state.deletedFeeIds);
  const stuMap = new Map(getAllStudents(state).map((s) => [s.id, s]));
  const base = getBaseFees(state)
    .filter((f) => !deleted.has(f.id) && stuMap.has(f.studentId))
    .map((f) => {
      const ed = state.editedFees[f.id];
      const merged = ed ? { ...f, ...ed } : f;
      const st = stuMap.get(merged.studentId);
      return st
        ? { ...merged, studentSchoolId: st.schoolId, studentName: st.fullName, className: st.className }
        : merged;
    });
  const added = state.fees
    .filter((f) => !deleted.has(f.id))
    .map((f) => {
      const ed = state.editedFees[f.id];
      const merged = ed ? { ...f, ...ed } : f;
      const st = stuMap.get(merged.studentId);
      return st
        ? { ...merged, studentSchoolId: st.schoolId, studentName: st.fullName, className: st.className }
        : merged;
    });
  return [...added, ...base];
}

function getBaseTimetable(state: PersistedOverlay): TimetableRow[] {
  if (cachedBaseTimetable) return cachedBaseTimetable;
  const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const slots = ['08:15 – 09:00', '09:00 – 09:45', '09:45 – 10:30', '10:45 – 11:30', '11:30 – 12:15', '12:15 – 01:00'];
  const teachersOnly = state.users.filter((u) => u.role === 'TEACHER');
  const rows: TimetableRow[] = [];
  let ttId = 1;
  state.classes.forEach((cls) => {
    const ct = teachersOnly.find((u) => u.id === cls.classTeacherId) || teachersOnly[0];
    const roomLabel = `Room ${cls.roomNumber}`;
    const periodSpecs = [
      ['Mathematics', ct?.fullName || 'Homeroom Teacher', roomLabel],
      ['Science & Robotics', teachersOnly[(cls.id + 1) % teachersOnly.length]?.fullName || 'Science Faculty', 'Science Lab'],
      ['English Literature', teachersOnly[(cls.id + 2) % teachersOnly.length]?.fullName || 'English Faculty', roomLabel],
      ['Computer Science & AI', teachersOnly[(cls.id + 4) % teachersOnly.length]?.fullName || 'CS Faculty', 'Chronosphere iMac Lab'],
      ['Social Studies', teachersOnly[(cls.id + 3) % teachersOnly.length]?.fullName || 'Humanities Faculty', roomLabel],
      ['Hindi Sahitya', teachersOnly[(cls.id + 5) % teachersOnly.length]?.fullName || 'Hindi Faculty', roomLabel],
    ];
    days.forEach((day, dIdx) => {
      slots.forEach((ts, pIdx) => {
        const rot = periodSpecs[(pIdx + dIdx) % periodSpecs.length];
        rows.push({
          id: ttId++,
          classId: cls.id,
          dayOfWeek: day,
          periodNo: pIdx + 1,
          timeSlot: ts,
          subjectName: rot[0],
          teacherName: rot[1],
          room: rot[2],
        });
      });
    });
  });
  cachedBaseTimetable = rows;
  return rows;
}

function getAttendanceStatusForStudentDate(
  state: PersistedOverlay,
  studentId: number,
  classId: number,
  dateIso: string,
  dayIdx = 0
): InternalAttendance {
  const key = `${studentId}:${dateIso}`;
  if (state.attendanceOverrides[key]) {
    return state.attendanceOverrides[key];
  }
  const mod = (studentId * 13 + dayIdx * 7) % 41;
  let status: InternalAttendance['status'] = 'Present';
  let note = '';
  if (mod === 0 || mod === 21) {
    status = 'Absent';
    note = dayIdx === 0 ? 'Parent leave note received' : 'Medical / family leave';
  } else if (mod === 11) {
    status = 'Late';
    note = 'Arrived 10 mins after morning assembly';
  }
  return {
    id: studentId * 100 + dayIdx + 1,
    studentId,
    classId,
    date: dateIso,
    status,
    note,
  };
}

function getBaseAbsentTodayCount(state: PersistedOverlay): number {
  if (cachedBaseAttendanceTodayCount !== null) return cachedBaseAttendanceTodayCount;
  const todayIso = getSchoolDates()[0] || new Date().toISOString().slice(0, 10);
  const students = getAllStudents(state);
  let count = 0;
  for (const st of students) {
    const rec = getAttendanceStatusForStudentDate(state, st.id, st.classId, todayIso, 0);
    if (rec.status === 'Absent') count++;
  }
  cachedBaseAttendanceTodayCount = count;
  return count;
}

function getAttendanceForStudent(state: PersistedOverlay, st: StudentRecord): InternalAttendance[] {
  const dates = getSchoolDates();
  return dates.map((iso, dIdx) => getAttendanceStatusForStudentDate(state, st.id, st.classId, iso, dIdx));
}

function getMarksForStudent(state: PersistedOverlay, st: StudentRecord): MarkRecord[] {
  const deleted = new Set(state.deletedMarkIds);
  const custom = state.marks.filter((m) => m.studentId === st.id && !deleted.has(m.id));
  const classExams = state.exams.filter((e) => e.classId === st.classId);
  const ex = classExams[0] || state.exams[0];
  const remarksPool = [
    'Strong conceptual accuracy and neat working steps.',
    'Consistent performance across theory and practicals.',
    'Good analytical reasoning; keep revising key formulas.',
    'Exemplary problem solving and active class participation.',
  ];
  const generated: MarkRecord[] = state.subjects.map((subj, sIdx) => {
    const id = 2000000 + st.id * 10 + subj.id;
    const score = 68 + ((st.id * 7 + subj.id * 11 + sIdx * 5) % 30);
    return {
      id,
      studentId: st.id,
      studentSchoolId: st.schoolId,
      studentName: st.fullName,
      subjectId: subj.id,
      subjectName: subj.name,
      examId: ex?.id || 1,
      examTitle: ex?.title || 'Mid-Term Assessment 2026',
      marksObtained: score,
      maxMarks: 100,
      percentage: score,
      grade: computeGrade(score),
      classAvg: 79.4,
      remark: remarksPool[(st.id + sIdx) % remarksPool.length],
      createdAt: new Date().toISOString(),
    };
  }).filter((m) => !deleted.has(m.id));
  return [...custom, ...generated];
}

function getMarksForClass(
  state: PersistedOverlay,
  classId: number,
  subjectId = 0,
  examId = 0
): MarkRecord[] {
  const shiftLinkedIds = new Set(
    state.classHistory
      .filter((h) => Number(h.fromClassId) === Number(classId) || Number(h.toClassId) === Number(classId))
      .map((h) => Number(h.studentId))
  );
  const students = getAllStudents(state).filter(
    (s) => Number(s.classId) === Number(classId) || shiftLinkedIds.has(Number(s.id))
  );
  const out: MarkRecord[] = [];
  for (const st of students) {
    const sm = getMarksForStudent(state, st);
    for (const m of sm) {
      if ((!subjectId || m.subjectId === subjectId) && (!examId || m.examId === examId)) {
        out.push({ ...m, className: st.className });
      }
    }
  }
  return out;
}

function getRemarksForStudent(state: PersistedOverlay, st: StudentRecord): RemarkItem[] {
  const deleted = new Set(state.deletedRemarkIds);
  const custom = state.remarks.filter((r) => r.studentId === st.id && !deleted.has(r.id));
  const cls = state.classes.find((c) => c.id === st.classId);
  const baseId = 3000000 + st.id;
  if (deleted.has(baseId)) return custom;
  const templates: Array<[RemarkItem['category'], RemarkItem['priority'], string]> = [
    ['Academic', 'Low Priority', 'Consistently submits assignments on time and participates thoughtfully in class discussions.'],
    ['Academic', 'Medium Priority', 'Demonstrates strong analytical aptitude in STEM lab sessions and maintains 92%+ attendance.'],
    ['Behavior', 'Low Priority', 'Exemplary house spirit during morning assembly and MacField athletics practice.'],
    ['Progress', 'High Priority', 'Advised extra weekend doubt-clearing practice for upcoming Mid-Term numericals.'],
  ];
  const tmpl = templates[st.id % templates.length];
  return [
    ...custom,
    {
      id: baseId,
      studentId: st.id,
      teacherId: cls?.classTeacherId || 10,
      teacherName: cls?.classTeacherName || 'Homeroom Teacher',
      category: tmpl[0],
      priority: tmpl[1],
      note: tmpl[2],
      createdAt: new Date().toISOString(),
    },
  ];
}

function getActivitiesForStudent(state: PersistedOverlay, st: StudentRecord): InternalActivity[] {
  const deleted = new Set(state.deletedActivityIds);
  const custom = state.activities.filter((a) => a.studentId === st.id && !deleted.has(a.id));
  const cls = state.classes.find((c) => c.id === st.classId);
  const baseId = 4000000 + st.id;
  if (deleted.has(baseId)) return custom;
  const templates: Array<[string, string, string]> = [
    ['STEM & Solar Robotics Showcase', 'Presented a working solar-powered telemetry prototype with live sensor readings.', '/src/assets/images/gallery_science_fair_1796037003790.jpg'],
    ['Chronosphere Apple iMac Coding Sprint', 'Completed multi-stage Python & logic challenges inside the Chronosphere iMac Lab.', '/src/assets/images/gallery_computer_lab_1796037004291.jpg'],
    ['Inter-House MacField Athletics & Football', 'Represented house squad in the 4x100m relay and MacField football league.', '/src/assets/images/campus_aerial_1796037002865.jpg'],
    ['V-MAT Olympiad & Debate Honour', 'Qualified for the regional V-MAT round and moderated the wing assembly forum.', '/src/assets/images/gallery_science_fair_1796037003790.jpg'],
  ];
  const act = templates[(st.id + st.classId) % templates.length];
  return [
    ...custom,
    {
      id: baseId,
      studentId: st.id,
      title: act[0],
      date: '2026-11-22',
      description: `${st.fullName} (${st.className}): ${act[1]}`,
      mediaUrl: act[2],
      mediaType: 'image',
      uploadedBy: cls?.classTeacherName || 'Homeroom Teacher',
    },
  ];
}

function getCloudNotesForStudent(state: PersistedOverlay, st: StudentRecord): InternalCloudNote[] {
  const deleted = new Set(state.deletedCloudNoteIds);
  const custom = state.cloudNotes.filter((n) => n.studentId === st.id && !deleted.has(n.id));
  const baseId = 5000000 + st.id;
  if (deleted.has(baseId)) return custom;
  const samples: Array<[string, string]> = [
    ['Study', 'Revise weekly Mathematics practice questions and organize Chronosphere lab checklist.'],
    ['Exam Prep', 'Review Science diagrams & definitions ahead of upcoming Term-2 unit evaluation.'],
    ['Project', 'Complete robotics/coding reflection notes and submit worksheet before Friday.'],
  ];
  const cn = samples[st.id % samples.length];
  return [
    ...custom,
    {
      id: baseId,
      studentId: st.id,
      category: cn[0],
      content: cn[1],
      createdAt: new Date().toISOString(),
    },
  ];
}

function getClassHistoryForStudent(state: PersistedOverlay, st: StudentRecord): StudentClassHistoryItem[] {
  const custom = state.classHistory.filter((h) => h.studentId === st.id);
  const clsIdx = Math.max(0, state.classes.findIndex((c) => c.id === st.classId));
  const prevCls = state.classes[Math.max(0, clsIdx - 1)] || state.classes[0];
  return [
    ...custom,
    {
      id: 6000000 + st.id,
      studentId: st.id,
      fromClassId: prevCls.id,
      fromClassName: `${prevCls.name} - ${prevCls.section}`,
      fromRollNumber: st.rollNumber,
      toClassId: st.classId,
      toClassName: st.className,
      toRollNumber: st.rollNumber,
      reason: 'Annual Section Allocation 2026-27',
      notes: `Confirmed ${st.className} section placement for session 2026–2027.`,
      academicSession: st.academicSession,
      prevAttendanceRate: st.attendanceRate,
      prevAvgScore: st.avgScore,
      shiftedByUsername: 'Adminmva',
      shiftedByRole: 'ADMIN',
      shiftedAt: new Date().toISOString(),
    },
  ];
}

function findStudentAccountUser(state: PersistedOverlay, username: string): InternalUser | null {
  const direct = state.users.find((u) => u.username.toUpperCase() === username.toUpperCase());
  if (direct) return direct;
  const st = getAllStudents(state).find((s) => s.schoolId.toUpperCase() === username.toUpperCase());
  if (!st) return null;
  const ov = state.studentPasswordOverrides[st.schoolId.toUpperCase()];
  return {
    id: 1000000 + st.id,
    username: st.schoolId,
    role: 'STUDENT',
    fullName: st.fullName,
    email: `${st.schoolId.toLowerCase()}@student.mvaburhanpur.com`,
    phone: st.guardianPhone,
    assignedClassId: st.classId,
    assignedClassName: st.className,
    designation: `Student · ${st.className}`,
    status: ov?.status || 'ACTIVE',
    hasPassword: ov ? ov.digest !== 'UNASSIGNED' : true,
    mustChangePassword: ov?.mustChange || false,
    passwordDigest: ov?.digest || DEFAULT_PASS_DIGESTS.student,
  };
}

function resolveWingForUser(state: PersistedOverlay, u: InternalUser): WingItem | null {
  if (u.wingId) {
    const byId = state.wings.find((w) => w.id === u.wingId);
    if (byId) return byId;
  }
  const byHead = state.wings.find((w) => w.headUserId === u.id);
  return byHead || null;
}

function isStudentLinkedToClassByShiftStatic(state: PersistedOverlay, studentId: number, classId: number): boolean {
  return state.classHistory.some(
    (h) => Number(h.studentId) === Number(studentId) && (Number(h.fromClassId) === Number(classId) || Number(h.toClassId) === Number(classId))
  );
}

function canAccessStudentStatic(state: PersistedOverlay, user: InternalUser, studentId: number): boolean {
  if (user.role === 'ADMIN' || user.role === 'ENROLLMENT_STAFF') return true;
  const st = getAllStudents(state).find((s) => s.id === studentId);
  if (!st) return false;
  if (user.role === 'STUDENT') {
    return st.schoolId.toUpperCase() === user.username.toUpperCase();
  }
  if (user.role === 'TEACHER') {
    if (!user.assignedClassId) return true;
    if (Number(st.classId) === Number(user.assignedClassId)) return true;
    if (isStudentLinkedToClassByShiftStatic(state, studentId, Number(user.assignedClassId))) return true;
    return state.allocations.some((a) => a.teacherId === user.id && Number(a.classId) === Number(st.classId));
  }
  if (user.role === 'WING_HEAD') {
    const w = resolveWingForUser(state, user);
    if (!w) return false;
    const cls = state.classes.find((c) => c.id === st.classId);
    return Boolean(cls && Number(cls.wingId) === Number(w.id));
  }
  return false;
}

function annotateStudentsWithShiftStatic<T extends { id: number; classId: number }>(
  state: PersistedOverlay,
  rows: T[],
  viewerClassId?: number | null
): Array<T & { shiftRelation: 'CURRENT' | 'SHIFTED_IN' | 'SHIFTED_OUT'; latestShift: StudentClassHistoryItem | null; classHistory: StudentClassHistoryItem[] }> {
  return rows.map((r) => {
    const history = state.classHistory.filter((h) => Number(h.studentId) === Number(r.id));
    const latestShift = history[0] || null;
    let shiftRelation: 'CURRENT' | 'SHIFTED_IN' | 'SHIFTED_OUT' = 'CURRENT';
    if (viewerClassId) {
      if (Number(r.classId) === Number(viewerClassId)) {
        if (history.some((h) => Number(h.toClassId) === Number(viewerClassId))) {
          shiftRelation = 'SHIFTED_IN';
        }
      } else if (history.some((h) => Number(h.fromClassId) === Number(viewerClassId) || Number(h.toClassId) === Number(viewerClassId))) {
        shiftRelation = 'SHIFTED_OUT';
      }
    } else if (latestShift) {
      shiftRelation = 'SHIFTED_IN';
    }
    return { ...r, shiftRelation, latestShift, classHistory: history };
  });
}

function checkWingClassAccessStatic(
  state: PersistedOverlay,
  user: InternalUser,
  classId: number | null
): { ok: true } | { ok: false; status: number; error: string } {
  if (user.role === 'WING_HEAD') {
    const w = resolveWingForUser(state, user);
    if (!w) return { ok: false, status: 403, error: 'No Wing is assigned to your Wing Head account.' };
    if (!classId || !Number.isInteger(classId) || classId <= 0) {
      return { ok: false, status: 400, error: 'Please select a class belonging to your assigned Wing.' };
    }
    const cls = state.classes.find((c) => c.id === classId);
    if (!cls) return { ok: false, status: 404, error: 'Class not found.' };
    if (Number(cls.wingId) !== Number(w.id)) {
      return { ok: false, status: 403, error: 'You can only manage records for classes inside your assigned Wing.' };
    }
  }
  return { ok: true };
}

function toAuthUser(state: PersistedOverlay, u: InternalUser): AuthUser {
  let linkedStudents: StudentRecord[] = [];
  const allStudents = getAllStudents(state);
  if (u.role === 'STUDENT') {
    linkedStudents = allStudents.filter((s) => s.schoolId.toUpperCase() === u.username.toUpperCase());
  }
  const cls = u.assignedClassId ? state.classes.find((c) => c.id === u.assignedClassId) : null;
  const wing = resolveWingForUser(state, u);
  return {
    id: u.id,
    username: u.username,
    role: u.role,
    fullName: u.fullName,
    email: u.email,
    phone: u.phone,
    assignedClassId: u.assignedClassId,
    assignedClassName: cls ? `${cls.name} - ${cls.section}` : u.assignedClassName || null,
    wingId: wing?.id ?? u.wingId ?? null,
    wingName: wing?.name ?? u.wingName ?? null,
    wingGradeRange: wing?.gradeRangeLabel ?? u.wingGradeRange ?? null,
    designation: u.designation || '',
    department: u.department || '',
    qualification: u.qualification || '',
    address: u.address || '',
    joiningDate: u.joiningDate || '',
    notes: u.notes || '',
    status: u.status,
    mustChangePassword: Boolean(u.mustChangePassword),
    linkedStudents,
  };
}

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function makeStaticToken(userId: number, username: string): string {
  const payload = btoa(unescape(encodeURIComponent(JSON.stringify({ userId, username, staticMode: true, iat: Date.now() }))));
  return `static.${payload}.local`;
}

export function clearStaticSession(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(STATIC_SESSION_KEY);
  } catch {
    // ignore
  }
}

function parseStaticToken(headers?: Headers): number | null {
  const authHeader = headers?.get('Authorization') || '';
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (bearer) {
    if (!bearer.startsWith('static.')) {
      return null;
    }
    try {
      const part = bearer.split('.')[1];
      const parsed = JSON.parse(decodeURIComponent(escape(atob(part)))) as { userId?: number };
      if (parsed.userId) return parsed.userId;
    } catch {
      return null;
    }
  }
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(STATIC_SESSION_KEY);
      if (raw) return Number(raw);
    } catch {
      // ignore
    }
  }
  return null;
}

function getAuthedUser(state: PersistedOverlay, headers?: Headers): InternalUser | null {
  const uid = parseStaticToken(headers);
  if (!uid) return null;
  if (uid >= 1000000) {
    const stId = uid - 1000000;
    const st = getAllStudents(state).find((s) => s.id === stId);
    if (!st) return null;
    return findStudentAccountUser(state, st.schoolId);
  }
  return state.users.find((u) => u.id === uid && u.status === 'ACTIVE') || null;
}

export async function handleStaticPortalRequest(
  rawUrl: string,
  init?: RequestInit,
  headers?: Headers
): Promise<Response> {
  const state = getState();
  const parsedUrl = new URL(rawUrl, typeof window !== 'undefined' ? window.location.origin : 'http://localhost');
  const pathname = parsedUrl.pathname;
  const method = (init?.method || 'GET').toUpperCase();

  let body: any = {};
  if (typeof init?.body === 'string' && init.body.trim()) {
    try {
      body = JSON.parse(init.body);
    } catch {
      body = {};
    }
  }

  // ---- Public Settings ----
  if (method === 'GET' && pathname === '/api/school/settings') {
    const allStudents = getAllStudents(state);
    return jsonResponse({
      ...state.settings,
      totalStudents: allStudents.length,
      totalClasses: state.classes.length,
    });
  }

  // ---- Auth ----
  if (method === 'POST' && pathname === '/api/auth/login') {
    const username = String(body.username || '').trim();
    const password = String(body.password || '');
    if (!username || !password) {
      return jsonResponse({ error: 'Please enter both your School ID / Username and password.' }, 400);
    }
    if (username.includes('@')) {
      return jsonResponse(
        { error: 'Email login is disabled. Please sign in with your assigned School ID (e.g. Adminmva, WH-MANTRA, ENR-01, FEE-01, TCH-01, or STU-10A-001).' },
        400
      );
    }
    if (/^PAR-/i.test(username)) {
      return jsonResponse(
        { error: 'Separate Parent logins have been removed. Parents can sign in directly using their child’s Student School ID (e.g. STU-10A-001).' },
        401
      );
    }
    const user = findStudentAccountUser(state, username);
    if (!user) {
      return jsonResponse({ error: 'Invalid School ID or password. Check your issued credentials and try again.' }, 401);
    }
    if ((user.role as string) === 'PARENT') {
      return jsonResponse(
        { error: 'Separate Parent logins have been removed. Please sign in with the Student School ID (e.g. STU-10A-001).' },
        401
      );
    }
    if (user.status !== 'ACTIVE') {
      return jsonResponse({ error: 'This portal account has been disabled by School Administration.' }, 403);
    }
    if (!user.passwordDigest || user.passwordDigest === 'UNASSIGNED') {
      return jsonResponse(
        { error: 'No password has been assigned to this account yet. Please ask the School Administrator to set your password in the Admin Panel.' },
        401
      );
    }
    const ok = await verifyPasswordClient(password, user.passwordDigest);
    if (!ok) {
      return jsonResponse({ error: 'Invalid School ID or password.' }, 401);
    }
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(STATIC_SESSION_KEY, String(user.id));
      } catch {
        // ignore
      }
    }
    const token = makeStaticToken(user.id, user.username);
    state.auditLogs.unshift({
      id: state.nextId++,
      actorUsername: user.username,
      actorRole: user.role,
      action: 'PORTAL_SIGN_IN',
      target: user.username,
      details: 'Signed into portal session',
      createdAt: new Date().toISOString(),
    });
    saveState(state);
    return jsonResponse({ token, user: toAuthUser(state, user) });
  }

  if (method === 'POST' && pathname === '/api/auth/logout') {
    clearStaticSession();
    return jsonResponse({ ok: true });
  }

  if (method === 'POST' && pathname === '/api/auth/forgot-password') {
    const uname = String(body.username || '').trim();
    if (!uname) return jsonResponse({ error: 'Enter your Username or School ID.' }, 400);
    return jsonResponse({
      ok: true,
      message: `Password reset request recorded for ${uname}. Please contact the MVA Admin Office (+91 93025 11111) or your class teacher for temporary credential verification.`,
    });
  }

  // ---- Assistant ----
  const currentUser = getAuthedUser(state, headers);

  if (pathname === '/api/assistant/ask' && method === 'POST') {
    const rawQ = String(body.query || body.question || body.message || '').trim();
    if (!rawQ) {
      return jsonResponse({ error: 'Please enter a question for the MVA Assistant.' }, 400);
    }
    const lower = rawQ.toLowerCase();
    const preferredLang = String(body.language || '').trim();

    type StaticLang = 'en' | 'hi' | 'mr' | 'hinglish';
    let lang: StaticLang = 'en';
    if (/\b(in marathi|marathi me|marathi madhe|मराठीत)\b/i.test(lower)) lang = 'mr';
    else if (/\b(in hindi|hindi me|hindi mein|हिंदी में|हिन्दी में)\b/i.test(lower)) lang = 'hi';
    else if (/\b(in hinglish|hinglish me|hinglish)\b/i.test(lower)) lang = 'hinglish';
    else if (/\b(in english|english me|english mein)\b/i.test(lower)) lang = 'en';
    else if (/[\u0900-\u097F]/.test(rawQ)) {
      lang = /(आहे|आहेत|माहिती|किती|कसे|कशी|सांगा|शाळा|शिक्षक|विद्यार्थी|शुल्क|माझे|पाहिजे)/.test(rawQ) ? 'mr' : 'hi';
    } else if (
      /\b(kya|kaise|kitna|kitni|kitne|kaun|kahan|kab|batao|bataiye|chahiye|mera|meri|humara|mujhe|hain|hai|nahi|karna|kare|padhai|shikshak|vidyarthi|kaksha|shulk|madad)\b/i.test(
        lower
      )
    ) {
      lang = 'hinglish';
    } else if (preferredLang === 'hi' || preferredLang === 'mr' || preferredLang === 'hinglish') {
      lang = preferredLang as StaticLang;
    }

    const pick = (m: { en: string; hi: string; mr?: string; hinglish?: string }) =>
      lang === 'mr' ? m.mr || m.hi : lang === 'hi' ? m.hi : lang === 'hinglish' ? m.hinglish || m.en : m.en;

    type StaticStyle = 'default' | 'short' | 'bullets' | 'formal' | 'kids' | 'casual' | 'poem' | 'table';
    let style: StaticStyle = 'default';
    if (/\b(poem|poetry|shayari|rhyme|story|kahani|kavita)\b/i.test(lower) || /(कविता|शायरी|कहानी)/.test(rawQ)) style = 'poem';
    else if (/\b(table|compare|comparison|vs\.?)\b/i.test(lower) || /(तालिका|तुलना)/.test(rawQ)) style = 'table';
    else if (/\b(formal|official|letter|email)\b/i.test(lower) || /(औपचारिक|पत्र)/.test(rawQ)) style = 'formal';
    else if (/\b(kid|kids|child|simple|easy|eli5)\b/i.test(lower) || /(बच्चों|आसान शब्दों)/.test(rawQ)) style = 'kids';
    else if (/\b(short|brief|concise|tldr|quick|one line|2 lines?)\b/i.test(lower) || /(संक्षेप|छोटा|एक लाइन)/.test(rawQ)) style = 'short';
    else if (/\b(bullet|bullets|points|list|steps)\b/i.test(lower) || /(पॉइंट्स|बिंदुओं|लिस्ट)/.test(rawQ)) style = 'bullets';
    else if (/\b(casual|friendly|fun|cool|emoji)\b/i.test(lower) || /(दोस्ताना|मजेदार)/.test(rawQ)) style = 'casual';

    const allStudents = getAllStudents(state);
    const allFees = getAllFees(state);
    const workspaceMode = String(body.workspaceMode || '').trim();
    const role = currentUser?.role || String(body.role || 'GUEST');
    const explicitNav =
      /\b(open|go to|navigate|switch to|take me|launch|show me the|jump to|redirect|visit|start|kholo|kholiye|le chalo|le jao)\b/i.test(
        rawQ
      ) ||
      /(खोलो|खोलें|खोलिए|दिखाओ|दिखाएं|दिखाइए|ले जाओ|ले चलो|ले जाएं)/.test(rawQ) ||
      lower.startsWith('show ');
    let actionTab: string | null = null;
    let actionTabLabel: string | null = null;
    const parts: string[] = [];

    const setTab = (id: string, label: string) => {
      if (!actionTab) {
        actionTab = id;
        actionTabLabel = label;
      }
    };

    // 0. Whole-app guide / all sections / new user onboarding
    if (
      /\b(all\b[^.!?\n]{0,40}\bsections?|every\b[^.!?\n]{0,40}\bsections?|all\b[^.!?\n]{0,30}\btabs?|whole app|entire app|about this app|about the app|app info|app guide|app feature|new user|first time|how does this app|how to use|walkthrough|tutorial|all module|all portal|redirect|navigate)\b/i.test(
        lower
      ) ||
      /(सभी सेक्शन|पूरे ऐप|पूरा ऐप|नया यूज़र|ऐप कैसे|नवीन वापरकर्ता|संपूर्ण अॅप)/.test(rawQ)
    ) {
      parts.push(...formatCompleteAppGuideForRole(role, lang, workspaceMode));
    }

    if (
      /\b(parent login|parent enrollment|parent account|link parent|parent links?|wing parents?|par-)\b/i.test(lower) ||
      /(पैरेंट लॉगिन|अभिभावक लॉगिन)/.test(rawQ)
    ) {
      parts.push(
        pick({
          en: `No Separate Parent Login Needed:\n- Separate Parent logins (PAR-...) and Parent Enrollment have been removed across Admin, Wing Head, and Enrollment portals.\n- Parents view all attendance, marks, homework, 3 GB study notes, Chronosphere feedback, notices, messages, and pay fees directly by signing in with their child's Student School ID (e.g. STU-10A-001).`,
          hi: `अलग पैरेंट लॉगिन की आवश्यकता नहीं है:\n- एडमिन, विंग हेड और एनरोलमेंट पोर्टल से अलग Parent Login और Parent Enrollment हटा दिए गए हैं।\n- अभिभावक सीधे अपने बच्चे की Student School ID (जैसे STU-10A-001) से लॉगिन करके उपस्थिति, अंक, होमवर्क, नोट्स, संदेश और फीस देख सकते हैं।`,
          hinglish: `Separate Parent Login ki zaroorat nahi hai:\n- Admin, Wing Head aur Enrollment portal se alag Parent Login aur Parent Enrollment hata diye gaye hain.\n- Parents seedhe apne bachche ke Student School ID (jaise STU-10A-001) se login karke saari details aur fees dekh sakte hain.`,
        })
      );
    }

    if (
      /\b(branding|activity logs?|audit logs?|faculty & account|id card|profile|messages|forgot[^.!?\n]{0,20}password|reset[^.!?\n]{0,20}password|cloud workspace|dark mode|theme|print|csv|export|sidebar)\b/i.test(
        lower
      )
    ) {
      parts.push(
        pick({
          en: `Key App Utility Sections & Tools:\n- School Branding (Admin): Update School Name, Motto, CBSE Affiliation, Year, Phone/Email, Merchant UPI ID & Logo.\n- Activity Logs (Admin): Audit trail of logins, UTR verifications, class shifts & uploads.\n- Faculty & Student Logins (Admin & Enrollment): Manage staff/teacher accounts; families sign in with their child's Student School ID (STU-...).\n- Exam Datesheet & Messages: Built into Wing Head, Teacher, and Student & Family portals.\n- Profile, Digital ID Card & Password Change: In Student & Family Portal ("Profile & ID Card") plus "Forgot password?" on Login.`,
          hi: `ऐप के प्रमुख टूल्स:\n- School Branding व Activity Logs (Admin), Faculty & Student Logins, Exam Datesheet, Messages, Digital ID Card और Password Change/Reset सभी पोर्टल में उपलब्ध हैं। अभिभावक सीधे Student School ID (STU-...) से लॉगिन करते हैं।`,
          hinglish: `App ke Special Sections aur Tools:\n- School Branding aur Activity Logs (Admin), Faculty & Student Logins, Exam Datesheet, Messages, Digital ID Card aur Password Reset/Change sabhi portals me available hain. Parents seedhe Student School ID (STU-...) se login karte hain.`,
        })
      );
    }

    // Guest / Cloud explicit redirect targets
    if (workspaceMode === 'CLOUD' || role === 'CLOUD_MEMBER') {
      if (/\b(school id|school login|portal sign in|switch back)\b/i.test(lower)) setTab('cloud:school-login', 'School ID Sign In');
      else if (/\b(fee|fees|ledger|upi)\b/i.test(lower) || /(फीस|शुल्क)/.test(rawQ)) setTab('cloud:fees', 'Cloud Fee Ledger');
      else if (/\b(notice|notices|circular)\b/i.test(lower) || /(नोटिस|सूचना)/.test(rawQ)) setTab('cloud:notices', 'Cloud Notices');
      else if (/\b(note|notes|profile|record)\b/i.test(lower) || /(नोट्स)/.test(rawQ)) setTab('cloud:records', 'Profile & Cloud Notes');
      else setTab('cloud:students', 'Cloud Students DB');
    } else if (role === 'GUEST') {
      if (
        /\b(forgot[^.!?\n]{0,20}password|reset[^.!?\n]{0,20}password|password[^.!?\n]{0,15}bhul)\b/i.test(lower) ||
        /(पासवर्ड भूल|पासवर्ड रीसेट)/.test(rawQ)
      ) {
        setTab('guest:forgot-password', 'Reset Password Window');
      } else if (
        /\b(sign in|login|log in|portal login|new user|how to start)\b/i.test(lower) ||
        /(लॉगिन|साइन इन|नया यूज़र)/.test(rawQ)
      ) {
        setTab('guest:login', 'Portal Sign In Card');
      } else if (/\b(tour|guided tour|3d tour)\b/i.test(lower) || /(टूर)/.test(rawQ)) {
        setTab('guest:tour', '3D Campus Guided Tour');
      } else if (/\b(school photo|photos|gallery)\b/i.test(lower) || /(फोटो|तस्वीर)/.test(rawQ)) {
        setTab('guest:photos', 'Google Earth School Photos');
      } else if (/\b(3d|campus model|island|taj)\b/i.test(lower) || /(3डी|ताजमहल)/.test(rawQ)) {
        setTab('guest:campus', 'Live 3D Campus Island');
      } else if (/\b(online fee|fee|fees|upi|utr|pay)\b/i.test(lower) || /(फीस|शुल्क)/.test(rawQ)) {
        setTab('guest:online-fees', 'Verified Online Fee Checkout');
      } else if (/\b(student directory|enroll|roster)\b/i.test(lower)) {
        setTab('guest:student-directory', 'Student Directory & Enrollment');
      } else if (/\b(homework|notes|chronosphere|3gb|academics|marks|attendance)\b/i.test(lower)) {
        setTab('guest:academics', 'Academics & Feature Showcase');
      } else if (
        /\b(portal|portals|all\b[^.!?\n]{0,30}\bsections?|every\b[^.!?\n]{0,30}\bsections?|whole app|app guide|role)\b/i.test(
          lower
        ) ||
        /(सभी सेक्शन|पूरे ऐप)/.test(rawQ)
      ) {
        setTab('guest:portals', 'Campus Role Portals');
      } else if (/\b(cbse|disclosure|admission|v-mat|hostel)\b/i.test(lower) || /(एडमिशन|प्रवेश|हॉस्टल)/.test(rawQ)) {
        setTab('guest:cbse-disclosure', 'CBSE Disclosure & 2027–28 Admissions');
      }
    } else {
      if (role === 'ADMIN' && /\b(branding|merchant upi|logo)\b/i.test(lower)) setTab('branding', 'School Branding');
      else if (role === 'ADMIN' && /\b(activity logs?|audit logs?|audit trail)\b/i.test(lower)) setTab('activity', 'Activity Logs');
      else if (role === 'ADMIN' && /\b(cloud db|cloud database|backup)\b/i.test(lower)) setTab('cloud-db', 'Cloud Database');
      else if (
        (role === 'ADMIN' || role === 'ENROLLMENT_STAFF' || role === 'WING_HEAD') &&
        /\b(parent enrollment|link parent|parent links?|parent login|parent password|edit parent|manage parent|wing parents?|par-)\b/i.test(
          lower
        )
      ) {
        setTab(
          role === 'WING_HEAD' ? 'students' : 'student-directory',
          role === 'WING_HEAD' ? 'Wing Students & Shifts' : 'Student Directory & Logins'
        );
      } else if (role === 'ADMIN' && /\b(faculty & account|user account|staff account)\b/i.test(lower)) setTab('users', 'Faculty & Accounts');
      else if (/\b(message|messages|inbox|chat with teacher|message parent)\b/i.test(lower) || /(संदेश|मैसेज)/.test(rawQ)) {
        if (role === 'TEACHER' || role === 'STUDENT') setTab('messages', 'Student & Family Messages');
      } else if (role === 'STUDENT' && /\b(id card|profile|change password)\b/i.test(lower)) {
        setTab('profile', 'Profile & ID Card');
      } else if (/\b(exam timetable|datesheet|exam schedule|exam)\b/i.test(lower) || /(परीक्षा समय|डेटशीट)/.test(rawQ)) {
        if (role === 'WING_HEAD' || role === 'TEACHER' || role === 'STUDENT') setTab('exams', 'Exam Datesheet');
      }
    }

    // 1. Class / Section / Teacher lookup (ignore "3D" unless prefixed/hyphenated)
    const rawClassMatch = rawQ.match(/(?:class|kaksha|grade|कक्षा\s*)?\b(\d{1,2})\s*[-– ]?\s*([A-Ea-e])\b/i);
    const classMatch =
      rawClassMatch &&
      !(
        rawClassMatch[1] === '3' &&
        rawClassMatch[2].toUpperCase() === 'D' &&
        !/\b(class|kaksha|grade)\b|कक्षा|[-–]/i.test(rawClassMatch[0])
      )
        ? rawClassMatch
        : null;
    const gradeMatch = !classMatch ? rawQ.match(/(?:class|kaksha|कक्षा)\s*(\d{1,2})\b/i) : null;
    const tchMatch = rawQ.match(/\b(TCH-\d+)\b/i);

    if (classMatch) {
      const g = Number(classMatch[1]);
      const sec = classMatch[2].toUpperCase();
      const cls = state.classes.find((c) => c.name.toLowerCase() === `class ${g}` && c.section.toUpperCase() === sec);
      if (cls) {
        const teacher = state.users.find((u) => u.id === cls.classTeacherId);
        const wing = state.wings.find((w) => w.id === cls.wingId);
        const clsCount = allStudents.filter((s) => s.classId === cls.id).length;
        parts.push(
          `Class ${g}-${sec} (${wing?.name || 'MVA'}):\n- Room: ${cls.roomNumber}\n- Class Teacher: ${teacher?.fullName || 'Assigned'} (${teacher?.username || 'N/A'})\n- Enrolled Students: ${clsCount}`
        );
        if (role !== 'GUEST' && workspaceMode !== 'CLOUD') {
          setTab(role === 'TEACHER' ? 'class-students' : 'classes', 'Classes & Sections');
        }
      }
    } else if (gradeMatch) {
      const g = Number(gradeMatch[1]);
      const secs = state.classes.filter((c) => c.name.toLowerCase() === `class ${g}`);
      if (secs.length > 0) {
        parts.push(
          `Class ${g} Sections:\n` +
            secs
              .map((c) => {
                const t = state.users.find((u) => u.id === c.classTeacherId);
                return `- ${c.name}-${c.section} (Room ${c.roomNumber}): ${t?.fullName || 'Assigned'} (${t?.username || 'N/A'})`;
              })
              .join('\n')
        );
      }
    }

    if (tchMatch) {
      const t = state.users.find((u) => u.role === 'TEACHER' && u.username.toUpperCase() === tchMatch[1].toUpperCase());
      if (t) {
        const cls = state.classes.find((c) => c.id === t.assignedClassId);
        const wing = state.wings.find((w) => w.id === t.wingId);
        parts.push(
          `Teacher Details (${t.username}):\n- Name: ${t.fullName} (${t.designation})\n- Assigned Class: ${cls ? `${cls.name} - ${cls.section}` : 'Assigned'} (${wing?.name || 'MVA Campus'})`
        );
      }
    }

    // 2. Leadership
    if (
      /\b(principal|vice.?principal|founder|chairman|director|chouksey|parmar|monika|kaun hai)\b/i.test(lower) ||
      /(प्रिंसिपल|प्राचार्य|चेयरमैन|संस्थापक|डायरेक्टर|कौन हैं)/.test(rawQ)
    ) {
      parts.push(
        `MVA Burhanpur Leadership:\n` + MVA_LEADERSHIP.map((l) => `- ${l.role}: ${l.name} (${l.note})`).join('\n')
      );
    }

    // 3. Fees & UPI
    if (
      /\b(fee|fees|tuition|upi|utr|pay|receipt|invoice|shulk|kitni)\b/i.test(lower) ||
      /(फीस|शुल्क|भुगतान|रसीद|यूपीआई)/.test(rawQ)
    ) {
      parts.push(
        pick({
          en: `Official 2027–28 Fee Schedule:\n${MVA_OFFICIAL_FEE_PRESETS_2027_28.map((f) => `- ${f.label}: ₹${f.amount.toLocaleString('en-IN')}`).join('\n')}\n- Online Payment (0% Fee): Open Fee Status -> Pay Online to pay from anywhere via PhonePe, Google Pay, Paytm, BHIM deep links, live scannable UPI QR (or Download QR for Gallery), or NEFT/NetBanking (${state.settings.merchantUpiId}) and submit your 12-digit UTR for verified receipt.`,
          hi: `आधिकारिक 2027–28 स्कूल एवं हॉस्टल फीस:\n${MVA_OFFICIAL_FEE_PRESETS_2027_28.map((f) => `- ${f.label}: ₹${f.amount.toLocaleString('en-IN')}`).join('\n')}\n- ऑनलाइन भुगतान: Fee Status टैब में Pay Online से PhonePe, Google Pay, Paytm डायरेक्ट लिंक, स्कैनेबल UPI QR या NEFT (${state.settings.merchantUpiId}) से भुगतान कर 12-अंक का UTR दर्ज करें।`,
          hinglish: `Official 2027–28 Fee Schedule:\n${MVA_OFFICIAL_FEE_PRESETS_2027_28.map((f) => `- ${f.label}: ₹${f.amount.toLocaleString('en-IN')}`).join('\n')}\n- Online Payment: Fee Status tab me Pay Online se PhonePe, GPay, Paytm link, scannable UPI QR ya NEFT (${state.settings.merchantUpiId}) se pay karke 12-digit UTR submit karein.`,
        })
      );
      if (role !== 'GUEST' && workspaceMode !== 'CLOUD') {
        setTab(role === 'WING_HEAD' ? 'mva-campus' : 'fees', 'Fee Ledger & UPI Checkout');
      }
    }

    // 4. Wings & Wing Head Controls & Dual-Access Section Shifting
    if (
      /\b(wing|building|mantra|petal|paradise|divine|udaan|wing head|assign teacher|teacher login|edit teacher|shift(?:ing|ed|s)?|segregat)\b/i.test(
        lower
      ) ||
      /(विंग|विंग हेड|टीचर लॉगिन|शिफ्ट)/.test(rawQ)
    ) {
      parts.push(
        `5 Campus Building Wings:\n` +
          state.wings
            .map((w) => {
              const head = state.users.find((u) => u.id === w.headUserId);
              return `- ${w.name} (${w.gradeRangeLabel}, ${w.genderScope}): Head ${head?.fullName || 'Assigned'} (${w.headDesignation})`;
            })
            .join('\n') +
          `\n- Wing Head Portal (All 12 Editable Sections): Add/edit Classes, Wing Teachers & Logins, Wing Students (add/edit/shift preserving BOTH old and new Homeroom Teacher access & prior-class history), plus Homework, 3 GB Notes, Exams, Timetable, Notices, Calendar, and Gallery.`
      );
      if (role === 'ADMIN') setTab('wings', 'Wing Heads & Buildings');
      else if (role === 'WING_HEAD') setTab(/\b(teachers?|login)\b/i.test(lower) ? 'teachers' : 'students', 'Wing Management');
      else if (role === 'ENROLLMENT_STAFF') setTab('student-directory', 'Add & List Students');
    }

    // 5. 3 GB Large File Upload, Homework, Notes, Timetable
    if (
      /\b(upload|3gb|3 gb|pdf|xlsx|homework|note|timetable|schedule|file)\b/i.test(lower) ||
      /(अपलोड|पीडीएफ|एक्सेल|होमवर्क|नोट्स|टाइमटेबल)/.test(rawQ)
    ) {
      parts.push(
        pick({
          en: `Homework, Study Notes & 3 GB File Upload:\n- Teachers, Wing Heads & Admins can upload PDF, XLSX/CSV, DOCX, PPTX, ZIP, or videos up to 3 GB per file in Homework, Study Notes, Notices, and Messages.\n- Live totals: ${state.homework.length} Homework items, ${state.notes.length} Study Notes, and 2,160+ Timetable periods across all 60 classes.`,
          hi: `होमवर्क, स्टडी नोट्स और 3 GB फ़ाइल अपलोड:\n- शिक्षक, विंग हेड और एडमिन 3 GB तक की PDF, Excel (.xlsx), Word या वीडियो फ़ाइल अपलोड कर सकते हैं।\n- कुल ${state.homework.length} होमवर्क और ${state.notes.length} स्टडी नोट्स लाइव हैं।`,
          hinglish: `Homework, Study Notes aur 3 GB Upload:\n- Teachers, Wing Heads aur Admin 3 GB tak ki PDF, XLSX, DOCX ya video files Homework aur Notes library me upload kar sakte hain.\n- Abhi ${state.homework.length} Homework aur ${state.notes.length} Study Notes available hain.`,
        })
      );
      if (role === 'STUDENT' || role === 'TEACHER' || role === 'WING_HEAD' || role === 'ADMIN') {
        const targetT = lower.includes('homework') ? 'homework' : lower.includes('timetable') ? 'timetable' : 'notes';
        setTab(targetT, targetT === 'homework' ? 'Homework' : targetT === 'timetable' ? 'Timetable' : 'Study Notes');
      }
    }

    // 6. Chronosphere
    if (/\b(chronosphere|robotics|ai lab|imac|coding)\b/i.test(lower) || /(क्रोनोस्फीयर|रोबोटिक्स)/.test(rawQ)) {
      parts.push(
        `Chronosphere AI & Robotics Hub (18,000+ sq ft, 500+ Apple iMacs): Covers ${CHRONOSPHERE_LAB_TRACKS.join(', ')} with coding, robotics & innovation ratings for every student.`
      );
      if (role === 'TEACHER' || role === 'STUDENT') {
        setTab('chronosphere', 'Chronosphere Lab Feedback');
      }
    }

    // 7. Residential Hostels, 3D Campus & Disclosure
    if (
      /\b(hostel|boarding|mess|swad sansad|campus|3d|taj|hospital|background|moving|cbse|affiliation)\b/i.test(lower) ||
      /(हॉस्टल|3डी|कैंपस|अस्पताल)/.test(rawQ)
    ) {
      parts.push(
        `Macro Vision Academy Burhanpur (CBSE Affiliation ${MVA_DISCLOSURE_FACTS.cbseAffiliationNo}):\n- Hostels: ${MVA_RESIDENTIAL_WINGS.map((h) => `${h.name} (${h.scope})`).join(' | ')}\n- 3D Campus & Cosmic UI: Interactive Google Earth 3D Campus with 8 camera presets, 3 lighting modes, guided tour, and animated cosmic backdrop.`
      );
      if (role !== 'GUEST' && workspaceMode !== 'CLOUD') setTab('mva-campus', 'MVA Campus Guide');
    }

    // 8. Match Official mvaburhanpur.com Website Knowledge Index
    const websiteMatches = MVA_WEBSITE_KNOWLEDGE_INDEX.filter((item) =>
      item.keywords.some((kw) => lower.includes(kw) || rawQ.includes(kw))
    );
    const websiteSources = websiteMatches.slice(0, 3).map((m) => ({ title: m.title, url: m.url }));
    if (websiteMatches.length > 0 && parts.length < 3) {
      parts.push(
        pick({
          en: `Official School Website (mvaburhanpur.com):\n${websiteMatches
            .slice(0, 2)
            .map((m) => `- ${m.title}: ${m.summary}`)
            .join('\n')}`,
          hi: `स्कूल की आधिकारिक वेबसाइट (mvaburhanpur.com) से जानकारी:\n${websiteMatches
            .slice(0, 2)
            .map((m) => `- ${m.title}: ${m.summary}`)
            .join('\n')}`,
          mr: `शाळेच्या अधिकृत वेबसाइटवरून (mvaburhanpur.com) माहिती:\n${websiteMatches
            .slice(0, 2)
            .map((m) => `- ${m.title}: ${m.summary}`)
            .join('\n')}`,
          hinglish: `Official Website (mvaburhanpur.com) se Info:\n${websiteMatches
            .slice(0, 2)
            .map((m) => `- ${m.title}: ${m.summary}`)
            .join('\n')}`,
        })
      );
    }

    if (
      /\b(how many|total|count|student|teacher|class|notice|event|attendance|mark|stats)\b/i.test(lower) ||
      /(कितने|कुल|छात्र|टीचर|अटेंडेंस|नोटिस)/.test(rawQ)
    ) {
      const paidCnt = allFees.filter((f) => f.status === 'Paid').length;
      const pendCnt = allFees.length - paidCnt;
      parts.push(
        `Live Portal Directory Metrics:\n- Students: ${allStudents.length.toLocaleString()} across ${state.classes.length} sections (60/section)\n- Teachers: ${state.users.filter((u) => u.role === 'TEACHER').length} | Campus Wings: ${state.wings.length}\n- Fees: ${paidCnt.toLocaleString()} Paid, ${pendCnt.toLocaleString()} Pending/Overdue\n- Notices: ${state.notices.length} | Events: ${state.events.length}`
      );
      if (role !== 'GUEST' && workspaceMode !== 'CLOUD') {
        setTab(role === 'ADMIN' ? 'student-directory' : role === 'TEACHER' ? 'class-students' : 'overview', 'Live Directory');
      }
    }

    if (parts.length === 0) {
      const activeGuide = getRoleGuide(role, workspaceMode);
      parts.push(
        pick({
          en: `Namaste${currentUser ? ` ${currentUser.fullName}` : ''}! I help you with BOTH the entire MVA App (${activeGuide.title}: ${activeGuide.sections.length} sections) AND https://www.mvaburhanpur.com/ + live school DB (${allStudents.length.toLocaleString()} students, ${state.classes.length} classes, 5 wings, 2027–28 fees, Chronosphere, 3 GB uploads, 3D Campus). Say "Explain all app sections" or "Open ..." to jump straight to any section!`,
          hi: `नमस्ते${currentUser ? ` ${currentUser.fullName}` : ''}! मैं MVA ऐप के सभी सेक्शन (${activeGuide.title}: ${activeGuide.sections.length} सेक्शन) और https://www.mvaburhanpur.com/ + लाइव स्कूल डेटाबेस दोनों में मदद करता हूँ। आप "सभी सेक्शन समझाएं" या किसी भी सेक्शन को खोलने के लिए बोल सकते हैं!`,
          mr: `नमस्कार${currentUser ? ` ${currentUser.fullName}` : ''}! मी तुम्हाला संपूर्ण MVA अॅपमधील सर्व विभाग (${activeGuide.sections.length} विभाग) आणि शाळेची संपूर्ण माहिती मराठीत देऊ शकतो.`,
          hinglish: `Namaste${currentUser ? ` ${currentUser.fullName}` : ''}! Main aapko pure MVA App (${activeGuide.title} ke sabhi ${activeGuide.sections.length} sections) aur https://www.mvaburhanpur.com/ + live school DB dono me madad aur redirect kar sakta hoon!`,
        })
      );
    }

    let reply = parts.join('\n\n');
    if (style === 'short') {
      const compact = parts[0].split('\n').slice(0, 3).join(' ');
      reply = compact.length > 320 ? `${compact.slice(0, 317).trim()}...` : compact;
    } else if (style === 'bullets') {
      reply = parts
        .flatMap((p) => p.split('\n').map((l) => l.trim()).filter(Boolean))
        .map((l) => (l.startsWith('- ') || l.endsWith(':') ? l : `- ${l}`))
        .slice(0, 14)
        .join('\n');
    } else if (style === 'formal') {
      reply = `Respected Sir/Madam,\n\n${reply}\n\nWarm regards,\nMacro Vision Academy, Burhanpur (https://www.mvaburhanpur.com/)`;
    } else if (style === 'kids') {
      reply = `${pick({ en: 'Here is a simple & friendly answer:', hi: 'आसान भाषा में आपका उत्तर:', hinglish: 'Bilkul easy words me jawab:' })}\n\n${reply}`;
    } else if (style === 'poem') {
      const lines = reply.split(/[.:\n]/).map((s) => s.trim()).filter((s) => s.length > 14).slice(0, 4);
      reply = `Macro Vision Academy Verse:\n\n${lines.map((l, idx) => `${idx + 1}. ${l},`).join('\n')}\nLearn, Lead, and Succeed at MVA Burhanpur!`;
    } else if (style === 'table') {
      reply = `Topic | Details\n--- | ---\n${parts
        .map((p) => {
          const [h, ...rest] = p.split('\n');
          return `${h.replace(/:$/, '')} | ${rest.join(' ; ').replace(/^-\s*/gm, '').slice(0, 220)}`;
        })
        .join('\n')}`;
    }

    return jsonResponse({
      reply,
      answer: reply,
      detectedLanguage: lang,
      websiteSources,
      suggestedTab: explicitNav ? actionTab : null,
      actionTab,
      actionTabLabel,
      navigateTab: explicitNav ? actionTab : undefined,
    });
  }

  if (!currentUser) {
    return jsonResponse({ error: 'Authentication required' }, 401);
  }

  if (method === 'GET' && pathname === '/api/auth/me') {
    return jsonResponse({ user: toAuthUser(state, currentUser) });
  }

  if (method === 'POST' && pathname === '/api/auth/change-password') {
    const cur = String(body.currentPassword || '');
    const nxt = String(body.newPassword || '').trim();
    if (nxt.length < 6) {
      return jsonResponse({ error: 'New password must be at least 6 characters long.' }, 400);
    }
    const valid = await verifyPasswordClient(cur, currentUser.passwordDigest);
    if (!valid) return jsonResponse({ error: 'Current password is incorrect.' }, 400);
    const nextDigest = await hashPasswordClient(nxt);
    if (currentUser.role === 'STUDENT' && currentUser.id >= 1000000) {
      state.studentPasswordOverrides[currentUser.username.toUpperCase()] = {
        digest: nextDigest,
        status: currentUser.status,
        mustChange: false,
      };
    } else {
      currentUser.passwordDigest = nextDigest;
      currentUser.mustChangePassword = false;
      currentUser.hasPassword = true;
    }
    saveState(state);
    return jsonResponse({ ok: true, user: toAuthUser(state, currentUser) });
  }

  // ---- Admin Overview & Settings ----
  if (method === 'GET' && pathname === '/api/admin/overview') {
    const allStudents = getAllStudents(state);
    const stuByClass = new Map<number, StudentRecord[]>();
    for (const s of allStudents) {
      const arr = stuByClass.get(s.classId) || [];
      arr.push(s);
      stuByClass.set(s.classId, arr);
    }
    const classesWithStats = state.classes.map((c) => {
      const clsStudents = stuByClass.get(c.id) || [];
      const t = state.users.find((u) => u.id === c.classTeacherId);
      const avgAtt = clsStudents.length
        ? Number((clsStudents.reduce((a, b) => a + b.attendanceRate, 0) / clsStudents.length).toFixed(1))
        : 0;
      const avgSc = clsStudents.length
        ? Number((clsStudents.reduce((a, b) => a + b.avgScore, 0) / clsStudents.length).toFixed(1))
        : 0;
      return {
        ...c,
        wingName: state.wings.find((w) => w.id === c.wingId)?.name || c.wingName || null,
        classTeacherName: t?.fullName || c.classTeacherName || null,
        classTeacherSchoolId: t?.username || c.classTeacherSchoolId || null,
        studentCount: clsStudents.length,
        avgAttendance: avgAtt,
        avgScore: avgSc,
      };
    });
    const allFees = getAllFees(state);
    let collectedFees = 0;
    let pendingFees = 0;
    let pendingVerifications = 0;
    for (const f of allFees) {
      if (f.status === 'Paid') collectedFees += f.amount;
      else {
        pendingFees += f.amount;
        if (f.status === 'Pending Verification') pendingVerifications += 1;
      }
    }
    return jsonResponse({
      totalStudents: allStudents.length,
      totalTeachers: state.users.filter((u) => u.role === 'TEACHER').length,
      totalEnrollmentStaff: state.users.filter((u) => u.role === 'ENROLLMENT_STAFF').length,
      totalFeeStaff: state.users.filter((u) => u.role === 'FEE_STAFF').length,
      totalWingHeads: state.users.filter((u) => u.role === 'WING_HEAD').length,
      totalWings: state.wings.length,
      totalClasses: state.classes.length,
      collectedFees,
      pendingFees,
      pendingVerifications,
      absentToday: getBaseAbsentTodayCount(state),
      lowAttendanceCount: allStudents.filter((s) => s.attendanceRate < 75).length,
      unassignedLogins: state.users.filter((u) => !u.hasPassword).length,
      classes: classesWithStats,
      recentLogs: state.auditLogs.slice(0, 12),
    });
  }

  if (method === 'PUT' && pathname === '/api/admin/settings') {
    state.settings = { ...state.settings, ...body };
    saveState(state);
    return jsonResponse(state.settings);
  }

  if (method === 'GET' && pathname === '/api/admin/backup') {
    return jsonResponse({
      exportedAt: new Date().toISOString(),
      settings: state.settings,
      classes: state.classes,
      wings: state.wings,
      subjects: state.subjects,
      fees: getAllFees(state).slice(0, 500),
      notices: state.notices,
      events: state.events,
    });
  }

  // ---- Classes, Subjects, Allocations, Wings ----
  if (method === 'GET' && pathname === '/api/admin/classes') {
    const allStudents = getAllStudents(state);
    const stuCountMap = new Map<number, number>();
    allStudents.forEach((s) => stuCountMap.set(s.classId, (stuCountMap.get(s.classId) || 0) + 1));
    return jsonResponse(
      state.classes.map((c) => {
        const t = state.users.find((u) => u.id === c.classTeacherId);
        return {
          ...c,
          wingName: state.wings.find((w) => w.id === c.wingId)?.name || c.wingName || null,
          classTeacherName: t?.fullName || null,
          classTeacherSchoolId: t?.username || null,
          studentCount: stuCountMap.get(c.id) || 0,
        };
      })
    );
  }

  if (method === 'POST' && pathname === '/api/admin/classes') {
    const id = state.nextId++;
    const wingId = body.wingId ? Number(body.wingId) : resolveWingForUser(state, currentUser)?.id || 1;
    const cls: ClassItem = {
      id,
      name: String(body.name || 'Class 10'),
      section: String(body.section || 'F'),
      roomNumber: String(body.roomNumber || '101'),
      classTeacherId: body.classTeacherId ? Number(body.classTeacherId) : null,
      wingId,
    };
    state.classes.push(cls);
    saveState(state);
    return jsonResponse(cls);
  }

  if (method === 'PUT' && /^\/api\/admin\/classes\/\d+$/.test(pathname)) {
    const cid = Number(pathname.split('/').pop());
    const idx = state.classes.findIndex((c) => c.id === cid);
    if (idx < 0) return jsonResponse({ error: 'Class not found' }, 404);
    state.classes[idx] = { ...state.classes[idx], ...body };
    saveState(state);
    return jsonResponse(state.classes[idx]);
  }

  if (method === 'DELETE' && /^\/api\/admin\/classes\/\d+$/.test(pathname)) {
    const cid = Number(pathname.split('/').pop());
    state.classes = state.classes.filter((c) => c.id !== cid);
    saveState(state);
    return jsonResponse({ ok: true });
  }

  if (method === 'POST' && pathname === '/api/admin/classes/bulk-delete') {
    const ids = new Set<number>(body.ids || []);
    state.classes = state.classes.filter((c) => !ids.has(c.id));
    saveState(state);
    return jsonResponse({ deleted: ids.size, deletedCount: ids.size, ok: true });
  }

  if (method === 'GET' && pathname === '/api/admin/subjects') {
    return jsonResponse(state.subjects);
  }

  if (method === 'POST' && pathname === '/api/admin/subjects') {
    const sub: SubjectItem = { id: state.nextId++, name: body.name, code: body.code, department: body.department || 'General' };
    state.subjects.push(sub);
    saveState(state);
    return jsonResponse(sub);
  }

  if (method === 'PUT' && /^\/api\/admin\/subjects\/\d+$/.test(pathname)) {
    const sid = Number(pathname.split('/').pop());
    const idx = state.subjects.findIndex((s) => s.id === sid);
    if (idx >= 0) {
      state.subjects[idx] = { ...state.subjects[idx], ...body };
      saveState(state);
      return jsonResponse(state.subjects[idx]);
    }
    return jsonResponse({ error: 'Subject not found' }, 404);
  }

  if (method === 'DELETE' && /^\/api\/admin\/subjects\/\d+$/.test(pathname)) {
    const sid = Number(pathname.split('/').pop());
    state.subjects = state.subjects.filter((s) => s.id !== sid);
    saveState(state);
    return jsonResponse({ ok: true });
  }

  if (method === 'POST' && pathname === '/api/admin/subjects/bulk-delete') {
    const ids = new Set<number>(body.ids || []);
    state.subjects = state.subjects.filter((s) => !ids.has(s.id));
    saveState(state);
    return jsonResponse({ deleted: ids.size, deletedCount: ids.size, ok: true });
  }

  if (method === 'GET' && pathname === '/api/admin/class-subjects') {
    if (currentUser.role === 'WING_HEAD') {
      const wid = resolveWingForUser(state, currentUser)?.id;
      const wingCls = new Set(state.classes.filter((c) => c.wingId === wid).map((c) => c.id));
      return jsonResponse(state.allocations.filter((a) => wingCls.has(a.classId)));
    }
    return jsonResponse(state.allocations);
  }

  if (method === 'POST' && pathname === '/api/admin/class-subjects') {
    const cls = state.classes.find((c) => c.id === Number(body.classId));
    const sub = state.subjects.find((s) => s.id === Number(body.subjectId));
    const t = state.users.find((u) => u.id === Number(body.teacherId));
    const item: ClassSubjectAllocation = {
      id: state.nextId++,
      classId: Number(body.classId),
      className: cls ? `${cls.name} - ${cls.section}` : 'Class',
      subjectId: Number(body.subjectId),
      subjectName: sub?.name || 'Subject',
      subjectCode: sub?.code || 'SUB',
      teacherId: Number(body.teacherId),
      teacherName: t?.fullName || 'Teacher',
      teacherSchoolId: t?.username || 'TCH',
    };
    state.allocations.push(item);
    saveState(state);
    return jsonResponse(item);
  }

  if (method === 'PUT' && /^\/api\/admin\/class-subjects\/\d+$/.test(pathname)) {
    if (currentUser.role !== 'ADMIN' && currentUser.role !== 'WING_HEAD') {
      return jsonResponse({ error: 'Insufficient portal permissions' }, 403);
    }
    const aid = Number(pathname.split('/').pop());
    const idx = state.allocations.findIndex((a) => a.id === aid);
    if (idx < 0) return jsonResponse({ error: 'Subject allocation not found.' }, 404);
    const existing = state.allocations[idx];
    const nextClassId = Number(body.classId || existing.classId);
    const nextSubjectId = Number(body.subjectId || existing.subjectId);
    const nextTeacherId = Number(body.teacherId || existing.teacherId);
    const existingGuard = checkWingClassAccessStatic(state, currentUser, existing.classId);
    if (!existingGuard.ok) return jsonResponse({ error: existingGuard.error }, existingGuard.status);
    const nextGuard = checkWingClassAccessStatic(state, currentUser, nextClassId);
    if (!nextGuard.ok) return jsonResponse({ error: nextGuard.error }, nextGuard.status);
    const cls = state.classes.find((c) => c.id === nextClassId);
    const sub = state.subjects.find((s) => s.id === nextSubjectId);
    const t = state.users.find((u) => u.id === nextTeacherId && u.role === 'TEACHER');
    if (!cls || !sub || !t) return jsonResponse({ error: 'Selected class, subject, or teacher was not found.' }, 400);
    if (
      state.allocations.some(
        (a) => a.id !== aid && a.classId === nextClassId && a.subjectId === nextSubjectId && a.teacherId === nextTeacherId
      )
    ) {
      return jsonResponse({ error: 'This subject allocation already exists for the selected class.' }, 409);
    }
    state.allocations[idx] = {
      ...existing,
      classId: nextClassId,
      className: `${cls.name} - ${cls.section}`,
      subjectId: nextSubjectId,
      subjectName: sub.name,
      subjectCode: sub.code,
      teacherId: nextTeacherId,
      teacherName: t.fullName,
      teacherSchoolId: t.username,
    };
    saveState(state);
    return jsonResponse({ ...state.allocations[idx], ok: true });
  }

  if (method === 'DELETE' && /^\/api\/admin\/class-subjects\/\d+$/.test(pathname)) {
    const aid = Number(pathname.split('/').pop());
    const existing = state.allocations.find((a) => a.id === aid);
    if (existing) {
      const wingGuard = checkWingClassAccessStatic(state, currentUser, existing.classId);
      if (!wingGuard.ok) return jsonResponse({ error: wingGuard.error }, wingGuard.status);
    }
    state.allocations = state.allocations.filter((a) => a.id !== aid);
    saveState(state);
    return jsonResponse({ ok: true });
  }

  if (method === 'POST' && pathname === '/api/admin/class-subjects/bulk-delete') {
    const ids = new Set<number>(body.ids || []);
    if (currentUser.role === 'WING_HEAD') {
      for (const a of state.allocations.filter((x) => ids.has(x.id))) {
        const g = checkWingClassAccessStatic(state, currentUser, a.classId);
        if (!g.ok) return jsonResponse({ error: g.error }, g.status);
      }
    }
    state.allocations = state.allocations.filter((a) => !ids.has(a.id));
    saveState(state);
    return jsonResponse({ deleted: ids.size, deletedCount: ids.size, ok: true });
  }

  if (method === 'GET' && pathname === '/api/admin/wings') {
    const allStudents = getAllStudents(state);
    const wingObj = currentUser.role === 'WING_HEAD' ? resolveWingForUser(state, currentUser) : null;
    const filteredWings = wingObj ? state.wings.filter((w) => w.id === wingObj.id) : state.wings;
    return jsonResponse(
      filteredWings.map((w) => {
        const wClasses = state.classes.filter((c) => c.wingId === w.id);
        const clsIds = new Set(wClasses.map((c) => c.id));
        const head = state.users.find((u) => u.id === w.headUserId);
        return {
          ...w,
          headName: head?.fullName || w.headName,
          headUsername: head?.username || w.headUsername,
          headPhone: head?.phone || w.headPhone,
          hasHeadPassword: head?.hasPassword ?? false,
          headStatus: head?.status || 'NONE',
          classCount: wClasses.length,
          studentCount: allStudents.filter((s) => clsIds.has(s.classId)).length,
        };
      })
    );
  }

  if (method === 'POST' && pathname === '/api/admin/wings') {
    const wingId = state.nextId++;
    const w: WingItem = {
      id: wingId,
      name: String(body.name || 'New Wing'),
      gradeRangeLabel: String(body.gradeRangeLabel || 'Classes 1–12'),
      minGrade: Number(body.minGrade || 1),
      maxGrade: Number(body.maxGrade || 12),
      genderScope: body.genderScope || 'Both',
      headUserId: body.headUserId ? Number(body.headUserId) : null,
      headDesignation: String(body.headDesignation || 'Wing Head'),
      createdAt: new Date().toISOString(),
    };
    if (body.headUsername && body.headFullName && body.headPassword) {
      const headUid = state.nextId++;
      const digest = await hashPasswordClient(String(body.headPassword));
      state.users.push({
        id: headUid,
        username: String(body.headUsername).trim(),
        role: 'WING_HEAD',
        fullName: String(body.headFullName).trim(),
        email: '',
        phone: String(body.headPhone || ''),
        assignedClassId: null,
        wingId,
        wingName: w.name,
        wingGradeRange: w.gradeRangeLabel,
        designation: w.headDesignation,
        status: 'ACTIVE',
        hasPassword: true,
        mustChangePassword: false,
        createdAt: new Date().toISOString(),
        passwordDigest: digest,
      });
      w.headUserId = headUid;
      w.headName = String(body.headFullName).trim();
      w.headUsername = String(body.headUsername).trim();
      w.hasHeadPassword = true;
      w.headStatus = 'ACTIVE';
    }
    state.wings.push(w);
    saveState(state);
    return jsonResponse({ id: w.id, headUserId: w.headUserId, ok: true, wing: w });
  }

  if (method === 'PUT' && /^\/api\/admin\/wings\/\d+$/.test(pathname)) {
    const wid = Number(pathname.split('/').pop());
    const idx = state.wings.findIndex((w) => w.id === wid);
    if (idx >= 0) {
      state.wings[idx] = { ...state.wings[idx], ...body };
      saveState(state);
      return jsonResponse(state.wings[idx]);
    }
    return jsonResponse({ error: 'Wing not found' }, 404);
  }

  if (method === 'DELETE' && /^\/api\/admin\/wings\/\d+$/.test(pathname)) {
    const wid = Number(pathname.split('/').pop());
    state.wings = state.wings.filter((w) => w.id !== wid);
    saveState(state);
    return jsonResponse({ ok: true });
  }

  // ---- Users & Next IDs (Fixed shape: { staffId } & { users, total, page, totalPages }) ----
  if (method === 'GET' && pathname === '/api/admin/wing-heads/next-id') {
    let num = 1;
    let candidate = `WH-${String(num).padStart(2, '0')}`;
    while (state.users.some((u) => u.username.toUpperCase() === candidate)) {
      num += 1;
      candidate = `WH-${String(num).padStart(2, '0')}`;
    }
    return jsonResponse({ staffId: candidate });
  }
  if (method === 'GET' && pathname === '/api/admin/enrollment-staff/next-id') {
    let num = 1;
    let candidate = `ENR-${String(num).padStart(2, '0')}`;
    while (state.users.some((u) => u.username.toUpperCase() === candidate)) {
      num += 1;
      candidate = `ENR-${String(num).padStart(2, '0')}`;
    }
    return jsonResponse({ staffId: candidate });
  }
  if (method === 'GET' && pathname === '/api/admin/fee-staff/next-id') {
    let num = 1;
    let candidate = `FEE-${String(num).padStart(2, '0')}`;
    while (state.users.some((u) => u.username.toUpperCase() === candidate)) {
      num += 1;
      candidate = `FEE-${String(num).padStart(2, '0')}`;
    }
    return jsonResponse({ staffId: candidate });
  }
  if (method === 'GET' && pathname === '/api/wing-head/teachers/next-id') {
    let num = 1;
    let candidate = `TCH-${String(num).padStart(2, '0')}`;
    while (state.users.some((u) => u.username.toUpperCase() === candidate)) {
      num += 1;
      candidate = `TCH-${String(num).padStart(2, '0')}`;
    }
    return jsonResponse({ teacherId: candidate });
  }

  if (method === 'GET' && pathname === '/api/admin/users') {
    const roleFilter = (parsedUrl.searchParams.get('role') || '').trim();
    const search = (parsedUrl.searchParams.get('search') || '').trim().toLowerCase();
    const page = Math.max(1, Number(parsedUrl.searchParams.get('page') || 1));
    const limit = Math.max(1, Math.min(100, Number(parsedUrl.searchParams.get('limit') || 25)));
    let list = state.users.slice();
    if (roleFilter && roleFilter !== 'ALL') list = list.filter((u) => u.role === roleFilter);
    if (search) {
      list = list.filter(
        (u) =>
          u.username.toLowerCase().includes(search) ||
          u.fullName.toLowerCase().includes(search) ||
          u.phone.toLowerCase().includes(search)
      );
    }
    const total = list.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const paged = list.slice((page - 1) * limit, page * limit).map(({ passwordDigest: _d, ...rest }) => rest);
    return jsonResponse({ users: paged, total, page, totalPages });
  }

  if (
    method === 'POST' &&
    (pathname === '/api/admin/users' ||
      pathname === '/api/admin/wing-heads' ||
      pathname === '/api/wing-head/teachers')
  ) {
    const uname = String(body.username || '').trim();
    if (!uname) return jsonResponse({ error: 'Username is required.' }, 400);
    if (!/^[A-Za-z0-9_-]{3,40}$/.test(uname)) {
      return jsonResponse({ error: 'Account ID must be 3–40 characters (letters, numbers, hyphens, or underscores).' }, 400);
    }
    if (state.users.some((u) => u.username.toUpperCase() === uname.toUpperCase())) {
      return jsonResponse({ error: `Account ID "${uname}" already exists.` }, 409);
    }
    const role: UserRole =
      pathname === '/api/admin/wing-heads'
        ? 'WING_HEAD'
        : pathname === '/api/wing-head/teachers'
        ? 'TEACHER'
        : (body.role as UserRole) || 'TEACHER';
    if ((role as string) === 'PARENT') {
      return jsonResponse({ error: 'Separate Parent logins have been removed. Families access records using the Student School ID.' }, 400);
    }
    const rawPass = String(body.password || body.newPassword || '').trim();
    if (rawPass.length > 0 && rawPass.length < 4) {
      return jsonResponse({ error: 'Password must be at least 4 characters long.' }, 400);
    }
    const digest = rawPass.length >= 4 ? await hashPasswordClient(rawPass) : 'UNASSIGNED';
    const callerWing = currentUser.role === 'WING_HEAD' ? resolveWingForUser(state, currentUser) : null;
    const assignedClassIdNum = body.assignedClassId ? Number(body.assignedClassId) : null;
    const assignedCls = assignedClassIdNum ? state.classes.find((c) => c.id === assignedClassIdNum) : null;
    if (pathname === '/api/wing-head/teachers' && currentUser.role === 'WING_HEAD' && callerWing && assignedCls && assignedCls.wingId !== callerWing.id) {
      return jsonResponse({ error: 'You can only assign a homeroom teacher to classes inside your assigned Wing.' }, 403);
    }
    const wingIdNum =
      body.wingId
        ? Number(body.wingId)
        : pathname === '/api/wing-head/teachers'
        ? callerWing?.id ?? assignedCls?.wingId ?? null
        : null;
    const wingObj = wingIdNum ? state.wings.find((w) => w.id === wingIdNum) : null;
    const uid = state.nextId++;
    const newUser: InternalUser = {
      id: uid,
      username: uname,
      role,
      fullName: String(body.fullName || uname).trim(),
      email: String(body.email || `${uname.toLowerCase()}@mvaburhanpur.com`).trim(),
      phone: String(body.phone || '').trim(),
      assignedClassId: assignedClassIdNum,
      assignedClassName: assignedCls ? `${assignedCls.name} - ${assignedCls.section}` : null,
      wingId: wingIdNum,
      wingName: wingObj?.name || null,
      wingGradeRange: wingObj?.gradeRangeLabel || null,
      designation: String(body.designation || (role === 'WING_HEAD' ? 'Wing Head' : role === 'TEACHER' ? 'Faculty Teacher' : '')).trim(),
      department: String(body.department || '').trim(),
      qualification: String(body.qualification || '').trim(),
      address: String(body.address || '').trim(),
      joiningDate: String(body.joiningDate || '').trim(),
      notes: String(body.notes || '').trim(),
      status: 'ACTIVE',
      hasPassword: digest !== 'UNASSIGNED',
      mustChangePassword: Boolean(body.requirePasswordChange ?? body.mustChangePassword),
      createdAt: new Date().toISOString(),
      passwordDigest: digest,
    };
    state.users.push(newUser);
    if (role === 'WING_HEAD' && wingObj) {
      wingObj.headUserId = uid;
      wingObj.headName = newUser.fullName;
      wingObj.headUsername = newUser.username;
      wingObj.headDesignation = newUser.designation || wingObj.headDesignation;
      wingObj.hasHeadPassword = newUser.hasPassword;
      wingObj.headStatus = 'ACTIVE';
    }
    if (role === 'TEACHER' && assignedCls) {
      assignedCls.classTeacherId = uid;
      assignedCls.classTeacherName = newUser.fullName;
      assignedCls.classTeacherSchoolId = newUser.username;
    }
    saveState(state);
    const { passwordDigest: _d, ...pub } = newUser;
    return jsonResponse({ ...pub, wingId: wingIdNum, wingName: wingObj?.name || null, ok: true });
  }

  if (method === 'PUT' && /^\/api\/admin\/users\/\d+$/.test(pathname)) {
    const uid = Number(pathname.split('/').pop());
    const idx = state.users.findIndex((u) => u.id === uid);
    if (idx < 0) return jsonResponse({ error: 'Account not found.' }, 404);
    const updated = { ...state.users[idx], ...body };
    const newPw = String(body.newPassword || body.password || '').trim();
    if (newPw.length >= 4) {
      updated.passwordDigest = await hashPasswordClient(newPw);
      updated.hasPassword = true;
    }
    state.users[idx] = updated;
    saveState(state);
    const { passwordDigest: _d, ...pub } = updated;
    return jsonResponse({ ok: true, user: pub });
  }

  if (method === 'PATCH' && /^\/api\/admin\/users\/\d+\/status$/.test(pathname)) {
    const uid = Number(pathname.split('/')[4]);
    const u = state.users.find((x) => x.id === uid);
    if (u) {
      u.status = body.status === 'DISABLED' ? 'DISABLED' : 'ACTIVE';
      saveState(state);
    }
    return jsonResponse({ ok: true });
  }

  if (method === 'POST' && /^\/api\/admin\/users\/\d+\/reset-password$/.test(pathname)) {
    const uid = Number(pathname.split('/')[4]);
    const u = state.users.find((x) => x.id === uid);
    const pw = String(body.newPassword || body.password || '').trim();
    if (!u || pw.length < 4) return jsonResponse({ error: 'Please enter a password of at least 4 characters.' }, 400);
    u.passwordDigest = await hashPasswordClient(pw);
    u.hasPassword = true;
    u.mustChangePassword = Boolean(body.requirePasswordChange ?? body.mustChangePassword);
    saveState(state);
    return jsonResponse({ ok: true });
  }

  if (method === 'DELETE' && /^\/api\/admin\/users\/\d+$/.test(pathname)) {
    const uid = Number(pathname.split('/').pop());
    state.users = state.users.filter((u) => u.id !== uid);
    saveState(state);
    return jsonResponse({ ok: true });
  }

  if (method === 'POST' && pathname === '/api/admin/users/bulk-delete') {
    const ids = new Set<number>(body.ids || []);
    const before = state.users.length;
    state.users = state.users.filter((u) => !(ids.has(u.id) && u.role !== 'ADMIN'));
    saveState(state);
    const deletedCount = before - state.users.length;
    return jsonResponse({ deleted: deletedCount, deletedCount, ok: true });
  }

  // ---- Wing Head Overview & Teacher Management ----
  if (method === 'GET' && pathname === '/api/wing-head/overview') {
    if (currentUser.role !== 'WING_HEAD' && currentUser.role !== 'ADMIN') {
      return jsonResponse({ error: 'Insufficient portal permissions' }, 403);
    }
    const reqWid = parsedUrl.searchParams.get('wingId') ? Number(parsedUrl.searchParams.get('wingId')) : null;
    const resolvedWing =
      (reqWid ? state.wings.find((w) => w.id === reqWid) : null) ||
      resolveWingForUser(state, currentUser) ||
      state.wings[0];
    const allStudents = getAllStudents(state);
    const stuByClass = new Map<number, StudentRecord[]>();
    allStudents.forEach((s) => {
      const arr = stuByClass.get(s.classId) || [];
      arr.push(s);
      stuByClass.set(s.classId, arr);
    });
    const wingClasses = state.classes
      .filter((c) => c.wingId === resolvedWing.id)
      .map((c) => {
        const clsStudents = stuByClass.get(c.id) || [];
        const t = state.users.find((u) => u.id === c.classTeacherId);
        return {
          ...c,
          wingName: resolvedWing.name,
          classTeacherName: t?.fullName || null,
          classTeacherSchoolId: t?.username || null,
          studentCount: clsStudents.length,
          avgAttendance: clsStudents.length
            ? Number((clsStudents.reduce((a, b) => a + b.attendanceRate, 0) / clsStudents.length).toFixed(1))
            : 0,
          avgScore: clsStudents.length
            ? Number((clsStudents.reduce((a, b) => a + b.avgScore, 0) / clsStudents.length).toFixed(1))
            : 0,
        };
      });
    const wingClsIds = new Set(wingClasses.map((c) => c.id));
    const wingAllocations = state.allocations.filter((a) => wingClsIds.has(a.classId));
    const allocSummaryByTeacher = new Map<number, string[]>();
    wingAllocations.forEach((a) => {
      const arr = allocSummaryByTeacher.get(a.teacherId) || [];
      const lbl = `${a.subjectName} (${a.className})`;
      if (!arr.includes(lbl)) arr.push(lbl);
      allocSummaryByTeacher.set(a.teacherId, arr);
    });
    const classMap = new Map(state.classes.map((c) => [c.id, c]));
    const allTeachers = state.users
      .filter((u) => u.role === 'TEACHER')
      .map(({ passwordDigest: _d, ...r }) => {
        const ac = r.assignedClassId ? classMap.get(r.assignedClassId) : undefined;
        return {
          ...r,
          assignedClassName: ac ? `${ac.name} - ${ac.section}` : r.assignedClassName || null,
          assignedClassWingId: ac?.wingId ?? null,
        };
      });
    const wingTeachers = allTeachers
      .filter(
        (t) =>
          Number(t.wingId) === Number(resolvedWing.id) ||
          Number(t.assignedClassWingId) === Number(resolvedWing.id) ||
          allocSummaryByTeacher.has(t.id)
      )
      .map((t) => ({
        ...t,
        wingSubjects: allocSummaryByTeacher.get(t.id) || [],
      }));

    return jsonResponse({
      wing: resolvedWing,
      classes: wingClasses,
      teachers: allTeachers,
      wingTeachers,
      subjects: state.subjects,
      allocations: wingAllocations,
      stats: {
        totalClasses: wingClasses.length,
        assignedHomerooms: wingClasses.filter((c) => Boolean(c.classTeacherId)).length,
        unassignedHomerooms: wingClasses.filter((c) => !c.classTeacherId).length,
        totalStudents: allStudents.filter((s) => wingClsIds.has(s.classId)).length,
        totalAllocations: wingAllocations.length,
        totalWingTeachers: wingTeachers.length,
      },
    });
  }

  if (method === 'PUT' && pathname === '/api/wing-head/wing') {
    if (currentUser.role !== 'WING_HEAD' && currentUser.role !== 'ADMIN') {
      return jsonResponse({ error: 'Insufficient portal permissions' }, 403);
    }
    const targetWing =
      (currentUser.role === 'ADMIN' && body.wingId ? state.wings.find((w) => w.id === Number(body.wingId)) : null) ||
      resolveWingForUser(state, currentUser);
    if (!targetWing) return jsonResponse({ error: 'Wing not found.' }, 404);
    const cleanName = String(body.name ?? targetWing.name).trim();
    const cleanRange = String(body.gradeRangeLabel ?? targetWing.gradeRangeLabel).trim();
    if (!cleanName || !cleanRange) {
      return jsonResponse({ error: 'Wing name and grade range label are required.' }, 400);
    }
    targetWing.name = cleanName;
    targetWing.gradeRangeLabel = cleanRange;
    targetWing.minGrade = Number(body.minGrade ?? targetWing.minGrade ?? 1);
    targetWing.maxGrade = Number(body.maxGrade ?? targetWing.maxGrade ?? 12);
    targetWing.genderScope = body.genderScope || targetWing.genderScope || 'Both';
    targetWing.headDesignation = String(body.headDesignation ?? targetWing.headDesignation ?? 'Wing Head').trim();
    state.classes.forEach((c) => {
      if (c.wingId === targetWing.id) c.wingName = cleanName;
    });
    saveState(state);
    return jsonResponse({ ok: true, wing: targetWing });
  }

  if (
    (method === 'PUT' && /^\/api\/wing-head\/teachers\/\d+$/.test(pathname)) ||
    (method === 'POST' && /^\/api\/wing-head\/teachers\/\d+\/credentials$/.test(pathname)) ||
    (method === 'PATCH' && /^\/api\/wing-head\/teachers\/\d+\/status$/.test(pathname))
  ) {
    if (currentUser.role !== 'WING_HEAD' && currentUser.role !== 'ADMIN') {
      return jsonResponse({ error: 'Insufficient portal permissions' }, 403);
    }
    const tid = Number(pathname.split('/')[4]);
    const idx = state.users.findIndex((u) => u.id === tid);
    if (idx < 0) return jsonResponse({ error: 'Teacher account not found.' }, 404);
    const target = state.users[idx];
    if (target.role !== 'TEACHER') {
      return jsonResponse({ error: 'Wing Heads can only manage Teacher accounts.' }, 403);
    }
    const callerWing = currentUser.role === 'WING_HEAD' ? resolveWingForUser(state, currentUser) : null;
    if (currentUser.role === 'WING_HEAD') {
      if (!callerWing) return jsonResponse({ error: 'No campus wing is linked to your Wing Head account.' }, 403);
      const wingClsIds = new Set(state.classes.filter((c) => c.wingId === callerWing.id).map((c) => c.id));
      const targetCls = target.assignedClassId ? state.classes.find((c) => c.id === target.assignedClassId) : null;
      const teachesInWing = state.allocations.some((a) => a.teacherId === tid && wingClsIds.has(a.classId));
      const belongs =
        Number(target.wingId) === Number(callerWing.id) ||
        Number(targetCls?.wingId) === Number(callerWing.id) ||
        teachesInWing;
      if (!belongs) {
        return jsonResponse({ error: 'You can only manage teachers assigned to your own Wing.' }, 403);
      }
    }

    if (method === 'PATCH' && pathname.endsWith('/status')) {
      target.status = body.status === 'DISABLED' ? 'DISABLED' : 'ACTIVE';
      saveState(state);
      return jsonResponse({ ok: true, status: target.status });
    }

    const cleanUser = String(body.username ?? target.username).trim();
    if (!cleanUser) return jsonResponse({ error: 'Teacher Login Username / School ID is required.' }, 400);
    if (!/^[A-Za-z0-9_-]{3,40}$/.test(cleanUser)) {
      return jsonResponse({ error: 'Login Username must be 3–40 characters (letters, numbers, hyphens, or underscores).' }, 400);
    }
    if (state.users.some((u) => u.id !== tid && u.username.toUpperCase() === cleanUser.toUpperCase())) {
      return jsonResponse({ error: `Login Username "${cleanUser}" is already in use.` }, 409);
    }

    if (method === 'POST' && pathname.endsWith('/credentials')) {
      const newPass = String(body.newPassword ?? body.password ?? '').trim();
      if (!target.hasPassword && newPass.length < 4) {
        return jsonResponse({ error: 'Please enter a password of at least 4 characters to activate login.' }, 400);
      }
      if (newPass.length > 0 && newPass.length < 4) {
        return jsonResponse({ error: 'Password must be at least 4 characters long.' }, 400);
      }
      target.username = cleanUser;
      target.mustChangePassword = Boolean(body.requirePasswordChange ?? body.mustChangePassword);
      if (newPass.length >= 4) {
        target.passwordDigest = await hashPasswordClient(newPass);
        target.hasPassword = true;
        target.status = 'ACTIVE';
      }
      state.classes.forEach((c) => {
        if (c.classTeacherId === tid) c.classTeacherSchoolId = cleanUser;
      });
      state.allocations.forEach((a) => {
        if (a.teacherId === tid) a.teacherSchoolId = cleanUser;
      });
      saveState(state);
      return jsonResponse({ ok: true, id: tid, username: cleanUser, hasPassword: target.hasPassword });
    }

    // PUT /api/wing-head/teachers/:id
    const cleanFullName = String(body.fullName ?? target.fullName).trim();
    if (!cleanFullName) return jsonResponse({ error: 'Teacher Full Name is required.' }, 400);
    const newPass = body.newPassword !== undefined || body.password !== undefined ? String(body.newPassword ?? body.password ?? '').trim() : '';
    if (newPass.length > 0 && newPass.length < 4) {
      return jsonResponse({ error: 'New password must be at least 4 characters long (or leave blank to keep current).' }, 400);
    }
    const nextClassId =
      body.assignedClassId !== undefined ? (body.assignedClassId ? Number(body.assignedClassId) : null) : target.assignedClassId;
    const nextCls = nextClassId ? state.classes.find((c) => c.id === nextClassId) : null;
    if (nextClassId && !nextCls) {
      return jsonResponse({ error: 'Selected homeroom class does not exist.' }, 404);
    }
    if (currentUser.role === 'WING_HEAD' && nextCls && callerWing && nextCls.wingId !== callerWing.id) {
      return jsonResponse({ error: 'You can only assign a homeroom class belonging to your own Wing.' }, 403);
    }

    const updated: InternalUser = {
      ...target,
      username: cleanUser,
      fullName: cleanFullName,
      email: String(body.email ?? target.email ?? '').trim(),
      phone: String(body.phone ?? target.phone ?? '').trim(),
      designation: String(body.designation ?? target.designation ?? '').trim(),
      department: String(body.department ?? target.department ?? '').trim(),
      qualification: String(body.qualification ?? target.qualification ?? '').trim(),
      address: String(body.address ?? target.address ?? '').trim(),
      joiningDate: String(body.joiningDate ?? target.joiningDate ?? '').trim(),
      notes: String(body.notes ?? target.notes ?? '').trim(),
      status: body.status === 'DISABLED' ? 'DISABLED' : body.status === 'ACTIVE' ? 'ACTIVE' : target.status,
      assignedClassId: nextClassId,
      assignedClassName: nextCls ? `${nextCls.name} - ${nextCls.section}` : null,
      wingId: nextCls?.wingId ?? target.wingId ?? callerWing?.id ?? null,
      mustChangePassword:
        body.mustChangePassword !== undefined || body.requirePasswordChange !== undefined
          ? Boolean(body.mustChangePassword || body.requirePasswordChange)
          : target.mustChangePassword,
    };
    if (newPass.length >= 4) {
      updated.passwordDigest = await hashPasswordClient(newPass);
      updated.hasPassword = true;
    }
    state.users[idx] = updated;
    state.classes.forEach((c) => {
      if (c.classTeacherId === tid && c.id !== nextClassId) {
        c.classTeacherId = null;
        c.classTeacherName = null;
        c.classTeacherSchoolId = null;
      }
      if (nextClassId && c.id === nextClassId) {
        c.classTeacherId = tid;
        c.classTeacherName = cleanFullName;
        c.classTeacherSchoolId = cleanUser;
      }
    });
    state.allocations.forEach((a) => {
      if (a.teacherId === tid) {
        a.teacherName = cleanFullName;
        a.teacherSchoolId = cleanUser;
      }
    });
    saveState(state);
    return jsonResponse({ ok: true, id: tid, username: cleanUser });
  }

  if (method === 'DELETE' && /^\/api\/wing-head\/teachers\/\d+$/.test(pathname)) {
    if (currentUser.role !== 'WING_HEAD' && currentUser.role !== 'ADMIN') {
      return jsonResponse({ error: 'Insufficient portal permissions' }, 403);
    }
    const tid = Number(pathname.split('/').pop());
    const target = state.users.find((u) => u.id === tid);
    if (!target) return jsonResponse({ error: 'Teacher account not found.' }, 404);
    if (target.role !== 'TEACHER') return jsonResponse({ error: 'Only teacher accounts can be removed here.' }, 403);
    const callerWing = currentUser.role === 'WING_HEAD' ? resolveWingForUser(state, currentUser) : null;
    if (currentUser.role === 'WING_HEAD') {
      if (!callerWing) return jsonResponse({ error: 'No campus wing is linked to your Wing Head account.' }, 403);
      const wingClsIds = new Set(state.classes.filter((c) => c.wingId === callerWing.id).map((c) => c.id));
      const targetCls = target.assignedClassId ? state.classes.find((c) => c.id === target.assignedClassId) : null;
      const teachesInWing = state.allocations.some((a) => a.teacherId === tid && wingClsIds.has(a.classId));
      const belongs =
        Number(target.wingId) === Number(callerWing.id) ||
        Number(targetCls?.wingId) === Number(callerWing.id) ||
        teachesInWing;
      if (!belongs) {
        return jsonResponse({ error: 'You can only remove teachers assigned to your own Wing.' }, 403);
      }
    }
    state.classes.forEach((c) => {
      if (c.classTeacherId === tid) {
        c.classTeacherId = null;
        c.classTeacherName = null;
        c.classTeacherSchoolId = null;
      }
    });
    state.allocations = state.allocations.filter((a) => a.teacherId !== tid);
    state.users = state.users.filter((u) => u.id !== tid);
    saveState(state);
    return jsonResponse({ ok: true });
  }

  // ---- Students Directory, Create, Edit, Shift, Passwords, Export ----
  if (method === 'GET' && pathname === '/api/admin/students/next-id') {
    const classIdNum = Number(parsedUrl.searchParams.get('classId') || 1);
    const cls = state.classes.find((c) => c.id === classIdNum) || state.classes[0];
    const all = getAllStudents(state);
    const gradeNum = parseInt(cls.name.replace(/\D+/g, ''), 10) || cls.id;
    const gradePad = String(gradeNum).padStart(2, '0');
    const maxRoll = all.filter((s) => s.classId === cls.id).reduce((mx, s) => Math.max(mx, s.rollNumber), 0);
    const nextRoll = maxRoll + 1;
    const candidateId = `STU-${gradePad}${cls.section}-${String(nextRoll).padStart(3, '0')}`;
    const admissionNumber = `MVA-ADM-${new Date().getFullYear()}-${String(all.length + 1).padStart(5, '0')}`;
    return jsonResponse({ schoolId: candidateId, rollNumber: nextRoll, admissionNumber });
  }

  if (method === 'GET' && pathname === '/api/admin/students') {
    let list = getAllStudents(state);
    const search = (parsedUrl.searchParams.get('search') || '').trim().toLowerCase();
    const classIdParam = parsedUrl.searchParams.get('classId');
    const studentMode = (parsedUrl.searchParams.get('studentMode') || '').trim();
    const tcStatus = (parsedUrl.searchParams.get('tcStatus') || '').trim();
    const gender = (parsedUrl.searchParams.get('gender') || '').trim();
    const loginFilter = (parsedUrl.searchParams.get('loginStatus') || '').trim().toLowerCase();
    const sort = (parsedUrl.searchParams.get('sort') || '').trim();
    const page = Math.max(1, Number(parsedUrl.searchParams.get('page') || 1));
    const limit = Math.max(1, Math.min(200, Number(parsedUrl.searchParams.get('limit') || 25)));
    let viewerClassId: number | null = classIdParam ? Number(classIdParam) : null;

    if (currentUser.role === 'WING_HEAD') {
      const wingObj = resolveWingForUser(state, currentUser);
      if (wingObj) {
        const wingCls = new Set(state.classes.filter((c) => c.wingId === wingObj.id).map((c) => c.id));
        list = list.filter((s) => wingCls.has(s.classId));
      }
    } else if (currentUser.role === 'TEACHER' && currentUser.assignedClassId) {
      viewerClassId = Number(currentUser.assignedClassId);
      list = list.filter(
        (s) =>
          Number(s.classId) === Number(currentUser.assignedClassId) ||
          isStudentLinkedToClassByShiftStatic(state, s.id, Number(currentUser.assignedClassId))
      );
    }

    if (classIdParam) {
      const cid = Number(classIdParam);
      list = list.filter((s) => Number(s.classId) === cid || isStudentLinkedToClassByShiftStatic(state, s.id, cid));
    }
    if (studentMode) list = list.filter((s) => s.studentMode === studentMode);
    if (tcStatus) list = list.filter((s) => s.tcStatus === tcStatus);
    if (gender) list = list.filter((s) => s.gender === gender);
    if (search) {
      list = list.filter(
        (s) =>
          s.fullName.toLowerCase().includes(search) ||
          s.schoolId.toLowerCase().includes(search) ||
          s.admissionNumber.toLowerCase().includes(search) ||
          s.className.toLowerCase().includes(search) ||
          s.fatherName.toLowerCase().includes(search) ||
          s.guardianPhone.toLowerCase().includes(search) ||
          s.city.toLowerCase().includes(search)
      );
    }
    if (loginFilter === 'assigned' || loginFilter === 'active') {
      list = list.filter((s) => s.hasPortalPassword && s.portalAccountStatus === 'ACTIVE');
    } else if (loginFilter === 'disabled') {
      list = list.filter((s) => s.portalAccountStatus === 'DISABLED');
    } else if (loginFilter === 'unassigned' || loginFilter === 'pending') {
      list = list.filter((s) => !s.hasPortalPassword);
    }
    if (sort === 'newest') {
      list = list.slice().sort((a, b) => b.id - a.id);
    }

    const total = list.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const slice = annotateStudentsWithShiftStatic(state, list.slice((page - 1) * limit, page * limit), viewerClassId);
    return jsonResponse({
      students: slice,
      total,
      page,
      limit,
      totalPages,
      loginStats: {
        totalStudents: list.length,
        activeLogins: list.filter((s) => s.hasPortalPassword && s.portalAccountStatus === 'ACTIVE').length,
        pendingPasswords: list.filter((s) => !s.hasPortalPassword).length,
        disabledLogins: list.filter((s) => s.portalAccountStatus === 'DISABLED').length,
      },
    });
  }

  if (method === 'GET' && pathname === '/api/admin/students/export') {
    let all = getAllStudents(state);
    if (currentUser.role === 'WING_HEAD') {
      const wingObj = resolveWingForUser(state, currentUser);
      if (wingObj) {
        const wingCls = new Set(state.classes.filter((c) => c.wingId === wingObj.id).map((c) => c.id));
        all = all.filter((s) => wingCls.has(s.classId));
      }
    } else if (currentUser.role === 'TEACHER' && currentUser.assignedClassId) {
      all = all.filter(
        (s) =>
          Number(s.classId) === Number(currentUser.assignedClassId) ||
          isStudentLinkedToClassByShiftStatic(state, s.id, Number(currentUser.assignedClassId))
      );
    }
    const rows = ['School ID,Full Name,Class,Roll,Father Name,Phone,City'].concat(
      all.slice(0, 500).map((s) => `"${s.schoolId}","${s.fullName}","${s.className}",${s.rollNumber},"${s.fatherName}","${s.guardianPhone}","${s.city}"`)
    );
    return new Response(rows.join('\r\n'), {
      status: 200,
      headers: { 'Content-Type': 'text/csv;charset=utf-8' },
    });
  }

  if (method === 'POST' && pathname === '/api/admin/students') {
    const cls = state.classes.find((c) => c.id === Number(body.classId)) || state.classes[0];
    const wingGuard = checkWingClassAccessStatic(state, currentUser, cls?.id || null);
    if (!wingGuard.ok) return jsonResponse({ error: wingGuard.error }, wingGuard.status);
    const id = state.nextId++;
    const rawPass = String(body.portalPassword || body.password || '').trim();
    const st: StudentRecord = {
      ...(getBaseStudents(state)[0] || {}),
      ...body,
      id,
      classId: cls.id,
      className: `${cls.name} - ${cls.section}`,
      schoolId: body.schoolId || `STU-NEW-${id}`,
      portalEnabled: true,
      hasPortalPassword: rawPass.length >= 4,
      portalAccountStatus: body.portalAccountStatus || 'ACTIVE',
      status: 'ACTIVE',
    };
    if (rawPass.length >= 4) {
      state.studentPasswordOverrides[st.schoolId.toUpperCase()] = {
        digest: await hashPasswordClient(rawPass),
        status: st.portalAccountStatus === 'DISABLED' ? 'DISABLED' : 'ACTIVE',
        mustChange: Boolean(body.requirePasswordChange ?? body.mustChangePassword),
      };
    }
    state.addedStudents.unshift(st);
    saveState(state);
    return jsonResponse({ id: st.id, schoolId: st.schoolId, hasPortalPassword: st.hasPortalPassword, student: st, ok: true });
  }

  if (method === 'POST' && pathname === '/api/admin/students/bulk-csv') {
    const csvText = String(body.csvText || '').trim();
    const defaultClassId = Number(body.defaultClassId || state.classes[0]?.id || 1);
    const defaultGuard = checkWingClassAccessStatic(state, currentUser, defaultClassId);
    if (!defaultGuard.ok) return jsonResponse({ error: defaultGuard.error }, defaultGuard.status);
    const lines = csvText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (lines.length === 0) return jsonResponse({ error: 'Empty CSV input.' }, 400);
    const headerLower = lines[0].toLowerCase();
    const hasHeader = headerLower.includes('fullname') || headerLower.includes('name');
    const dataLines = hasHeader ? lines.slice(1) : lines;
    let imported = 0;
    let skipped = 0;
    const errors: string[] = [];
    const baseTemplate = getBaseStudents(state)[0];

    dataLines.forEach((line, idx) => {
      const cols = line.split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
      const fullName = cols[0];
      if (!fullName) {
        skipped++;
        errors.push(`Row ${idx + 1}: Missing student name`);
        return;
      }
      const cls =
        state.classes.find((c) => `${c.name}-${c.section}`.toLowerCase() === (cols[1] || '').toLowerCase() || `${c.name} - ${c.section}`.toLowerCase() === (cols[1] || '').toLowerCase()) ||
        state.classes.find((c) => c.id === defaultClassId) ||
        state.classes[0];
      if (currentUser.role === 'WING_HEAD') {
        const g = checkWingClassAccessStatic(state, currentUser, cls.id);
        if (!g.ok) {
          skipped++;
          errors.push(`Row ${idx + 1}: Class "${cls.name} - ${cls.section}" is outside your Wing`);
          return;
        }
      }
      const id = state.nextId++;
      const roll = Number(cols[2]) || 61 + imported;
      const st: StudentRecord = {
        ...baseTemplate,
        id,
        schoolId: cols[3] || `STU-CSV-${String(id).padStart(4, '0')}`,
        fullName,
        classId: cls.id,
        className: `${cls.name} - ${cls.section}`,
        rollNumber: roll,
        gender: cols[4] === 'Female' ? 'Female' : 'Male',
        fatherName: cols[5] || `Mr. ${fullName.split(' ').pop() || 'Guardian'}`,
        motherName: cols[6] || `Mrs. ${fullName.split(' ').pop() || 'Guardian'}`,
        guardianPhone: cols[7] || '+91 98260 11111',
        city: cols[8] || 'Burhanpur',
        state: 'Madhya Pradesh',
        portalEnabled: true,
        hasPortalPassword: false,
        portalAccountStatus: 'ACTIVE',
        status: 'ACTIVE',
      };
      state.addedStudents.unshift(st);
      imported++;
    });
    saveState(state);
    return jsonResponse({ imported, skipped, errors, ok: true });
  }

  if (method === 'PUT' && /^\/api\/admin\/students\/\d+$/.test(pathname)) {
    const sid = Number(pathname.split('/').pop());
    const current = getAllStudents(state).find((s) => s.id === sid);
    if (!current) return jsonResponse({ error: 'Student not found' }, 404);
    if (!canAccessStudentStatic(state, currentUser, sid)) {
      return jsonResponse({ error: 'You are not authorized to edit this student record.' }, 403);
    }
    const requestedClassId = body.classId ? Number(body.classId) : current.classId;
    const nextClassId = currentUser.role === 'TEACHER' ? current.classId : requestedClassId;
    if (currentUser.role === 'WING_HEAD') {
      const wingGuard = checkWingClassAccessStatic(state, currentUser, nextClassId);
      if (!wingGuard.ok) return jsonResponse({ error: wingGuard.error }, wingGuard.status);
    }
    const classChanged = nextClassId !== current.classId;
    if (classChanged) {
      const toCls = state.classes.find((c) => c.id === nextClassId);
      state.classHistory.unshift({
        id: state.nextId++,
        studentId: sid,
        fromClassId: current.classId,
        fromClassName: current.className,
        fromRollNumber: current.rollNumber,
        toClassId: nextClassId,
        toClassName: toCls ? `${toCls.name} - ${toCls.section}` : current.className,
        toRollNumber: Number(body.rollNumber || current.rollNumber),
        reason: body.shiftReason || 'Class Transfer / Section Update',
        notes: body.shiftNotes || '',
        academicSession: current.academicSession,
        prevAttendanceRate: current.attendanceRate,
        prevAvgScore: current.avgScore,
        shiftedByUsername: currentUser.username,
        shiftedByRole: currentUser.role,
        shiftedAt: new Date().toISOString(),
      });
    }
    state.editedStudents[sid] = { ...(state.editedStudents[sid] || {}), ...body, classId: nextClassId };
    saveState(state);
    const updated = getAllStudents(state).find((s) => s.id === sid);
    return jsonResponse({ student: updated, classChanged, shifted: classChanged, ok: true });
  }

  if (method === 'GET' && /^\/api\/admin\/students\/\d+\/class-history$/.test(pathname)) {
    const sid = Number(pathname.split('/')[4]);
    if (!canAccessStudentStatic(state, currentUser, sid)) {
      return jsonResponse({ error: 'You are not authorized to view this student transfer history.' }, 403);
    }
    const st = getAllStudents(state).find((s) => s.id === sid);
    return jsonResponse({ history: st ? getClassHistoryForStudent(state, st) : [] });
  }

  if (method === 'POST' && /^\/api\/admin\/students\/\d+\/shift-class$/.test(pathname)) {
    const sid = Number(pathname.split('/')[4]);
    const st = getAllStudents(state).find((s) => s.id === sid);
    if (!st) return jsonResponse({ error: 'Student not found' }, 404);
    const targetClassId = Number(body.targetClassId || body.toClassId);
    const toCls = state.classes.find((c) => c.id === targetClassId);
    if (!toCls) return jsonResponse({ error: 'Selected target class not found' }, 400);
    if (currentUser.role === 'WING_HEAD') {
      const fromGuard = checkWingClassAccessStatic(state, currentUser, st.classId);
      if (!fromGuard.ok) return jsonResponse({ error: fromGuard.error }, fromGuard.status);
      const toGuard = checkWingClassAccessStatic(state, currentUser, targetClassId);
      if (!toGuard.ok) return jsonResponse({ error: toGuard.error }, toGuard.status);
    }
    const maxRoll = getAllStudents(state)
      .filter((s) => s.classId === targetClassId && s.id !== sid)
      .reduce((mx, s) => Math.max(mx, s.rollNumber), 0);
    const toRoll =
      body.autoRoll === false && Number(body.newRollNumber || body.toRollNumber) >= 1
        ? Number(body.newRollNumber || body.toRollNumber)
        : maxRoll + 1;
    const toClassName = `${toCls.name} - ${toCls.section}`;
    state.classHistory.unshift({
      id: state.nextId++,
      studentId: sid,
      fromClassId: st.classId,
      fromClassName: st.className,
      fromRollNumber: st.rollNumber,
      toClassId: targetClassId,
      toClassName,
      toRollNumber: toRoll,
      reason: String(body.reason || 'Section Segregation'),
      notes: String(body.notes || ''),
      academicSession: st.academicSession,
      prevAttendanceRate: st.attendanceRate,
      prevAvgScore: st.avgScore,
      shiftedByUsername: currentUser.username,
      shiftedByRole: currentUser.role,
      shiftedAt: new Date().toISOString(),
    });
    state.editedStudents[sid] = { ...(state.editedStudents[sid] || {}), classId: targetClassId, rollNumber: toRoll };
    saveState(state);
    return jsonResponse({
      ok: true,
      changed: true,
      studentId: sid,
      schoolId: st.schoolId,
      fullName: st.fullName,
      fromClassName: st.className,
      toClassName,
      fromRollNumber: st.rollNumber,
      toRollNumber: toRoll,
      student: getAllStudents(state).find((s) => s.id === sid),
    });
  }

  if (method === 'POST' && pathname === '/api/admin/students/bulk-shift-class') {
    const ids: number[] = body.ids || body.studentIds || [];
    const targetClassId = Number(body.targetClassId || body.toClassId);
    const toCls = state.classes.find((c) => c.id === targetClassId);
    if (!toCls) return jsonResponse({ error: 'Target class not found' }, 400);
    if (currentUser.role === 'WING_HEAD') {
      const toGuard = checkWingClassAccessStatic(state, currentUser, targetClassId);
      if (!toGuard.ok) return jsonResponse({ error: toGuard.error }, toGuard.status);
    }
    const all = getAllStudents(state);
    let nextRoll =
      all.filter((s) => s.classId === targetClassId).reduce((mx, s) => Math.max(mx, s.rollNumber), 0) + 1;
    let shiftedCount = 0;
    let skippedCount = 0;
    const targetClassName = `${toCls.name} - ${toCls.section}`;
    for (const sid of ids) {
      const st = all.find((s) => s.id === sid);
      if (!st) continue;
      if (currentUser.role === 'WING_HEAD') {
        const g = checkWingClassAccessStatic(state, currentUser, st.classId);
        if (!g.ok) return jsonResponse({ error: g.error }, g.status);
      }
      if (st.classId === targetClassId) {
        skippedCount += 1;
        continue;
      }
      const assignedRoll = nextRoll++;
      state.classHistory.unshift({
        id: state.nextId++,
        studentId: sid,
        fromClassId: st.classId,
        fromClassName: st.className,
        fromRollNumber: st.rollNumber,
        toClassId: targetClassId,
        toClassName: targetClassName,
        toRollNumber: assignedRoll,
        reason: String(body.reason || 'Bulk Segregation'),
        notes: String(body.notes || ''),
        academicSession: st.academicSession,
        prevAttendanceRate: st.attendanceRate,
        prevAvgScore: st.avgScore,
        shiftedByUsername: currentUser.username,
        shiftedByRole: currentUser.role,
        shiftedAt: new Date().toISOString(),
      });
      state.editedStudents[sid] = { ...(state.editedStudents[sid] || {}), classId: targetClassId, rollNumber: assignedRoll };
      shiftedCount += 1;
    }
    saveState(state);
    return jsonResponse({ ok: true, shiftedCount, skippedCount, targetClassName });
  }

  if (method === 'PATCH' && /^\/api\/admin\/students\/\d+\/login-status$/.test(pathname)) {
    const sid = Number(pathname.split('/')[4]);
    if (!canAccessStudentStatic(state, currentUser, sid)) {
      return jsonResponse({ error: 'You are not authorized to update portal login status for this student.' }, 403);
    }
    const st = getAllStudents(state).find((s) => s.id === sid);
    if (st) {
      const key = st.schoolId.toUpperCase();
      const prev = state.studentPasswordOverrides[key] || { digest: DEFAULT_PASS_DIGESTS.student, status: 'ACTIVE', mustChange: false };
      state.studentPasswordOverrides[key] = { ...prev, status: body.status === 'DISABLED' ? 'DISABLED' : 'ACTIVE' };
      saveState(state);
    }
    return jsonResponse({ ok: true });
  }

  if (method === 'POST' && /^\/api\/admin\/students\/\d+\/password$/.test(pathname)) {
    const sid = Number(pathname.split('/')[4]);
    if (!canAccessStudentStatic(state, currentUser, sid)) {
      return jsonResponse({ error: 'You are not authorized to manage login credentials for this student.' }, 403);
    }
    const st = getAllStudents(state).find((s) => s.id === sid);
    if (!st) return jsonResponse({ error: 'Student not found' }, 404);
    const pw = String(body.password || '').trim();
    if (pw.length > 0 && pw.length < 4) return jsonResponse({ error: 'Password must be at least 4 characters.' }, 400);
    const nextUsername = String(body.username || st.schoolId).trim();
    if (nextUsername !== st.schoolId) {
      state.editedStudents[st.id] = { ...(state.editedStudents[st.id] || {}), schoolId: nextUsername };
    }
    const prev = state.studentPasswordOverrides[st.schoolId.toUpperCase()];
    state.studentPasswordOverrides[nextUsername.toUpperCase()] = {
      digest: pw.length >= 4 ? await hashPasswordClient(pw) : prev?.digest || DEFAULT_PASS_DIGESTS.student,
      status: 'ACTIVE',
      mustChange: Boolean(body.requirePasswordChange ?? body.mustChangePassword),
    };
    saveState(state);
    return jsonResponse({ ok: true, schoolId: nextUsername, hasPortalPassword: true });
  }

  if (method === 'DELETE' && /^\/api\/admin\/students\/\d+$/.test(pathname)) {
    const sid = Number(pathname.split('/').pop());
    if (currentUser.role === 'WING_HEAD') {
      const st = getAllStudents(state).find((s) => s.id === sid);
      if (st) {
        const g = checkWingClassAccessStatic(state, currentUser, st.classId);
        if (!g.ok) return jsonResponse({ error: g.error }, g.status);
      }
    }
    if (!state.deletedStudentIds.includes(sid)) state.deletedStudentIds.push(sid);
    saveState(state);
    return jsonResponse({ ok: true });
  }

  if (method === 'POST' && pathname === '/api/admin/students/bulk-delete') {
    const ids: number[] = body.ids || [];
    if (currentUser.role === 'WING_HEAD') {
      const all = getAllStudents(state);
      for (const sid of ids) {
        const st = all.find((s) => s.id === sid);
        if (st) {
          const g = checkWingClassAccessStatic(state, currentUser, st.classId);
          if (!g.ok) return jsonResponse({ error: g.error }, g.status);
        }
      }
    }
    ids.forEach((id) => {
      if (!state.deletedStudentIds.includes(id)) state.deletedStudentIds.push(id);
    });
    saveState(state);
    return jsonResponse({ deleted: ids.length, deletedCount: ids.length, ok: true });
  }

  if (method === 'POST' && pathname === '/api/admin/students/delete-all') {
    const all = getAllStudents(state);
    state.deletedStudentIds = all.map((s) => s.id);
    state.addedStudents = [];
    saveState(state);
    return jsonResponse({ deletedStudents: all.length, ok: true });
  }

  if (method === 'GET' && pathname === '/api/admin/audit-logs') {
    const q = (parsedUrl.searchParams.get('q') || '').trim().toLowerCase();
    const list = q
      ? state.auditLogs.filter(
          (l) =>
            l.action.toLowerCase().includes(q) ||
            l.actorUsername.toLowerCase().includes(q) ||
            l.target.toLowerCase().includes(q) ||
            l.details.toLowerCase().includes(q)
        )
      : state.auditLogs;
    return jsonResponse(list.slice(0, 100));
  }

  // ---- Teacher Endpoints ----
  if (method === 'GET' && pathname === '/api/teacher/dashboard') {
    const classId =
      currentUser.role === 'TEACHER'
        ? currentUser.assignedClassId || 1
        : Number(parsedUrl.searchParams.get('classId') || currentUser.assignedClassId || 1);
    const classInfo = state.classes.find((c) => c.id === classId) || state.classes[0];
    const matchingStudents = getAllStudents(state)
      .filter((s) => Number(s.classId) === Number(classId) || isStudentLinkedToClassByShiftStatic(state, s.id, classId))
      .sort((a, b) => (a.classId === classId ? 0 : 1) - (b.classId === classId ? 0 : 1) || a.rollNumber - b.rollNumber);
    const students = annotateStudentsWithShiftStatic(state, matchingStudents, classId);
    const marks = getMarksForClass(state, classId).slice(0, 60);
    return jsonResponse({
      classInfo,
      students,
      marks,
      homework: state.homework.filter((h) => h.classId === classId),
      notices: state.notices.slice(0, 6),
      allocations: state.allocations.filter((a) => a.teacherId === currentUser.id || a.classId === classId),
    });
  }

  if (method === 'GET' && pathname === '/api/teacher/students') {
    const cid =
      currentUser.role === 'TEACHER'
        ? currentUser.assignedClassId || 1
        : Number(parsedUrl.searchParams.get('classId') || currentUser.assignedClassId || 1);
    const matching = getAllStudents(state)
      .filter((s) => Number(s.classId) === Number(cid) || isStudentLinkedToClassByShiftStatic(state, s.id, cid))
      .sort((a, b) => (a.classId === cid ? 0 : 1) - (b.classId === cid ? 0 : 1) || a.rollNumber - b.rollNumber);
    return jsonResponse(annotateStudentsWithShiftStatic(state, matching, cid));
  }

  if (method === 'GET' && pathname === '/api/teacher/attendance') {
    const cid =
      currentUser.role === 'TEACHER'
        ? currentUser.assignedClassId || 1
        : Number(parsedUrl.searchParams.get('classId') || currentUser.assignedClassId || 1);
    const date = parsedUrl.searchParams.get('date') || getSchoolDates()[0] || new Date().toISOString().slice(0, 10);
    const dayIdx = Math.max(0, getSchoolDates().indexOf(date));
    const students = getAllStudents(state)
      .filter((s) => Number(s.classId) === Number(cid) || isStudentLinkedToClassByShiftStatic(state, s.id, cid))
      .sort((a, b) => (a.classId === cid ? 0 : 1) - (b.classId === cid ? 0 : 1) || a.rollNumber - b.rollNumber);
    const annotated = annotateStudentsWithShiftStatic(state, students, cid);
    const roster = annotated.map((s) => {
      const rec = getAttendanceStatusForStudentDate(state, s.id, s.classId, date, dayIdx);
      return {
        studentId: s.id,
        classId: s.classId,
        currentClassId: s.classId,
        className: s.className,
        studentSchoolId: s.schoolId,
        studentName: s.fullName,
        rollNumber: s.rollNumber,
        status: rec.status,
        note: rec.note,
        shiftRelation: s.shiftRelation,
        latestShift: s.latestShift,
      };
    });
    return jsonResponse({ classId: cid, date, roster });
  }

  if (method === 'POST' && pathname === '/api/teacher/attendance') {
    const cid = Number(body.classId || currentUser.assignedClassId || 1);
    const date = String(body.date || new Date().toISOString().slice(0, 10));
    const records: Array<{ studentId: number; status: InternalAttendance['status']; note?: string }> = body.records || [];
    const stuMap = new Map(getAllStudents(state).map((s) => [s.id, s]));
    for (const r of records) {
      if (currentUser.role === 'TEACHER' && !canAccessStudentStatic(state, currentUser, Number(r.studentId))) {
        return jsonResponse({ error: 'You can only mark attendance for students linked to your class.' }, 403);
      }
    }
    records.forEach((r) => {
      const stu = stuMap.get(Number(r.studentId));
      const key = `${r.studentId}:${date}`;
      state.attendanceOverrides[key] = {
        id: state.nextId++,
        studentId: r.studentId,
        classId: stu?.classId || cid,
        date,
        status: r.status,
        note: r.note || '',
      };
    });
    cachedBaseAttendanceTodayCount = null;
    saveState(state);
    return jsonResponse({ ok: true, count: records.length });
  }

  if (method === 'POST' && (pathname === '/api/teacher/attendance/import' || /^\/api\/teacher\/students\/\d+\/attendance\/import$/.test(pathname))) {
    const isSingle = pathname.includes('/students/');
    const targetSid = isSingle ? Number(pathname.split('/')[4]) : 0;
    const cid = Number(body.classId || currentUser.assignedClassId || 1);
    const rawB64 = String(body.contentBase64 || '');
    const decoded = rawB64 ? atob(rawB64) : '';
    const lines = decoded.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const allStudents = getAllStudents(state);
    let imported = 0;
    let skipped = 0;
    for (let i = 0; i < lines.length; i++) {
      const cols = lines[i].split(/[,\t;]/).map((c) => c.trim().replace(/^"|"$/g, ''));
      if (i === 0 && /date|status|student/i.test(cols.join(' '))) continue;
      let stu = isSingle ? allStudents.find((s) => s.id === targetSid) : undefined;
      let date = '';
      let statusRaw = '';
      let note = '';
      if (isSingle) {
        [date, statusRaw, note = ''] = cols;
      } else {
        const [sidKey, d, sRaw, n = ''] = cols;
        date = d || '';
        statusRaw = sRaw || '';
        note = n;
        stu = allStudents.find(
          (s) =>
            (s.classId === cid || isStudentLinkedToClassByShiftStatic(state, s.id, cid)) &&
            (s.schoolId.toUpperCase() === (sidKey || '').toUpperCase() || String(s.rollNumber) === sidKey)
        );
      }
      const normStatus = /absent|^a$/i.test(statusRaw)
        ? 'Absent'
        : /late|^l$/i.test(statusRaw)
        ? 'Late'
        : /excused|^e$/i.test(statusRaw)
        ? 'Excused'
        : /holiday|^h$/i.test(statusRaw)
        ? 'Holiday'
        : /present|^p$/i.test(statusRaw)
        ? 'Present'
        : null;
      if (!stu || !date || !normStatus) {
        skipped++;
        continue;
      }
      state.attendanceOverrides[`${stu.id}:${date}`] = {
        id: state.nextId++,
        studentId: stu.id,
        classId: stu.classId,
        date,
        status: normStatus,
        note,
      };
      imported++;
    }
    cachedBaseAttendanceTodayCount = null;
    saveState(state);
    return jsonResponse({ ok: true, imported, skipped, errors: [], format: 'CSV' });
  }

  if (method === 'GET' && pathname === '/api/teacher/marks') {
    const cid =
      currentUser.role === 'TEACHER'
        ? currentUser.assignedClassId || 1
        : Number(parsedUrl.searchParams.get('classId') || currentUser.assignedClassId || 1);
    const subId = Number(parsedUrl.searchParams.get('subjectId') || 0);
    const exId = Number(parsedUrl.searchParams.get('examId') || 0);
    const allStuMap = new Map(getAllStudents(state).map((s) => [s.id, s]));
    const rows = getMarksForClass(state, cid, subId, exId).map((m) => {
      const stu = allStuMap.get(m.studentId);
      const history = state.classHistory.filter((h) => Number(h.studentId) === Number(m.studentId));
      const latestShift = history[0] || null;
      let shiftRelation: 'CURRENT' | 'SHIFTED_IN' | 'SHIFTED_OUT' = 'CURRENT';
      if (stu && Number(stu.classId) === Number(cid)) {
        if (history.some((h) => Number(h.toClassId) === Number(cid))) shiftRelation = 'SHIFTED_IN';
      } else if (history.some((h) => Number(h.fromClassId) === Number(cid) || Number(h.toClassId) === Number(cid))) {
        shiftRelation = 'SHIFTED_OUT';
      }
      return { ...m, shiftRelation, latestShift };
    });
    return jsonResponse(rows);
  }

  if (method === 'POST' && pathname === '/api/teacher/marks') {
    const sid = Number(body.studentId);
    if (currentUser.role === 'TEACHER' && !canAccessStudentStatic(state, currentUser, sid)) {
      return jsonResponse({ error: 'You can only enter marks for students linked to your class.' }, 403);
    }
    const st = getAllStudents(state).find((s) => s.id === sid);
    const sub = state.subjects.find((s) => s.id === Number(body.subjectId));
    const ex = state.exams.find((e) => e.id === Number(body.examId));
    const marksObtained = Number(body.marksObtained || 0);
    const maxMarks = Math.max(1, Number(body.maxMarks || 100));
    const pct = Number(((marksObtained / maxMarks) * 100).toFixed(1));
    const rec: MarkRecord = {
      id: state.nextId++,
      studentId: sid,
      studentSchoolId: st?.schoolId || '',
      studentName: st?.fullName || '',
      subjectId: Number(body.subjectId),
      subjectName: sub?.name || 'Subject',
      examId: Number(body.examId),
      examTitle: ex?.title || 'Exam',
      marksObtained,
      maxMarks,
      percentage: pct,
      grade: computeGrade(pct),
      classAvg: 79.4,
      remark: String(body.remark || ''),
      createdAt: new Date().toISOString(),
    };
    state.marks.unshift(rec);
    saveState(state);
    return jsonResponse(rec);
  }

  if (method === 'DELETE' && /^\/api\/teacher\/marks\/\d+$/.test(pathname)) {
    const id = Number(pathname.split('/').pop());
    const targetMark = state.marks.find((m) => m.id === id);
    if (targetMark && currentUser.role === 'TEACHER' && !canAccessStudentStatic(state, currentUser, targetMark.studentId)) {
      return jsonResponse({ error: 'You are not authorized to delete marks for this student.' }, 403);
    }
    state.marks = state.marks.filter((m) => m.id !== id);
    if (!state.deletedMarkIds.includes(id)) state.deletedMarkIds.push(id);
    saveState(state);
    return jsonResponse({ ok: true });
  }

  if (method === 'POST' && pathname === '/api/teacher/marks/bulk-delete') {
    const ids = new Set<number>(body.ids || []);
    if (currentUser.role === 'TEACHER') {
      for (const m of state.marks.filter((x) => ids.has(x.id))) {
        if (!canAccessStudentStatic(state, currentUser, m.studentId)) {
          return jsonResponse({ error: 'Selection includes marks for unauthorized students.' }, 403);
        }
      }
    }
    state.marks = state.marks.filter((m) => !ids.has(m.id));
    ids.forEach((id) => {
      if (!state.deletedMarkIds.includes(id)) state.deletedMarkIds.push(id);
    });
    saveState(state);
    return jsonResponse({ deleted: ids.size, deletedCount: ids.size, ok: true });
  }

  if (method === 'POST' && pathname === '/api/teacher/marks/csv') {
    const rows: Array<{
      studentSchoolId?: string;
      subjectName?: string;
      examTitle?: string;
      marks?: number;
      maxMarks?: number;
      remark?: string;
    }> = Array.isArray(body.rows) ? body.rows : [];
    const all = getAllStudents(state);
    let imported = 0;
    rows.forEach((r) => {
      const st = all.find((s) => s.schoolId.toUpperCase() === String(r.studentSchoolId || '').trim().toUpperCase());
      if (!st) return;
      if (currentUser.role === 'TEACHER' && !canAccessStudentStatic(state, currentUser, st.id)) return;
      const sub =
        state.subjects.find((s) => s.name.toLowerCase() === String(r.subjectName || '').trim().toLowerCase()) ||
        state.subjects[0];
      const ex =
        state.exams.find((e) => e.title.toLowerCase() === String(r.examTitle || '').trim().toLowerCase()) ||
        state.exams[0];
      const marksObtained = Number(r.marks || 0);
      const maxMarks = Math.max(1, Number(r.maxMarks || 100));
      const pct = Number(((marksObtained / maxMarks) * 100).toFixed(1));
      state.marks.unshift({
        id: state.nextId++,
        studentId: st.id,
        studentSchoolId: st.schoolId,
        studentName: st.fullName,
        subjectId: sub.id,
        subjectName: sub.name,
        examId: ex.id,
        examTitle: ex.title,
        marksObtained,
        maxMarks,
        percentage: pct,
        grade: computeGrade(pct),
        classAvg: 79.4,
        remark: String(r.remark || ''),
        createdAt: new Date().toISOString(),
      });
      imported++;
    });
    saveState(state);
    return jsonResponse({ imported, ok: true });
  }

  if (method === 'POST' && pathname === '/api/files/upload/init') {
    const fileName = String(body.fileName || 'upload.bin').trim();
    const mimeType = String(body.mimeType || 'application/octet-stream').trim();
    const expectedSize = Number(body.sizeBytes || 0);
    if (!fileName || expectedSize <= 0 || expectedSize > STATIC_MAX_UPLOAD_BYTES) {
      return jsonResponse({ error: 'File size must be between 1 byte and 4 GB.' }, 400);
    }
    const uploadId = `static_up_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    staticChunkUploadSessions.set(uploadId, {
      uploadId,
      fileName,
      mimeType,
      expectedSize,
      receivedBytes: 0,
      chunks: [],
    });
    return jsonResponse({ ok: true, uploadId, chunkSizeBytes: STATIC_CHUNK_BYTES, maxBytes: STATIC_MAX_UPLOAD_BYTES });
  }

  if (method === 'PUT' && /^\/api\/files\/upload\/[^/]+\/chunk$/.test(pathname)) {
    const uploadId = pathname.split('/')[4];
    const sess = staticChunkUploadSessions.get(uploadId);
    if (!sess) return jsonResponse({ error: 'Upload session not found.' }, 404);
    const rawBody = init?.body;
    let byteLen = 0;
    if (rawBody instanceof Blob) {
      byteLen = rawBody.size;
      sess.chunks.push(rawBody);
    } else if (rawBody instanceof ArrayBuffer) {
      byteLen = rawBody.byteLength;
      sess.chunks.push(new Uint8Array(rawBody));
    } else if (ArrayBuffer.isView(rawBody)) {
      byteLen = rawBody.byteLength;
      sess.chunks.push(new Uint8Array(rawBody.buffer, rawBody.byteOffset, rawBody.byteLength));
    } else if (typeof rawBody === 'string') {
      const enc = new TextEncoder().encode(rawBody);
      byteLen = enc.byteLength;
      sess.chunks.push(enc);
    }
    sess.receivedBytes += byteLen;
    return jsonResponse({ ok: true, receivedBytes: sess.receivedBytes, expectedSize: sess.expectedSize });
  }

  if (method === 'POST' && /^\/api\/files\/upload\/[^/]+\/complete$/.test(pathname)) {
    const uploadId = pathname.split('/')[4];
    const sess = staticChunkUploadSessions.get(uploadId);
    if (!sess) return jsonResponse({ error: 'Upload session not found.' }, 404);
    staticChunkUploadSessions.delete(uploadId);
    const blob = new Blob(sess.chunks, { type: sess.mimeType });
    const blobUrl =
      typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
        ? URL.createObjectURL(blob)
        : `/api/files/${encodeURIComponent(sess.fileName)}`;
    const mediaType = sess.mimeType.startsWith('video/')
      ? 'video'
      : sess.mimeType.startsWith('image/')
      ? 'image'
      : 'document';
    return jsonResponse({
      ok: true,
      url: blobUrl,
      storedName: uploadId,
      fileName: sess.fileName,
      mimeType: sess.mimeType,
      sizeBytes: sess.receivedBytes || sess.expectedSize,
      mediaType,
    });
  }

  if (method === 'DELETE' && /^\/api\/files\/upload\/[^/]+$/.test(pathname)) {
    const uploadId = pathname.split('/')[4];
    staticChunkUploadSessions.delete(uploadId);
    return jsonResponse({ ok: true });
  }

  if (method === 'POST' && pathname === '/api/media/upload') {
    const base64Data = String(body.base64Data || '');
    const mimeType = String(body.mimeType || 'image/jpeg');
    const fileName = String(body.fileName || 'upload.jpg');
    return jsonResponse({
      url: base64Data || '/src/assets/images/gallery_science_fair_1796037003790.jpg',
      mediaType: mimeType.startsWith('video/') ? 'video' : 'image',
      fileName,
    });
  }

  if (method === 'POST' && pathname === '/api/teacher/remarks') {
    const sid = Number(body.studentId);
    if (currentUser.role === 'TEACHER' && !canAccessStudentStatic(state, currentUser, sid)) {
      return jsonResponse({ error: 'You are not authorized to add remarks for this student.' }, 403);
    }
    const item: RemarkItem = {
      id: state.nextId++,
      studentId: sid,
      teacherId: currentUser.id,
      teacherName: currentUser.fullName,
      category: body.category || 'Academic',
      priority: body.priority || 'Medium Priority',
      note: String(body.note || ''),
      createdAt: new Date().toISOString(),
    };
    state.remarks.unshift(item);
    saveState(state);
    return jsonResponse(item);
  }

  if (method === 'DELETE' && /^\/api\/teacher\/remarks\/\d+$/.test(pathname)) {
    const id = Number(pathname.split('/').pop());
    const existing = state.remarks.find((r) => r.id === id);
    if (existing && currentUser.role === 'TEACHER' && !canAccessStudentStatic(state, currentUser, existing.studentId)) {
      return jsonResponse({ error: 'You are not authorized to delete remarks for this student.' }, 403);
    }
    state.remarks = state.remarks.filter((r) => r.id !== id);
    if (!state.deletedRemarkIds.includes(id)) state.deletedRemarkIds.push(id);
    saveState(state);
    return jsonResponse({ ok: true });
  }

  // ---- Chronosphere Feedback (Fixed shape: { items, students }) ----
  if (method === 'GET' && pathname === '/api/teacher/chronosphere-feedback') {
    const cid =
      currentUser.role === 'TEACHER'
        ? currentUser.assignedClassId || 0
        : parsedUrl.searchParams.get('classId')
        ? Number(parsedUrl.searchParams.get('classId'))
        : currentUser.assignedClassId || 0;
    const sid = Number(parsedUrl.searchParams.get('studentId') || 0);
    const labTrack = (parsedUrl.searchParams.get('labTrack') || '').trim();
    const all = getAllStudents(state);
    const classStudents = cid
      ? all
          .filter((s) => Number(s.classId) === Number(cid) || isStudentLinkedToClassByShiftStatic(state, s.id, cid))
          .sort((a, b) => (a.classId === cid ? 0 : 1) - (b.classId === cid ? 0 : 1) || a.rollNumber - b.rollNumber)
      : all.slice(0, 250);
    let items = getAllChronosphere(state);
    if (cid) {
      const cidIds = new Set(classStudents.map((s) => s.id));
      items = items.filter((cf) => cidIds.has(cf.studentId));
    }
    if (labTrack) items = items.filter((cf) => cf.labTrack === labTrack);
    if (sid) items = items.filter((cf) => cf.studentId === sid);
    const annotatedStudents = annotateStudentsWithShiftStatic(state, classStudents, cid || null);
    return jsonResponse({
      items: items.slice(0, 250),
      students: annotatedStudents.map((s) => ({
        id: s.id,
        schoolId: s.schoolId,
        fullName: s.fullName,
        rollNumber: s.rollNumber,
        classId: s.classId,
        className: s.className,
        shiftRelation: s.shiftRelation,
        latestShift: s.latestShift,
      })),
    });
  }

  if (method === 'POST' && pathname === '/api/teacher/chronosphere-feedback') {
    const sid = Number(body.studentId);
    const st = getAllStudents(state).find((s) => s.id === sid);
    if (!st) return jsonResponse({ error: 'Student not found.' }, 404);
    if (currentUser.role === 'TEACHER' && !canAccessStudentStatic(state, currentUser, sid)) {
      return jsonResponse({ error: 'You are not authorized to publish Chronosphere feedback for this student.' }, 403);
    }
    const now = new Date().toISOString();
    const item: ChronosphereFeedbackItem = {
      id: state.nextId++,
      studentId: sid,
      studentSchoolId: st.schoolId,
      studentName: st.fullName,
      rollNumber: st.rollNumber,
      className: st.className,
      teacherId: currentUser.id,
      teacherName: currentUser.fullName,
      labTrack: String(body.labTrack || 'AI & Machine Learning'),
      termLabel: String(body.termLabel || 'Term 1 · 2026-27'),
      projectTitle: String(body.projectTitle || ''),
      technicalScore: Number(body.technicalScore || 85),
      codingRating: Number(body.codingRating || 4),
      roboticsRating: Number(body.roboticsRating || 4),
      innovationRating: Number(body.innovationRating || 4),
      proficiencyLevel: body.proficiencyLevel || 'Proficient',
      strengths: String(body.strengths || ''),
      areasToImprove: String(body.areasToImprove || ''),
      mentorComment: String(body.mentorComment || ''),
      createdAt: now,
      updatedAt: now,
    };
    state.chronosphereFeedback.unshift(item);
    saveState(state);
    return jsonResponse({ id: item.id, ok: true, feedback: item });
  }

  if (method === 'PUT' && /^\/api\/teacher\/chronosphere-feedback\/\d+$/.test(pathname)) {
    const id = Number(pathname.split('/').pop());
    const idx = state.chronosphereFeedback.findIndex((c) => c.id === id);
    const existing = idx >= 0 ? state.chronosphereFeedback[idx] : getAllChronosphere(state).find((c) => c.id === id);
    if (existing && currentUser.role === 'TEACHER' && !canAccessStudentStatic(state, currentUser, existing.studentId)) {
      return jsonResponse({ error: 'You are not authorized to edit Chronosphere feedback for this student.' }, 403);
    }
    const now = new Date().toISOString();
    if (idx >= 0) {
      state.chronosphereFeedback[idx] = { ...state.chronosphereFeedback[idx], ...body, updatedAt: now };
      saveState(state);
      return jsonResponse({ ok: true, feedback: state.chronosphereFeedback[idx] });
    }
    state.editedChronosphere[id] = { ...(state.editedChronosphere[id] || {}), ...body, updatedAt: now };
    saveState(state);
    return jsonResponse({ ok: true });
  }

  if (method === 'DELETE' && /^\/api\/teacher\/chronosphere-feedback\/\d+$/.test(pathname)) {
    const id = Number(pathname.split('/').pop());
    const existing = state.chronosphereFeedback.find((c) => c.id === id) || getAllChronosphere(state).find((c) => c.id === id);
    if (existing && currentUser.role === 'TEACHER' && !canAccessStudentStatic(state, currentUser, existing.studentId)) {
      return jsonResponse({ error: 'You are not authorized to delete Chronosphere feedback for this student.' }, 403);
    }
    state.chronosphereFeedback = state.chronosphereFeedback.filter((c) => c.id !== id);
    if (!state.deletedChronosphereIds.includes(id)) state.deletedChronosphereIds.push(id);
    saveState(state);
    return jsonResponse({ ok: true });
  }

  if (method === 'POST' && pathname === '/api/teacher/chronosphere-feedback/bulk-delete') {
    const ids = new Set<number>(body.ids || []);
    if (currentUser.role === 'TEACHER') {
      for (const c of getAllChronosphere(state).filter((x) => ids.has(x.id))) {
        if (!canAccessStudentStatic(state, currentUser, c.studentId)) {
          return jsonResponse({ error: 'Selection includes Chronosphere evaluations for unauthorized students.' }, 403);
        }
      }
    }
    state.chronosphereFeedback = state.chronosphereFeedback.filter((c) => !ids.has(c.id));
    ids.forEach((id) => {
      if (!state.deletedChronosphereIds.includes(id)) state.deletedChronosphereIds.push(id);
    });
    saveState(state);
    return jsonResponse({ deleted: ids.size, deletedCount: ids.size, ok: true });
  }

  if (method === 'POST' && /^\/api\/teacher\/students\/\d+\/activities$/.test(pathname)) {
    const sid = Number(pathname.split('/')[4]);
    if (currentUser.role === 'TEACHER' && !canAccessStudentStatic(state, currentUser, sid)) {
      return jsonResponse({ error: 'You are not authorized to add activities for this student.' }, 403);
    }
    const act: InternalActivity = {
      id: state.nextId++,
      studentId: sid,
      title: String(body.title || ''),
      date: String(body.date || new Date().toISOString().slice(0, 10)),
      description: String(body.description || ''),
      mediaUrl: String(body.mediaUrl || '/src/assets/images/gallery_science_fair_1796037003790.jpg'),
      mediaType: body.mediaType === 'video' ? 'video' : 'image',
      uploadedBy: currentUser.fullName,
    };
    state.activities.unshift(act);
    saveState(state);
    return jsonResponse(act);
  }

  if (method === 'DELETE' && /^\/api\/teacher\/activities\/\d+$/.test(pathname)) {
    const id = Number(pathname.split('/').pop());
    const existing = state.activities.find((a) => a.id === id);
    if (existing && currentUser.role === 'TEACHER' && !canAccessStudentStatic(state, currentUser, existing.studentId)) {
      return jsonResponse({ error: 'You are not authorized to delete activities for this student.' }, 403);
    }
    state.activities = state.activities.filter((a) => a.id !== id);
    if (!state.deletedActivityIds.includes(id)) state.deletedActivityIds.push(id);
    saveState(state);
    return jsonResponse({ ok: true });
  }

  if (method === 'GET' && /^\/api\/students\/\d+\/performance-videos$/.test(pathname)) {
    const sid = Number(pathname.split('/')[3]);
    if (!canAccessStudentStatic(state, currentUser, sid)) {
      return jsonResponse({ error: 'You are not authorized to view this student record.' }, 403);
    }
    return jsonResponse({
      videos: state.performanceVideos.filter((v) => v.studentId === sid),
    });
  }

  if (method === 'POST' && /^\/api\/teacher\/students\/\d+\/performance-videos$/.test(pathname)) {
    const sid = Number(pathname.split('/')[4]);
    if (currentUser.role !== 'ADMIN' && !canAccessStudentStatic(state, currentUser, sid)) {
      return jsonResponse({ error: 'You are not authorized to add performance videos for this student.' }, 403);
    }
    const st = getAllStudents(state).find((s) => s.id === sid);
    if (!st) return jsonResponse({ error: 'Student not found.' }, 404);
    const title = String(body.title || '').trim();
    if (!title) return jsonResponse({ error: 'A performance video title is required.' }, 400);
    const vid = {
      id: state.nextId++,
      studentId: sid,
      classId: st.classId,
      title,
      description: String(body.description || '').trim(),
      date: String(body.date || new Date().toISOString().slice(0, 10)).trim(),
      mediaUrl: String(body.mediaUrl || '').trim(),
      webUrl: String(body.webUrl || '').trim(),
      mediaType: 'video' as const,
      fileName: String(body.fileName || '').trim(),
      mimeType: String(body.mimeType || 'video/mp4').trim(),
      sizeBytes: Number(body.sizeBytes || 0) || 0,
      uploadedBy: currentUser.fullName,
      uploadedById: currentUser.id,
      createdAt: new Date().toISOString(),
    };
    state.performanceVideos.unshift(vid);
    saveState(state);
    return jsonResponse({ ok: true, id: vid.id });
  }

  if (method === 'PUT' && /^\/api\/teacher\/performance-videos\/\d+$/.test(pathname)) {
    const id = Number(pathname.split('/').pop());
    const idx = state.performanceVideos.findIndex((v) => v.id === id);
    if (idx < 0) return jsonResponse({ error: 'Performance video not found.' }, 404);
    state.performanceVideos[idx] = {
      ...state.performanceVideos[idx],
      title: String(body.title ?? state.performanceVideos[idx].title).trim(),
      description: String(body.description ?? state.performanceVideos[idx].description).trim(),
      date: String(body.date ?? state.performanceVideos[idx].date).trim(),
      mediaUrl: String(body.mediaUrl ?? state.performanceVideos[idx].mediaUrl).trim(),
      webUrl: String(body.webUrl ?? state.performanceVideos[idx].webUrl).trim(),
      fileName: String(body.fileName ?? state.performanceVideos[idx].fileName).trim(),
      mimeType: String(body.mimeType ?? state.performanceVideos[idx].mimeType).trim(),
      sizeBytes: Number(body.sizeBytes ?? state.performanceVideos[idx].sizeBytes) || 0,
    };
    saveState(state);
    return jsonResponse({ ok: true });
  }

  if (method === 'DELETE' && /^\/api\/teacher\/performance-videos\/\d+$/.test(pathname)) {
    const id = Number(pathname.split('/').pop());
    state.performanceVideos = state.performanceVideos.filter((v) => v.id !== id);
    saveState(state);
    return jsonResponse({ ok: true });
  }

  // ---- Student Overview & Cloud Notes ----
  if (method === 'GET' && /^\/api\/students\/\d+\/overview$/.test(pathname)) {
    const sid = Number(pathname.split('/')[3]);
    if (!canAccessStudentStatic(state, currentUser, sid)) {
      return jsonResponse({ error: 'You are not authorized to view this student record.' }, 403);
    }
    const st = getAllStudents(state).find((s) => s.id === sid);
    if (!st) return jsonResponse({ error: 'Student not found' }, 404);
    const cls = state.classes.find((c) => c.id === st.classId);
    const ct = cls?.classTeacherId ? state.users.find((u) => u.id === cls.classTeacherId) : null;
    const allFees = getAllFees(state).filter((f) => f.studentId === sid);
    const allChrono = getAllChronosphere(state).filter((cf) => cf.studentId === sid);
    const deletedTt = new Set(state.deletedTimetableIds);
    const allTt = [...state.timetableAdded, ...getBaseTimetable(state)]
      .filter((t) => !deletedTt.has(t.id) && t.classId === st.classId)
      .map((t) => ({ ...t, ...(state.editedTimetable[t.id] || {}) }));
    return jsonResponse({
      student: {
        ...st,
        classTeacherName: ct?.fullName || 'Homeroom Teacher',
        classTeacherPhone: ct?.phone || '+91 93025 11111',
      },
      marks: getMarksForStudent(state, st),
      attendance: getAttendanceForStudent(state, st),
      fees: allFees,
      homework: state.homework.filter((h) => h.classId === st.classId),
      remarks: getRemarksForStudent(state, st),
      chronosphereFeedback: allChrono,
      activities: getActivitiesForStudent(state, st),
      performanceVideos: state.performanceVideos.filter((v) => v.studentId === sid),
      cloudNotes: getCloudNotesForStudent(state, st),
      notices: state.notices.slice(0, 10),
      timetable: allTt,
      classHistory: getClassHistoryForStudent(state, st),
    });
  }

  if (method === 'POST' && /^\/api\/students\/\d+\/cloud-notes$/.test(pathname)) {
    const sid = Number(pathname.split('/')[3]);
    const note: InternalCloudNote = {
      id: state.nextId++,
      studentId: sid,
      category: String(body.category || 'Study'),
      content: String(body.content || '') || (body.attachmentName ? `Attached file: ${body.attachmentName}` : ''),
      attachmentName: String(body.attachmentName || ''),
      attachmentUrl: String(body.attachmentUrl || ''),
      attachmentSize: Number(body.attachmentSize || 0),
      attachmentMime: String(body.attachmentMime || ''),
      createdAt: new Date().toISOString(),
    };
    state.cloudNotes.unshift(note);
    saveState(state);
    return jsonResponse(note);
  }

  if (method === 'DELETE' && /^\/api\/students\/\d+\/cloud-notes\/\d+$/.test(pathname)) {
    const noteId = Number(pathname.split('/').pop());
    state.cloudNotes = state.cloudNotes.filter((n) => n.id !== noteId);
    if (!state.deletedCloudNoteIds.includes(noteId)) state.deletedCloudNoteIds.push(noteId);
    saveState(state);
    return jsonResponse({ ok: true });
  }

  if (method === 'POST' && /^\/api\/students\/\d+\/cloud-notes\/bulk-delete$/.test(pathname)) {
    const ids = new Set<number>(body.ids || []);
    state.cloudNotes = state.cloudNotes.filter((n) => !ids.has(n.id));
    ids.forEach((id) => {
      if (!state.deletedCloudNoteIds.includes(id)) state.deletedCloudNoteIds.push(id);
    });
    saveState(state);
    return jsonResponse({ deleted: ids.size, deletedCount: ids.size, ok: true });
  }

  // ---- Fees & Checkout (Fixed shape: { fees, total, page, totalPages, summary }) ----
  if (method === 'GET' && pathname === '/api/admin/fees') {
    const status = (parsedUrl.searchParams.get('status') || '').trim();
    const search = (parsedUrl.searchParams.get('search') || '').trim().toLowerCase();
    const page = Math.max(1, Number(parsedUrl.searchParams.get('page') || 1));
    const limit = Math.max(1, Math.min(100, Number(parsedUrl.searchParams.get('limit') || 25)));

    let list = getAllFees(state);
    if (status && status !== 'All Statuses') {
      list = list.filter((f) => f.status === status);
    }
    if (search) {
      list = list.filter(
        (f) =>
          (f.studentSchoolId || '').toLowerCase().includes(search) ||
          (f.studentName || '').toLowerCase().includes(search) ||
          (f.title || '').toLowerCase().includes(search) ||
          (f.utrRef || '').toLowerCase().includes(search)
      );
    }

    const orderRank = (s: string) =>
      s === 'Pending Verification' ? 1 : s === 'Overdue' ? 2 : s === 'Pending' ? 3 : 4;
    list.sort((a, b) => orderRank(a.status) - orderRank(b.status) || b.id - a.id);

    let collected = 0;
    let pending = 0;
    let pendingVerifications = 0;
    for (const f of list) {
      if (f.status === 'Paid') collected += f.amount;
      else {
        pending += f.amount;
        if (f.status === 'Pending Verification') pendingVerifications += 1;
      }
    }

    const total = list.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    return jsonResponse({
      fees: list.slice((page - 1) * limit, page * limit),
      total,
      page,
      totalPages,
      summary: { collected, pending, pendingVerifications },
    });
  }

  if (method === 'POST' && pathname === '/api/admin/fees') {
    const all = getAllStudents(state);
    const targets = body.classId
      ? all.filter((s) => s.classId === Number(body.classId))
      : body.studentId
      ? all.filter((s) => s.id === Number(body.studentId))
      : [];
    const created: FeeInvoice[] = [];
    for (const st of targets) {
      const fee: FeeInvoice = {
        id: state.nextId++,
        studentId: st.id,
        studentSchoolId: st.schoolId,
        studentName: st.fullName,
        className: st.className,
        title: String(body.title || 'Tuition Fee'),
        category: body.category || 'Tuition',
        amount: Number(body.amount || 0),
        dueDate: String(body.dueDate || '2026-12-20'),
        status: 'Pending',
        receiptNumber: null,
        utrRef: null,
        paymentMethod: null,
        payerName: null,
        payerMobile: null,
        paidAt: null,
      };
      state.fees.unshift(fee);
      created.push(fee);
    }
    saveState(state);
    return jsonResponse({ ok: true, count: created.length, fee: created[0] || null });
  }

  if (method === 'DELETE' && /^\/api\/admin\/fees\/\d+$/.test(pathname)) {
    const id = Number(pathname.split('/').pop());
    state.fees = state.fees.filter((f) => f.id !== id);
    if (!state.deletedFeeIds.includes(id)) state.deletedFeeIds.push(id);
    saveState(state);
    return jsonResponse({ ok: true });
  }

  if (method === 'POST' && pathname === '/api/admin/fees/bulk-delete') {
    const ids = new Set<number>(body.ids || []);
    state.fees = state.fees.filter((f) => !ids.has(f.id));
    ids.forEach((id) => {
      if (!state.deletedFeeIds.includes(id)) state.deletedFeeIds.push(id);
    });
    saveState(state);
    return jsonResponse({ deleted: ids.size, deletedCount: ids.size, ok: true });
  }

  if (method === 'POST' && /^\/api\/teacher\/students\/\d+\/fees$/.test(pathname)) {
    const sid = Number(pathname.split('/')[4]);
    const st = getAllStudents(state).find((s) => s.id === sid);
    if (!st) return jsonResponse({ error: 'Student not found' }, 404);
    const fee: FeeInvoice = {
      id: state.nextId++,
      studentId: st.id,
      studentSchoolId: st.schoolId,
      studentName: st.fullName,
      className: st.className,
      title: String(body.title || 'Tuition Fee'),
      category: body.category || 'Tuition',
      amount: Number(body.amount || 0),
      dueDate: String(body.dueDate || '2026-12-20'),
      status: body.status || 'Pending',
      receiptNumber: null,
      utrRef: null,
      paymentMethod: null,
      payerName: null,
      payerMobile: null,
      paidAt: null,
    };
    state.fees.unshift(fee);
    saveState(state);
    return jsonResponse({ ok: true, id: fee.id, fee });
  }

  if (method === 'PUT' && /^\/api\/teacher\/fees\/\d+$/.test(pathname)) {
    const fid = Number(pathname.split('/').pop());
    const fee = getAllFees(state).find((f) => f.id === fid);
    if (!fee) return jsonResponse({ error: 'Fee invoice not found' }, 404);
    const nextPatch: Partial<FeeInvoice> = {
      title: body.title ?? fee.title,
      category: body.category ?? fee.category,
      amount: body.amount !== undefined ? Number(body.amount) : fee.amount,
      dueDate: body.dueDate ?? fee.dueDate,
      status: body.status ?? fee.status,
    };
    const idx = state.fees.findIndex((f) => f.id === fid);
    if (idx >= 0) state.fees[idx] = { ...state.fees[idx], ...nextPatch };
    else state.editedFees[fid] = { ...(state.editedFees[fid] || {}), ...nextPatch };
    saveState(state);
    return jsonResponse({ ok: true });
  }

  if (method === 'DELETE' && /^\/api\/teacher\/fees\/\d+$/.test(pathname)) {
    const fid = Number(pathname.split('/').pop());
    state.fees = state.fees.filter((f) => f.id !== fid);
    if (!state.deletedFeeIds.includes(fid)) state.deletedFeeIds.push(fid);
    saveState(state);
    return jsonResponse({ ok: true });
  }

  if (method === 'POST' && /^\/api\/admin\/fees\/\d+\/reconcile$/.test(pathname)) {
    const fid = Number(pathname.split('/')[4]);
    const action = body.action === 'reject' ? 'reject' : 'approve';
    const fee = getAllFees(state).find((f) => f.id === fid);
    if (!fee) return jsonResponse({ error: 'Fee invoice not found' }, 404);
    const now = new Date().toISOString();
    const nextPatch: Partial<FeeInvoice> =
      action === 'approve'
        ? {
            status: 'Paid',
            paidAt: fee.paidAt || now,
            receiptNumber: fee.receiptNumber || `MVA-REC-${Date.now().toString().slice(-6)}`,
            reconciliationNote: '',
            verifiedBy: currentUser.username,
            verifiedAt: now,
          }
        : {
            status: 'Pending',
            receiptNumber: null,
            utrRef: null,
            paidAt: null,
            verifiedSignature: '',
            verifiedBy: '',
            verifiedAt: '',
            reconciliationNote:
              String(body.reason || '').trim() ||
              `UTR ${fee.utrRef || ''} could not be matched with school bank statement. Please submit again.`,
          };
    const customIdx = state.fees.findIndex((f) => f.id === fid);
    if (customIdx >= 0) state.fees[customIdx] = { ...state.fees[customIdx], ...nextPatch };
    else state.editedFees[fid] = { ...(state.editedFees[fid] || {}), ...nextPatch };
    saveState(state);
    return jsonResponse({ ok: true, status: nextPatch.status, fee: { ...fee, ...nextPatch } });
  }

  if (method === 'POST' && /^\/api\/students\/\d+\/fees\/\d+\/pay$/.test(pathname)) {
    const fid = Number(pathname.split('/')[5]);
    const fee = getAllFees(state).find((f) => f.id === fid);
    if (!fee) return jsonResponse({ error: 'Fee invoice not found' }, 404);
    const now = new Date().toISOString();
    const nextPatch: Partial<FeeInvoice> = {
      status: 'Paid',
      paidAt: now,
      paymentMethod: fee.paymentMethod || 'Office Cash / UPI',
      receiptNumber: fee.receiptNumber || `MVA-REC-${Date.now().toString().slice(-6)}`,
      verifiedBy: currentUser.username,
      verifiedAt: now,
      reconciliationNote: '',
    };
    const customIdx = state.fees.findIndex((f) => f.id === fid);
    if (customIdx >= 0) state.fees[customIdx] = { ...state.fees[customIdx], ...nextPatch };
    else state.editedFees[fid] = { ...(state.editedFees[fid] || {}), ...nextPatch };
    saveState(state);
    return jsonResponse({ ok: true, fee: { ...fee, ...nextPatch } });
  }

  if (method === 'POST' && /^\/api\/students\/\d+\/fees\/\d+\/payment-intent$/.test(pathname)) {
    const sid = Number(pathname.split('/')[3]);
    const fid = Number(pathname.split('/')[5]);
    if (!canAccessStudentStatic(state, currentUser, sid)) {
      return jsonResponse({ error: 'You are not authorized to initiate fee payment for this student.' }, 403);
    }
    const fee = getAllFees(state).find((f) => f.id === fid && f.studentId === sid);
    if (!fee) return jsonResponse({ error: 'Fee invoice not found' }, 404);
    if (fee.status === 'Paid') return jsonResponse({ error: 'This fee invoice has already been paid.' }, 400);
    if (fee.status === 'Pending Verification') {
      return jsonResponse({ error: 'A UTR submission for this fee is currently pending accounts verification.' }, 400);
    }
    const st = getAllStudents(state).find((s) => s.id === sid);
    const amountNum = Number(fee.amount);
    const amountStr = amountNum.toFixed(2);
    const issuedAt = Date.now();
    const expiresAt = issuedAt + 15 * 60 * 1000;
    const nonce = `st${issuedAt.toString(16)}`;
    const transactionRef = `MVA${fid}T${issuedAt.toString(36).toUpperCase()}`;
    const signature = `sig-${sid}-${fid}-${amountStr}-${nonce}-${expiresAt}`;
    const txnNote = `${st?.schoolId || `STU-${sid}`} ${fee.title}`.replace(/[^a-zA-Z0-9 ._-]/g, ' ').trim().slice(0, 50);
    const upiQuery = `pa=${encodeURIComponent(state.settings.merchantUpiId)}&pn=${encodeURIComponent(state.settings.merchantPayeeName)}&tr=${encodeURIComponent(transactionRef)}&tn=${encodeURIComponent(txnNote)}&am=${amountStr}&cu=INR&mc=8220`;
    const upiUri = `upi://pay?${upiQuery}`;
    return jsonResponse({
      feeId: fee.id,
      feeTitle: fee.title,
      amount: amountNum,
      amountFormatted: amountStr,
      nonce,
      issuedAt,
      expiresAt,
      transactionRef,
      signature,
      upiUri,
      appLinks: {
        phonepe: `phonepe://pay?${upiQuery}`,
        gpay: `tez://upi/pay?${upiQuery}`,
        paytm: `paytmmp://pay?${upiQuery}`,
        bhim: upiUri,
      },
      merchantUpiId: state.settings.merchantUpiId,
      merchantPayeeName: state.settings.merchantPayeeName,
      bankAccountSummary: state.settings.bankAccountSummary,
      officialSupportPhone: state.settings.schoolPhone,
      officialSupportEmail: state.settings.schoolEmail,
    });
  }

  if (method === 'POST' && /^\/api\/students\/\d+\/fees\/\d+\/payment-verify$/.test(pathname)) {
    const sid = Number(pathname.split('/')[3]);
    const fid = Number(pathname.split('/')[5]);
    if (!canAccessStudentStatic(state, currentUser, sid)) {
      return jsonResponse({ error: 'You are not authorized to verify payment for this student.' }, 403);
    }
    const fee = getAllFees(state).find((f) => f.id === fid && f.studentId === sid);
    if (!fee) return jsonResponse({ error: 'Fee invoice not found' }, 404);
    if (fee.status === 'Paid' || fee.status === 'Pending Verification') {
      return jsonResponse({ error: 'Duplicate submission blocked: Fee invoice is already paid or awaiting verification.' }, 409);
    }
    const cleanPayerName = String(body.payerName || '').trim();
    if (cleanPayerName.length < 2) {
      return jsonResponse({ error: 'Enter the full name of the parent or student making the payment.' }, 400);
    }
    const mobileDigits = String(body.payerMobile || '').replace(/\D+/g, '');
    if (mobileDigits.length < 10 || mobileDigits.length > 13) {
      return jsonResponse({ error: 'Enter a valid 10-digit mobile number for payment confirmation.' }, 400);
    }
    const cleanMethod = String(body.paymentMethod || body.method || 'PhonePe').trim();
    const isBankOrCard = cleanMethod.includes('Card') || cleanMethod.includes('NetBanking');
    const cleanUtr = String(body.utrRef || '').trim().toUpperCase().replace(/\s+/g, '');
    if (isBankOrCard ? !/^[A-Z0-9-]{8,28}$/.test(cleanUtr) : !/^[A-Z0-9]{10,24}$/.test(cleanUtr)) {
      return jsonResponse({ error: 'Enter a valid UTR / transaction reference ID.' }, 400);
    }
    if (getAllFees(state).some((other) => (other.utrRef || '').toUpperCase() === cleanUtr)) {
      return jsonResponse({ error: 'Duplicate UTR detected. This transaction reference ID has already been submitted.' }, 409);
    }
    const receiptNumber = `MVA-REC-${Date.now().toString().slice(-6)}`;
    const paidAt = new Date().toISOString();
    const nextPatch: Partial<FeeInvoice> = {
      status: 'Pending Verification',
      paidAt,
      paymentMethod: cleanMethod,
      utrRef: cleanUtr,
      payerName: cleanPayerName,
      payerMobile: String(body.payerMobile || currentUser.phone || ''),
      payerEmail: String(body.payerEmail || ''),
      payerUpiId: String(body.payerUpiId || ''),
      transactionRef: String(body.transactionRef || ''),
      verifiedSignature: `MVA${receiptNumber.replace(/[^A-Z0-9]/g, '')}${cleanUtr.slice(-6)}`,
      reconciliationNote: '',
      receiptNumber,
    };
    const customIdx = state.fees.findIndex((f) => f.id === fid);
    if (customIdx >= 0) state.fees[customIdx] = { ...state.fees[customIdx], ...nextPatch };
    else state.editedFees[fid] = { ...(state.editedFees[fid] || {}), ...nextPatch };
    saveState(state);
    return jsonResponse({ ok: true, fee: { ...fee, ...nextPatch } });
  }

  // ---- Shared Campus Views ----
  if (method === 'GET' && pathname === '/api/homework') {
    const filterClassId = parsedUrl.searchParams.get('classId');
    const items = filterClassId
      ? state.homework.filter((h) => Number(h.classId) === Number(filterClassId))
      : state.homework;
    return jsonResponse(items);
  }
  if (method === 'POST' && pathname === '/api/teacher/homework') {
    const targetClassId = Number(body.classId || currentUser.assignedClassId || 1);
    const wingGuard = checkWingClassAccessStatic(state, currentUser, targetClassId);
    if (!wingGuard.ok) return jsonResponse({ error: wingGuard.error }, wingGuard.status);
    const cls = state.classes.find((c) => c.id === targetClassId);
    const sub = state.subjects.find((s) => s.id === Number(body.subjectId));
    const hw: HomeworkItem = {
      id: state.nextId++,
      classId: targetClassId,
      className: cls ? `${cls.name} - ${cls.section}` : '',
      subjectId: Number(body.subjectId || 1),
      subjectName: sub?.name || '',
      teacherId: currentUser.id,
      teacherName: currentUser.fullName,
      title: String(body.title || ''),
      instructions: String(body.instructions || ''),
      dueDate: String(body.dueDate || ''),
      priority: body.priority || 'Medium',
      maxScore: Number(body.maxScore || 20),
      attachmentName: String(body.attachmentName || ''),
      attachmentUrl: String(body.attachmentUrl || ''),
      attachmentSize: Number(body.attachmentSize || 0),
      attachmentMime: String(body.attachmentMime || ''),
      createdAt: new Date().toISOString(),
    };
    state.homework.unshift(hw);
    saveState(state);
    return jsonResponse(hw);
  }
  if (method === 'PUT' && /^\/api\/teacher\/homework\/\d+$/.test(pathname)) {
    const id = Number(pathname.split('/').pop());
    const idx = state.homework.findIndex((h) => h.id === id);
    if (idx < 0) return jsonResponse({ error: 'Homework assignment not found.' }, 404);
    const existing = state.homework[idx];
    const g1 = checkWingClassAccessStatic(state, currentUser, existing.classId);
    if (!g1.ok) return jsonResponse({ error: g1.error }, g1.status);
    const nextClassId = body.classId !== undefined ? Number(body.classId) : existing.classId;
    const g2 = checkWingClassAccessStatic(state, currentUser, nextClassId);
    if (!g2.ok) return jsonResponse({ error: g2.error }, g2.status);
    const cls = state.classes.find((c) => c.id === nextClassId);
    const nextSubId = body.subjectId !== undefined ? Number(body.subjectId) : existing.subjectId;
    const sub = state.subjects.find((s) => s.id === nextSubId);
    state.homework[idx] = {
      ...existing,
      ...body,
      id,
      classId: nextClassId,
      className: cls ? `${cls.name} - ${cls.section}` : existing.className,
      subjectId: nextSubId,
      subjectName: sub?.name || existing.subjectName,
    };
    saveState(state);
    return jsonResponse({ ok: true, homework: state.homework[idx] });
  }
  if (method === 'DELETE' && /^\/api\/teacher\/homework\/\d+$/.test(pathname)) {
    const id = Number(pathname.split('/').pop());
    const existing = state.homework.find((h) => h.id === id);
    if (existing) {
      const g = checkWingClassAccessStatic(state, currentUser, existing.classId);
      if (!g.ok) return jsonResponse({ error: g.error }, g.status);
    }
    state.homework = state.homework.filter((h) => h.id !== id);
    saveState(state);
    return jsonResponse({ ok: true });
  }
  if (method === 'POST' && pathname === '/api/teacher/homework/bulk-delete') {
    const ids = new Set<number>(body.ids || []);
    if (currentUser.role === 'WING_HEAD') {
      for (const h of state.homework.filter((x) => ids.has(x.id))) {
        const g = checkWingClassAccessStatic(state, currentUser, h.classId);
        if (!g.ok) return jsonResponse({ error: g.error }, g.status);
      }
    }
    state.homework = state.homework.filter((h) => !ids.has(h.id));
    saveState(state);
    return jsonResponse({ deleted: ids.size, deletedCount: ids.size, ok: true });
  }

  if (method === 'GET' && pathname === '/api/notes') {
    const filterClassId = parsedUrl.searchParams.get('classId');
    const items = filterClassId
      ? state.notes.filter((n) => Number(n.classId) === Number(filterClassId))
      : state.notes;
    return jsonResponse(items);
  }
  if (method === 'POST' && pathname === '/api/teacher/notes') {
    const targetClassId = Number(body.classId || currentUser.assignedClassId || 1);
    const wingGuard = checkWingClassAccessStatic(state, currentUser, targetClassId);
    if (!wingGuard.ok) return jsonResponse({ error: wingGuard.error }, wingGuard.status);
    const cls = state.classes.find((c) => c.id === targetClassId);
    const sub = state.subjects.find((s) => s.id === Number(body.subjectId));
    const item: StudyNoteItem = {
      id: state.nextId++,
      classId: targetClassId,
      className: cls ? `${cls.name} - ${cls.section}` : '',
      subjectId: Number(body.subjectId || 1),
      subjectName: sub?.name || '',
      teacherId: currentUser.id,
      teacherName: currentUser.fullName,
      chapter: String(body.chapter || ''),
      topic: String(body.topic || ''),
      summary: String(body.summary || ''),
      fileName: String(body.fileName || ''),
      fileUrl: String(body.fileUrl || ''),
      fileSize: Number(body.fileSize || 0),
      fileMime: String(body.fileMime || ''),
      createdAt: new Date().toISOString(),
    };
    state.notes.unshift(item);
    saveState(state);
    return jsonResponse(item);
  }
  if (method === 'PUT' && /^\/api\/teacher\/notes\/\d+$/.test(pathname)) {
    const id = Number(pathname.split('/').pop());
    const idx = state.notes.findIndex((n) => n.id === id);
    if (idx < 0) return jsonResponse({ error: 'Study note not found.' }, 404);
    const existing = state.notes[idx];
    const g1 = checkWingClassAccessStatic(state, currentUser, existing.classId);
    if (!g1.ok) return jsonResponse({ error: g1.error }, g1.status);
    const nextClassId = body.classId !== undefined ? Number(body.classId) : existing.classId;
    const g2 = checkWingClassAccessStatic(state, currentUser, nextClassId);
    if (!g2.ok) return jsonResponse({ error: g2.error }, g2.status);
    const cls = state.classes.find((c) => c.id === nextClassId);
    const nextSubId = body.subjectId !== undefined ? Number(body.subjectId) : existing.subjectId;
    const sub = state.subjects.find((s) => s.id === nextSubId);
    state.notes[idx] = {
      ...existing,
      ...body,
      id,
      classId: nextClassId,
      className: cls ? `${cls.name} - ${cls.section}` : existing.className,
      subjectId: nextSubId,
      subjectName: sub?.name || existing.subjectName,
    };
    saveState(state);
    return jsonResponse({ ok: true, note: state.notes[idx] });
  }
  if (method === 'DELETE' && /^\/api\/teacher\/notes\/\d+$/.test(pathname)) {
    const id = Number(pathname.split('/').pop());
    const existing = state.notes.find((n) => n.id === id);
    if (existing) {
      const g = checkWingClassAccessStatic(state, currentUser, existing.classId);
      if (!g.ok) return jsonResponse({ error: g.error }, g.status);
    }
    state.notes = state.notes.filter((n) => n.id !== id);
    saveState(state);
    return jsonResponse({ ok: true });
  }
  if (method === 'POST' && pathname === '/api/teacher/notes/bulk-delete') {
    const ids = new Set<number>(body.ids || []);
    if (currentUser.role === 'WING_HEAD') {
      for (const n of state.notes.filter((x) => ids.has(x.id))) {
        const g = checkWingClassAccessStatic(state, currentUser, n.classId);
        if (!g.ok) return jsonResponse({ error: g.error }, g.status);
      }
    }
    state.notes = state.notes.filter((n) => !ids.has(n.id));
    saveState(state);
    return jsonResponse({ deleted: ids.size, deletedCount: ids.size, ok: true });
  }

  if (method === 'GET' && pathname === '/api/notices') return jsonResponse(state.notices);
  if (method === 'POST' && pathname === '/api/teacher/notices') {
    const n: NoticeItem = {
      id: state.nextId++,
      title: String(body.title || ''),
      description: String(body.description || ''),
      category: body.category || 'Announcement',
      priority: body.priority || 'Normal',
      audience: body.audience || 'All Users',
      pinned: Boolean(body.pinned),
      authorName: currentUser.fullName,
      attachmentName: String(body.attachmentName || ''),
      attachmentUrl: String(body.attachmentUrl || ''),
      attachmentSize: Number(body.attachmentSize || 0),
      attachmentMime: String(body.attachmentMime || ''),
      createdAt: new Date().toISOString(),
    };
    state.notices.unshift(n);
    saveState(state);
    return jsonResponse(n);
  }
  if (method === 'PUT' && /^\/api\/admin\/notices\/\d+$/.test(pathname)) {
    const id = Number(pathname.split('/').pop());
    const idx = state.notices.findIndex((n) => n.id === id);
    if (idx < 0) return jsonResponse({ error: 'Notice not found.' }, 404);
    state.notices[idx] = { ...state.notices[idx], ...body, id };
    saveState(state);
    return jsonResponse({ ok: true, notice: state.notices[idx] });
  }
  if (method === 'PATCH' && /^\/api\/admin\/notices\/\d+\/pin$/.test(pathname)) {
    const id = Number(pathname.split('/')[4]);
    const n = state.notices.find((x) => x.id === id);
    if (n) {
      n.pinned = body.pinned !== undefined ? Boolean(body.pinned) : !n.pinned;
      saveState(state);
    }
    return jsonResponse({ ok: true });
  }
  if (method === 'DELETE' && /^\/api\/admin\/notices\/\d+$/.test(pathname)) {
    const id = Number(pathname.split('/').pop());
    state.notices = state.notices.filter((n) => n.id !== id);
    saveState(state);
    return jsonResponse({ ok: true });
  }
  if (method === 'POST' && pathname === '/api/admin/notices/bulk-delete') {
    const ids = new Set<number>(body.ids || []);
    state.notices = state.notices.filter((n) => !ids.has(n.id));
    saveState(state);
    return jsonResponse({ deleted: ids.size, deletedCount: ids.size, ok: true });
  }

  if (method === 'GET' && pathname === '/api/exams') return jsonResponse(state.exams);
  if (method === 'POST' && pathname === '/api/teacher/exams') {
    const parsedClassId = body.classId ? Number(body.classId) : null;
    if (currentUser.role === 'WING_HEAD') {
      const g = checkWingClassAccessStatic(state, currentUser, parsedClassId);
      if (!g.ok) return jsonResponse({ error: g.error }, g.status);
    }
    const cls = parsedClassId ? state.classes.find((c) => c.id === parsedClassId) : null;
    const sub = body.subjectId ? state.subjects.find((s) => s.id === Number(body.subjectId)) : null;
    const ex: ExamItem = {
      id: state.nextId++,
      ...body,
      classId: parsedClassId,
      className: cls ? `${cls.name} - ${cls.section}` : 'All Classes',
      subjectId: body.subjectId ? Number(body.subjectId) : null,
      subjectName: sub?.name || 'General',
    };
    state.exams.unshift(ex);
    saveState(state);
    return jsonResponse(ex);
  }
  if (method === 'PUT' && /^\/api\/teacher\/exams\/\d+$/.test(pathname)) {
    const id = Number(pathname.split('/').pop());
    const idx = state.exams.findIndex((e) => e.id === id);
    if (idx < 0) return jsonResponse({ error: 'Exam schedule entry not found.' }, 404);
    const existing = state.exams[idx];
    if (currentUser.role === 'WING_HEAD') {
      const g1 = checkWingClassAccessStatic(state, currentUser, existing.classId ? Number(existing.classId) : null);
      if (!g1.ok) return jsonResponse({ error: g1.error }, g1.status);
    }
    const nextClassId = body.classId !== undefined ? (body.classId ? Number(body.classId) : null) : existing.classId;
    if (currentUser.role === 'WING_HEAD') {
      const g2 = checkWingClassAccessStatic(state, currentUser, nextClassId ? Number(nextClassId) : null);
      if (!g2.ok) return jsonResponse({ error: g2.error }, g2.status);
    }
    const cls = nextClassId ? state.classes.find((c) => c.id === nextClassId) : null;
    const nextSubId = body.subjectId !== undefined ? (body.subjectId ? Number(body.subjectId) : null) : existing.subjectId;
    const sub = nextSubId ? state.subjects.find((s) => s.id === nextSubId) : null;
    state.exams[idx] = {
      ...existing,
      ...body,
      id,
      classId: nextClassId,
      className: cls ? `${cls.name} - ${cls.section}` : 'All Classes',
      subjectId: nextSubId,
      subjectName: sub?.name || 'General',
    };
    saveState(state);
    return jsonResponse({ ok: true, exam: state.exams[idx] });
  }
  if (method === 'DELETE' && /^\/api\/teacher\/exams\/\d+$/.test(pathname)) {
    const id = Number(pathname.split('/').pop());
    const existing = state.exams.find((e) => e.id === id);
    if (existing && currentUser.role === 'WING_HEAD') {
      const g = checkWingClassAccessStatic(state, currentUser, existing.classId ? Number(existing.classId) : null);
      if (!g.ok) return jsonResponse({ error: g.error }, g.status);
    }
    state.exams = state.exams.filter((e) => e.id !== id);
    saveState(state);
    return jsonResponse({ ok: true });
  }
  if (method === 'POST' && pathname === '/api/teacher/exams/bulk-delete') {
    const ids = new Set<number>(body.ids || []);
    if (currentUser.role === 'WING_HEAD') {
      for (const e of state.exams.filter((x) => ids.has(x.id))) {
        const g = checkWingClassAccessStatic(state, currentUser, e.classId ? Number(e.classId) : null);
        if (!g.ok) return jsonResponse({ error: g.error }, g.status);
      }
    }
    state.exams = state.exams.filter((e) => !ids.has(e.id));
    saveState(state);
    return jsonResponse({ deleted: ids.size, deletedCount: ids.size, ok: true });
  }

  if (method === 'GET' && pathname === '/api/calendar-documents') {
    return jsonResponse(state.calendarDocuments || []);
  }
  if (method === 'POST' && pathname === '/api/calendar-documents') {
    const nowIso = new Date().toISOString();
    const doc: CalendarDocumentItem = {
      id: state.nextId++,
      title: String(body.title || '').trim(),
      academicYear: String(body.academicYear || '2026-2027').trim(),
      category: body.category || 'Annual Calendar',
      description: String(body.description || '').trim(),
      fileName: String(body.fileName || 'calendar.pdf').trim(),
      fileUrl: String(body.fileUrl || '').trim(),
      fileSize: Math.max(0, Number(body.fileSize || 0) || 0),
      fileMime: String(body.fileMime || '').trim(),
      uploadedBy: currentUser.fullName,
      uploadedById: currentUser.id,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    if (!doc.title || !doc.fileUrl) {
      return jsonResponse({ error: 'Title and calendar file/link are required.' }, 400);
    }
    state.calendarDocuments.unshift(doc);
    saveState(state);
    return jsonResponse({ ok: true, id: doc.id, document: doc });
  }
  if (method === 'PUT' && /^\/api\/calendar-documents\/\d+$/.test(pathname)) {
    const id = Number(pathname.split('/').pop());
    const idx = state.calendarDocuments.findIndex((d) => d.id === id);
    if (idx < 0) return jsonResponse({ error: 'Calendar document not found.' }, 404);
    state.calendarDocuments[idx] = {
      ...state.calendarDocuments[idx],
      ...body,
      id,
      updatedAt: new Date().toISOString(),
    };
    saveState(state);
    return jsonResponse({ ok: true, document: state.calendarDocuments[idx] });
  }
  if (method === 'DELETE' && /^\/api\/calendar-documents\/\d+$/.test(pathname)) {
    const id = Number(pathname.split('/').pop());
    state.calendarDocuments = state.calendarDocuments.filter((d) => d.id !== id);
    saveState(state);
    return jsonResponse({ ok: true });
  }
  if (method === 'POST' && pathname === '/api/calendar-documents/bulk-delete') {
    const ids = new Set<number>(body.ids || []);
    state.calendarDocuments = state.calendarDocuments.filter((d) => !ids.has(d.id));
    saveState(state);
    return jsonResponse({ deleted: ids.size, deletedCount: ids.size, ok: true });
  }

  if (method === 'GET' && pathname === '/api/events') return jsonResponse(state.events);
  if (method === 'POST' && pathname === '/api/admin/events') {
    const ev: EventItem = { id: state.nextId++, ...body };
    state.events.unshift(ev);
    saveState(state);
    return jsonResponse(ev);
  }
  if (method === 'PUT' && /^\/api\/admin\/events\/\d+$/.test(pathname)) {
    const id = Number(pathname.split('/').pop());
    const idx = state.events.findIndex((e) => e.id === id);
    if (idx < 0) return jsonResponse({ error: 'Calendar event not found.' }, 404);
    state.events[idx] = { ...state.events[idx], ...body, id };
    saveState(state);
    return jsonResponse({ ok: true, event: state.events[idx] });
  }
  if (method === 'DELETE' && /^\/api\/admin\/events\/\d+$/.test(pathname)) {
    const id = Number(pathname.split('/').pop());
    state.events = state.events.filter((e) => e.id !== id);
    saveState(state);
    return jsonResponse({ ok: true });
  }
  if (method === 'POST' && pathname === '/api/admin/events/bulk-delete') {
    const ids = new Set<number>(body.ids || []);
    state.events = state.events.filter((e) => !ids.has(e.id));
    saveState(state);
    return jsonResponse({ deleted: ids.size, deletedCount: ids.size, ok: true });
  }

  if (method === 'GET' && pathname === '/api/timetable') {
    const cid = parsedUrl.searchParams.get('classId') ? Number(parsedUrl.searchParams.get('classId')) : 0;
    const strict = parsedUrl.searchParams.get('strict') === '1';
    const deleted = new Set(state.deletedTimetableIds);
    const dayRank: Record<string, number> = { Monday: 1, Tuesday: 2, Wednesday: 3, Thursday: 4, Friday: 5, Saturday: 6 };
    const allTt = [...state.timetableAdded, ...getBaseTimetable(state)]
      .filter((t) => !deleted.has(t.id))
      .map((t) => ({ ...t, ...(state.editedTimetable[t.id] || {}) }));
    const targetCid = cid || (strict ? 1 : currentUser.assignedClassId || 1);
    const filtered = allTt
      .filter((t) => t.classId === targetCid)
      .sort((a, b) => (dayRank[a.dayOfWeek] || 9) - (dayRank[b.dayOfWeek] || 9) || a.periodNo - b.periodNo || a.id - b.id);
    if (!strict && filtered.length === 0) {
      return jsonResponse(allTt.slice(0, 36));
    }
    return jsonResponse(filtered);
  }
  if (method === 'POST' && pathname === '/api/timetable') {
    const classId = Number(body.classId || currentUser.assignedClassId || 0);
    if (!Number.isInteger(classId) || classId <= 0) {
      return jsonResponse({ error: 'Please select a valid class for this timetable period.' }, 400);
    }
    if (currentUser.role === 'TEACHER' && currentUser.assignedClassId && Number(currentUser.assignedClassId) !== classId) {
      return jsonResponse({ error: 'Teachers can only edit the timetable for their assigned class.' }, 403);
    }
    const wingGuard = checkWingClassAccessStatic(state, currentUser, classId);
    if (!wingGuard.ok) return jsonResponse({ error: wingGuard.error }, wingGuard.status);
    const derivedTimeSlot =
      String(body.timeSlot || '').trim() ||
      [String(body.startTime || '').trim(), String(body.endTime || '').trim()].filter(Boolean).join(' – ');
    const room = String(body.room ?? body.roomNumber ?? '').trim() || 'Room 101';
    const subjectName = String(body.subjectName || '').trim();
    const dayOfWeek = String(body.dayOfWeek || '').trim();
    if (!dayOfWeek || !subjectName || !derivedTimeSlot) {
      return jsonResponse({ error: 'Day, subject, and time slot are required.' }, 400);
    }
    const row: TimetableRow = {
      id: state.nextId++,
      classId,
      dayOfWeek,
      periodNo: Number(body.periodNo || 1),
      timeSlot: derivedTimeSlot,
      subjectName,
      teacherName: String(body.teacherName || currentUser.fullName),
      room,
    };
    state.timetableAdded.push(row);
    saveState(state);
    return jsonResponse({ id: row.id, ok: true, row }, 201);
  }
  if (method === 'PUT' && /^\/api\/timetable\/\d+$/.test(pathname)) {
    const id = Number(pathname.split('/').pop());
    const addedIdx = state.timetableAdded.findIndex((t) => t.id === id);
    const existing =
      (addedIdx >= 0 ? state.timetableAdded[addedIdx] : getBaseTimetable(state).find((t) => t.id === id)) || null;
    if (!existing) return jsonResponse({ error: 'Timetable entry not found.' }, 404);
    const mergedExisting: TimetableRow = { ...existing, ...(state.editedTimetable[id] || {}) };
    if (currentUser.role === 'TEACHER' && currentUser.assignedClassId && Number(currentUser.assignedClassId) !== mergedExisting.classId) {
      return jsonResponse({ error: 'Teachers can only edit the timetable for their assigned class.' }, 403);
    }
    const g1 = checkWingClassAccessStatic(state, currentUser, mergedExisting.classId);
    if (!g1.ok) return jsonResponse({ error: g1.error }, g1.status);
    const nextClassId = body.classId !== undefined ? Number(body.classId) : mergedExisting.classId;
    if (currentUser.role === 'TEACHER' && currentUser.assignedClassId && Number(currentUser.assignedClassId) !== nextClassId) {
      return jsonResponse({ error: 'Teachers cannot move timetable slots to another class.' }, 403);
    }
    const g2 = checkWingClassAccessStatic(state, currentUser, nextClassId);
    if (!g2.ok) return jsonResponse({ error: g2.error }, g2.status);
    const nextTimeSlot =
      body.timeSlot !== undefined
        ? String(body.timeSlot).trim()
        : body.startTime || body.endTime
          ? [String(body.startTime || '').trim(), String(body.endTime || '').trim()].filter(Boolean).join(' – ')
          : mergedExisting.timeSlot;
    const patch: Partial<TimetableRow> = {
      classId: nextClassId,
      dayOfWeek: String(body.dayOfWeek ?? mergedExisting.dayOfWeek).trim(),
      periodNo: body.periodNo !== undefined ? Number(body.periodNo) : mergedExisting.periodNo,
      subjectName: String(body.subjectName ?? mergedExisting.subjectName).trim(),
      teacherName: String(body.teacherName ?? mergedExisting.teacherName).trim(),
      room: String(body.room ?? body.roomNumber ?? mergedExisting.room ?? '').trim(),
      timeSlot: nextTimeSlot,
    };
    if (!patch.dayOfWeek || !patch.subjectName || !patch.timeSlot) {
      return jsonResponse({ error: 'Day, subject, and time slot are required.' }, 400);
    }
    if (addedIdx >= 0) {
      state.timetableAdded[addedIdx] = { ...state.timetableAdded[addedIdx], ...patch };
    } else {
      state.editedTimetable[id] = { ...(state.editedTimetable[id] || {}), ...patch };
    }
    saveState(state);
    return jsonResponse({ ok: true });
  }
  if (method === 'DELETE' && /^\/api\/timetable\/\d+$/.test(pathname)) {
    const id = Number(pathname.split('/').pop());
    const existing = state.timetableAdded.find((t) => t.id === id) || getBaseTimetable(state).find((t) => t.id === id);
    if (existing) {
      if (currentUser.role === 'TEACHER' && currentUser.assignedClassId && Number(currentUser.assignedClassId) !== existing.classId) {
        return jsonResponse({ error: 'Teachers can only delete timetable slots for their assigned class.' }, 403);
      }
      const g = checkWingClassAccessStatic(state, currentUser, existing.classId);
      if (!g.ok) return jsonResponse({ error: g.error }, g.status);
    }
    state.timetableAdded = state.timetableAdded.filter((t) => t.id !== id);
    if (!state.deletedTimetableIds.includes(id)) state.deletedTimetableIds.push(id);
    saveState(state);
    return jsonResponse({ ok: true });
  }
  if (method === 'POST' && pathname === '/api/timetable/bulk-delete') {
    const ids = new Set<number>(body.ids || []);
    const allTt = [...state.timetableAdded, ...getBaseTimetable(state)];
    for (const row of allTt.filter((t) => ids.has(t.id))) {
      if (currentUser.role === 'TEACHER' && currentUser.assignedClassId && Number(currentUser.assignedClassId) !== row.classId) {
        return jsonResponse({ error: 'Selection includes timetable periods from another class.' }, 403);
      }
      const g = checkWingClassAccessStatic(state, currentUser, row.classId);
      if (!g.ok) return jsonResponse({ error: g.error }, g.status);
    }
    state.timetableAdded = state.timetableAdded.filter((t) => !ids.has(t.id));
    ids.forEach((id) => {
      if (!state.deletedTimetableIds.includes(id)) state.deletedTimetableIds.push(id);
    });
    saveState(state);
    return jsonResponse({ deleted: ids.size, deletedCount: ids.size, ok: true });
  }

  if (method === 'GET' && pathname === '/api/gallery') return jsonResponse(state.gallery);
  if (method === 'POST' && pathname === '/api/teacher/gallery') {
    const g: GalleryItem = { id: state.nextId++, ...body, uploadedBy: currentUser.fullName };
    state.gallery.unshift(g);
    saveState(state);
    return jsonResponse(g);
  }
  if (method === 'PUT' && /^\/api\/teacher\/gallery\/\d+$/.test(pathname)) {
    const id = Number(pathname.split('/').pop());
    const idx = state.gallery.findIndex((g) => g.id === id);
    if (idx < 0) return jsonResponse({ error: 'Gallery item not found.' }, 404);
    state.gallery[idx] = { ...state.gallery[idx], ...body, id };
    saveState(state);
    return jsonResponse({ ok: true, item: state.gallery[idx] });
  }
  if (method === 'DELETE' && /^\/api\/teacher\/gallery\/\d+$/.test(pathname)) {
    const id = Number(pathname.split('/').pop());
    state.gallery = state.gallery.filter((g) => g.id !== id);
    saveState(state);
    return jsonResponse({ ok: true });
  }
  if (method === 'POST' && pathname === '/api/teacher/gallery/bulk-delete') {
    const ids = new Set<number>(body.ids || []);
    state.gallery = state.gallery.filter((g) => !ids.has(g.id));
    saveState(state);
    return jsonResponse({ deleted: ids.size, deletedCount: ids.size, ok: true });
  }

  if (method === 'GET' && (pathname === '/api/messages' || pathname === '/api/messages/contacts')) {
    const q = String(parsedUrl.searchParams.get('q') || '').trim().toLowerCase();
    const classById = new Map<number, ClassItem>(state.classes.map((c) => [c.id, c]));
    const wingById = new Map<number, WingItem>(state.wings.map((w) => [w.id, w]));
    const allContacts = state.users
      .filter((u) => u.id !== currentUser.id && u.status === 'ACTIVE')
      .filter((u) =>
        currentUser.role === 'STUDENT'
          ? u.role === 'TEACHER' || u.role === 'WING_HEAD' || u.role === 'ADMIN'
          : true
      )
      .map(({ passwordDigest: _d, ...r }) => {
        const cls = r.assignedClassId ? classById.get(r.assignedClassId) : undefined;
        const resolvedWingId = r.wingId || cls?.wingId || null;
        const wing = resolvedWingId ? wingById.get(resolvedWingId) : undefined;
        const clsName = cls
          ? cls.section && cls.name.toLowerCase() !== cls.section.toLowerCase()
            ? `${cls.name} - ${cls.section}`
            : cls.name
          : r.assignedClassName || '';
        return {
          ...r,
          className: clsName,
          wingId: resolvedWingId,
          wingName: r.wingName || wing?.name || '',
          isMyClassTeacher:
            currentUser.role === 'STUDENT' &&
            r.role === 'TEACHER' &&
            Boolean(currentUser.assignedClassId && r.assignedClassId === currentUser.assignedClassId),
          isMyWing: Boolean(currentUser.wingId && resolvedWingId === currentUser.wingId),
        };
      })
      .filter((c) => {
        if (!q) return true;
        return `${c.fullName} ${c.username} ${c.role} ${c.designation || ''} ${c.department || ''} ${c.className || ''} ${c.wingName || ''}`
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => {
        if (a.isMyClassTeacher !== b.isMyClassTeacher) return a.isMyClassTeacher ? -1 : 1;
        const rank = (role: string) => (role === 'TEACHER' ? 1 : role === 'WING_HEAD' ? 2 : role === 'ADMIN' ? 3 : 4);
        const ra = rank(a.role);
        const rb = rank(b.role);
        if (ra !== rb) return ra - rb;
        return a.fullName.localeCompare(b.fullName);
      });

    if (pathname === '/api/messages/contacts') {
      return jsonResponse({ contacts: allContacts });
    }
    const mine = state.messages.filter((m) => m.senderId === currentUser.id || m.recipientId === currentUser.id);
    return jsonResponse({
      messages: mine.length > 0 ? mine : state.messages.slice(0, 15),
      contacts: allContacts,
    });
  }
  if (method === 'POST' && pathname === '/api/messages') {
    const recipient = state.users.find((u) => u.id === Number(body.recipientId || 0));
    if (!recipient) {
      return jsonResponse({ error: 'Selected recipient was not found.' }, 404);
    }
    const cleanBody = String(body.body || '').trim();
    const cleanAttachUrl = String(body.attachmentUrl || '').trim();
    if (!cleanBody && !cleanAttachUrl) {
      return jsonResponse({ error: 'Please enter a message or attach a file.' }, 400);
    }
    const now = new Date().toISOString();
    const msg: MessageItem = {
      id: state.nextId++,
      senderId: currentUser.id,
      recipientId: recipient.id,
      senderName: currentUser.fullName,
      senderRole: currentUser.role,
      senderUsername: currentUser.username,
      recipientName: recipient.fullName,
      recipientRole: recipient.role,
      recipientUsername: recipient.username,
      subject: String(body.subject || '').trim() || 'Portal Message',
      body: cleanBody,
      attachmentName: String(body.attachmentName || ''),
      attachmentUrl: cleanAttachUrl,
      attachmentSize: Number(body.attachmentSize || 0),
      attachmentMime: String(body.attachmentMime || ''),
      createdAt: now,
      readAt: null,
    };
    state.messages.unshift(msg);
    state.notifications.unshift({
      id: state.nextId++,
      userId: recipient.id,
      title: `New message from ${currentUser.fullName}`,
      body: `${msg.subject} — ${cleanBody.slice(0, 120) || 'Attachment'}`,
      category: 'Messages',
      targetTab: 'messages',
      isRead: false,
      createdAt: now,
    });
    saveState(state);
    return jsonResponse({ id: msg.id, ok: true, message: msg });
  }
  if (method === 'PATCH' && /^\/api\/messages\/\d+\/read$/.test(pathname)) {
    const id = Number(pathname.split('/')[3]);
    const now = new Date().toISOString();
    const msg = state.messages.find((m) => m.id === id && m.recipientId === currentUser.id);
    if (msg && !msg.readAt) msg.readAt = now;
    saveState(state);
    return jsonResponse({ ok: true, readAt: now });
  }
  if (method === 'POST' && pathname === '/api/messages/read-all') {
    const now = new Date().toISOString();
    let updatedCount = 0;
    state.messages.forEach((m) => {
      if (m.recipientId === currentUser.id && !m.readAt) {
        m.readAt = now;
        updatedCount++;
      }
    });
    saveState(state);
    return jsonResponse({ ok: true, updatedCount });
  }
  if (method === 'DELETE' && /^\/api\/messages\/\d+$/.test(pathname)) {
    const id = Number(pathname.split('/').pop());
    state.messages = state.messages.filter((m) => m.id !== id);
    saveState(state);
    return jsonResponse({ ok: true });
  }
  if (method === 'POST' && pathname === '/api/messages/bulk-delete') {
    const ids = new Set<number>(body.ids || []);
    state.messages = state.messages.filter((m) => !ids.has(m.id));
    saveState(state);
    return jsonResponse({ deleted: ids.size, deletedCount: ids.size, ok: true });
  }

  if (method === 'GET' && pathname === '/api/notifications') {
    const readSet = new Set(state.readNotificationIds);
    const mine = state.notifications
      .filter((n) => n.userId === currentUser.id)
      .map((n) => ({ ...n, isRead: n.isRead || readSet.has(n.id) }));
    if (mine.length > 0) return jsonResponse(mine);
    return jsonResponse([
      {
        id: 900001,
        userId: currentUser.id,
        title: 'Academic Portal Active (2026–2027)',
        body: 'All 60 classes, Chronosphere evaluations, attendance logs, and campus schedules are synced.',
        category: 'Campus',
        targetTab: 'overview',
        isRead: readSet.has(900001),
        createdAt: new Date().toISOString(),
      },
    ]);
  }
  if (method === 'PATCH' && /^\/api\/notifications\/\d+\/read$/.test(pathname)) {
    const id = Number(pathname.split('/')[3]);
    if (!state.readNotificationIds.includes(id)) state.readNotificationIds.push(id);
    const n = state.notifications.find((x) => x.id === id);
    if (n) n.isRead = true;
    saveState(state);
    return jsonResponse({ ok: true });
  }
  if (method === 'POST' && pathname === '/api/notifications/read-all') {
    state.notifications.forEach((n) => {
      if (n.userId === currentUser.id) n.isRead = true;
    });
    if (!state.readNotificationIds.includes(900001)) state.readNotificationIds.push(900001);
    saveState(state);
    return jsonResponse({ ok: true });
  }

  if (method === 'GET' && pathname === '/api/search') {
    const q = (parsedUrl.searchParams.get('q') || '').trim().toLowerCase();
    const students = q
      ? getAllStudents(state)
          .filter((s) => s.fullName.toLowerCase().includes(q) || s.schoolId.toLowerCase().includes(q))
          .slice(0, 8)
      : [];
    const teachers = q
      ? state.users
          .filter((u) => u.role === 'TEACHER' && (u.fullName.toLowerCase().includes(q) || u.username.toLowerCase().includes(q)))
          .slice(0, 5)
      : [];
    const notices = q ? state.notices.filter((n) => n.title.toLowerCase().includes(q)).slice(0, 5) : [];
    return jsonResponse({ students, teachers, notices });
  }

  return jsonResponse({ ok: true });
}
