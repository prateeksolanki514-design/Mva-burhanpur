import type { Request, Response } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { FunctionDeclaration, GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  MVA_DISCLOSURE_FACTS,
  MVA_LEADERSHIP,
  MVA_OFFICIAL_FEE_PRESETS_2027_28,
  MVA_RESIDENTIAL_WINGS,
  MVA_CULTURE_PROGRAMS,
  MVA_HIGHLIGHTS_STATS,
  CHRONOSPHERE_LAB_TRACKS,
} from '../lib/mvaOfficialData';
import {
  ALL_ROLE_PORTAL_SUMMARIES,
  APP_SECTIONS_BY_ROLE,
  formatCompleteAppGuideForRole,
  getRoleGuide,
} from '../lib/mvaAppGuideData';
import {
  DecodedLanguage,
  DecodedQuestion,
  decodeUserQuestion,
  fetchMvaWebsitePage,
  searchMvaWebsite,
  WebsiteSearchResult,
} from './mvaWebsiteSearch';

export interface AssistantUserContext {
  id: number;
  username: string;
  role: string;
  fullName: string;
  assignedClassId: number | null;
  assignedClassName: string | null;
  wingId: number | null;
  wingName: string | null;
  wingGradeRange: string | null;
  designation: string;
}

interface HistoryTurn {
  role: 'user' | 'assistant';
  text: string;
}

export type AssistantLang = DecodedLanguage;

interface TabIntent {
  suggestedTab: string | null;
  suggestedTabLabel: string | null;
  searchTerm: string | null;
  explicitNavigate: boolean;
}

const TAB_LABELS: Record<string, string> = {
  // Landing Page (Guest / New User) sections
  'guest:top': 'Home Hero',
  'guest:campus': 'Live 3D Campus Island',
  'guest:tour': '3D Campus Guided Tour',
  'guest:photos': 'Google Earth School Photos',
  'guest:login': 'Portal Sign In Card',
  'guest:forgot-password': 'Reset Password Window',
  'guest:portals': 'Campus Role Portals',
  'guest:student-directory': 'Student Directory & Enrollment Info',
  'guest:academics': 'Academics & Feature Showcase',
  'guest:online-fees': 'Verified Online Fee Checkout',
  'guest:cbse-disclosure': 'CBSE Disclosure & 2027–28 Admissions',
  // Google Cloud Workspace sections
  'cloud:students': 'Cloud Students DB',
  'cloud:fees': 'Cloud Fee Ledger',
  'cloud:notices': 'Cloud Notices',
  'cloud:records': 'Profile & Cloud Notes',
  'cloud:school-login': 'School ID Sign In',
  // Signed-in Portal Tabs
  overview: 'Overview',
  wings: 'Wing Heads & Buildings',
  'enrollment-staff': 'Enrollment Staff',
  'fee-staff': 'Fees Staff',
  users: 'Faculty & Accounts',
  teachers: 'Wing Teachers',
  'student-directory': 'Student Directory & Logins',
  students: 'Student Roster',
  'class-students': 'Class Students',
  classes: 'Classes & Homeroom Teachers',
  fees: 'Fee Ledger & UPI Checkout',
  attendance: 'Attendance Record',
  'teacher-attendance': 'Daily Attendance',
  academics: 'Academic Performance',
  marks: 'Marks & CSV',
  chronosphere: 'Chronosphere Lab Feedback',
  exams: 'Exam Timetable & Datesheet',
  messages: 'Student & Family Messages',
  'mva-campus': 'MVA Disclosure & Campus Guide',
  notices: 'Notice Board',
  timetable: 'Timetable',
  homework: 'Homework',
  notes: 'Study Notes',
  gallery: 'Campus Gallery',
  calendar: 'School Calendar',
  activity: 'Activity Logs',
  'cloud-db': 'Cloud Database',
  branding: 'School Branding',
  profile: 'Profile & ID Card',
};

export function detectUserLanguage(q: string, preferredLang?: string): AssistantLang {
  return decodeUserQuestion(q, preferredLang).language;
}

function detectPortalIntent(q: string, role: string, workspaceMode?: string): TabIntent {
  const lower = q.toLowerCase();
  const explicitNavigate =
    /\b(open|go to|navigate|switch to|take me|launch|show me the|jump to|redirect|visit|start|kholo|kholiye|le chalo|le jao)\b/i.test(
      q
    ) ||
    /(खोलो|खोलें|खोलिए|दिखाओ|दिखाएं|दिखाइए|ले जाओ|ले चलो|ले जाएं)/.test(q) ||
    lower.startsWith('show ');

  let suggestedTab: string | null = null;
  let searchTerm: string | null = null;

  const searchMatch = q.match(/(?:search|find|lookup|look up|student id|id)\s+([a-zA-Z0-9-]{3,})/i);
  if (searchMatch) {
    searchTerm = searchMatch[1];
  }

  // 1. Google Cloud Workspace redirects
  if (workspaceMode === 'CLOUD' || role === 'CLOUD_MEMBER') {
    if (/\b(school id|school login|portal sign in|student login|teacher login|admin login|switch back)\b/i.test(lower)) {
      suggestedTab = 'cloud:school-login';
    } else if (/\b(fee|fees|ledger|upi|payment)\b/i.test(lower) || /(फीस|शुल्क)/.test(q)) {
      suggestedTab = 'cloud:fees';
    } else if (/\b(notice|notices|circular)\b/i.test(lower) || /(नोटिस|सूचना)/.test(q)) {
      suggestedTab = 'cloud:notices';
    } else if (/\b(note|notes|profile|record|cloud note)\b/i.test(lower) || /(नोट्स)/.test(q)) {
      suggestedTab = 'cloud:records';
    } else if (
      /\b(student|roster|directory|all\b[^.!?\n]{0,30}\bsections?|every\b[^.!?\n]{0,30}\bsections?|cloud workspace|whole app|guide)\b/i.test(
        lower
      ) ||
      /(छात्र|विद्यार्थी|सभी सेक्शन)/.test(q)
    ) {
      suggestedTab = 'cloud:students';
    }
    return {
      suggestedTab,
      suggestedTabLabel: suggestedTab ? TAB_LABELS[suggestedTab] || suggestedTab : null,
      searchTerm,
      explicitNavigate,
    };
  }

  // 2. Guest / New User Landing Page redirects
  if (role === 'GUEST') {
    if (
      /\b(forgot[^.!?\n]{0,20}password|reset[^.!?\n]{0,20}password|password[^.!?\n]{0,15}bhul)\b/i.test(lower) ||
      /(पासवर्ड भूल|पासवर्ड रीसेट)/.test(q)
    ) {
      suggestedTab = 'guest:forgot-password';
    } else if (
      /\b(sign in|login|log in|portal login|enter id|username|password|new user|how to start)\b/i.test(lower) ||
      /(लॉगिन|साइन इन|नया यूज़र)/.test(q)
    ) {
      suggestedTab = 'guest:login';
    } else if (/\b(tour|guided tour|3d tour)\b/i.test(lower) || /(टूर)/.test(q)) {
      suggestedTab = 'guest:tour';
    } else if (/\b(school photo|photos|gallery|aerial photo)\b/i.test(lower) || /(फोटो|तस्वीर)/.test(q)) {
      suggestedTab = 'guest:photos';
    } else if (/\b(3d|campus model|island|taj mahal|satellite)\b/i.test(lower) || /(3डी|ताजमहल|कैंपस मॉडल)/.test(q)) {
      suggestedTab = 'guest:campus';
    } else if (/\b(online fee|fee|fees|upi|utr|pay fee|tuition)\b/i.test(lower) || /(फीस|शुल्क)/.test(q)) {
      suggestedTab = 'guest:online-fees';
    } else if (/\b(student directory|enrollment desk|enroll|add student|roster)\b/i.test(lower)) {
      suggestedTab = 'guest:student-directory';
    } else if (/\b(homework|notes|chronosphere|3gb|academics|marks|attendance)\b/i.test(lower)) {
      suggestedTab = 'guest:academics';
    } else if (
      /\b(portal|portals|wing head|teacher|admin|all\b[^.!?\n]{0,30}\bsections?|every\b[^.!?\n]{0,30}\bsections?|whole app|app guide|role)\b/i.test(
        lower
      ) ||
      /(सभी सेक्शन|पूरे ऐप)/.test(q)
    ) {
      suggestedTab = 'guest:portals';
    } else if (
      /\b(cbse|disclosure|admission|v-mat|vmat|hostel|swad sansad|hospital|mvaburhanpur)\b/i.test(lower) ||
      /(एडमिशन|प्रवेश|हॉस्टल)/.test(q)
    ) {
      suggestedTab = 'guest:cbse-disclosure';
    } else if (explicitNavigate) {
      suggestedTab = 'guest:login';
    }
    return {
      suggestedTab,
      suggestedTabLabel: suggestedTab ? TAB_LABELS[suggestedTab] || suggestedTab : null,
      searchTerm,
      explicitNavigate,
    };
  }

  // 3. Signed-in School Portals (ADMIN, WING_HEAD, ENROLLMENT_STAFF, FEE_STAFF, TEACHER, STUDENT)
  if (role === 'ADMIN' && /\b(branding|school logo|merchant upi|upi setting|school name|motto setting)\b/i.test(lower)) {
    suggestedTab = 'branding';
  } else if (role === 'ADMIN' && /\b(activity logs?|audit logs?|audit trail|recent logs?|history logs?)\b/i.test(lower)) {
    suggestedTab = 'activity';
  } else if (role === 'ADMIN' && /\b(cloud db|cloud database|firestore|backup|sqlite table)\b/i.test(lower)) {
    suggestedTab = 'cloud-db';
  } else if (
    (role === 'ADMIN' || role === 'ENROLLMENT_STAFF' || role === 'WING_HEAD') &&
    /\b(parent enrollment|link parent|parent links?|parent account|parent login|parent password|edit parent|manage parent|wing parents?|par-)\b/i.test(
      lower
    )
  ) {
    suggestedTab = role === 'WING_HEAD' ? 'students' : 'student-directory';
  } else if (role === 'ADMIN' && /\b(faculty & account|user account|all account|staff account|reset staff password)\b/i.test(lower)) {
    suggestedTab = 'users';
  } else if (role === 'ADMIN' && (lower.includes('enrollment staff') || lower.includes('enr-'))) {
    suggestedTab = 'enrollment-staff';
  } else if (
    role === 'ADMIN' &&
    (lower.includes('fee staff') || lower.includes('fees staff') || lower.includes('fee management staff') || lower.includes('fee-'))
  ) {
    suggestedTab = 'fee-staff';
  } else if (
    /\b(wing teachers?|assign teacher|teacher login|teacher credential|edit teacher|tch-)\b/i.test(lower) ||
    /(टीचर लॉगिन|शिक्षक लॉगिन|टीचर पासवर्ड)/.test(q)
  ) {
    if (role === 'WING_HEAD') suggestedTab = 'teachers';
    else if (role === 'ADMIN') suggestedTab = 'users';
    else if (role === 'ENROLLMENT_STAFF') suggestedTab = 'classes';
    else if (role === 'TEACHER') suggestedTab = 'class-students';
    else suggestedTab = 'overview';
  } else if (
    lower.includes('chronosphere') ||
    lower.includes('robotics') ||
    lower.includes('lab feedback') ||
    lower.includes('क्रोनोस्फीयर')
  ) {
    suggestedTab = role === 'TEACHER' || role === 'STUDENT' ? 'chronosphere' : 'mva-campus';
  } else if (/\b(message|messages|chat with teacher|message parent|inbox)\b/i.test(lower) || /(संदेश|मैसेज)/.test(q)) {
    if (role === 'TEACHER' || role === 'STUDENT') suggestedTab = 'messages';
    else suggestedTab = 'notices';
  } else if (
    role === 'STUDENT' &&
    /\b(id card|my profile|change password|profile|guardian detail|apaar)\b/i.test(lower)
  ) {
    suggestedTab = 'profile';
  } else if (/\b(exam timetable|exam schedule|datesheet|exam date)\b/i.test(lower) || /(परीक्षा समय|डेटशीट)/.test(q)) {
    if (role === 'WING_HEAD' || role === 'TEACHER' || role === 'STUDENT') suggestedTab = 'exams';
    else if (role === 'ADMIN' || role === 'ENROLLMENT_STAFF' || role === 'FEE_STAFF') suggestedTab = 'calendar';
  } else if (lower.includes('homework') || lower.includes('गृहकार्य') || lower.includes('होमवर्क')) {
    if (role === 'ADMIN' || role === 'WING_HEAD' || role === 'TEACHER' || role === 'STUDENT') {
      suggestedTab = 'homework';
    }
  } else if (
    lower.includes('note') ||
    lower.includes('upload') ||
    lower.includes('pdf') ||
    lower.includes('xlsx') ||
    lower.includes('3gb') ||
    lower.includes('3 gb') ||
    lower.includes('नोट्स') ||
    lower.includes('अपलोड')
  ) {
    if (role === 'ADMIN' || role === 'WING_HEAD' || role === 'TEACHER' || role === 'STUDENT') {
      suggestedTab = 'notes';
    }
  } else if (lower.includes('timetable') || lower.includes('period') || lower.includes('समय सारिणी') || lower.includes('टाइमटेबल')) {
    if (role === 'ADMIN' || role === 'WING_HEAD' || role === 'TEACHER' || role === 'STUDENT') {
      suggestedTab = 'timetable';
    }
  } else if (
    (role === 'ADMIN' || role === 'WING_HEAD') &&
    (lower.includes('wing') ||
      lower.includes('building') ||
      lower.includes('petal') ||
      lower.includes('paradise') ||
      lower.includes('udaan') ||
      lower.includes('udan') ||
      lower.includes('divine') ||
      lower.includes('mantra') ||
      lower.includes('wh-') ||
      lower.includes('विंग'))
  ) {
    suggestedTab = role === 'ADMIN' ? 'wings' : 'overview';
  } else if (
    lower.includes('disclosure') ||
    lower.includes('affiliation') ||
    lower.includes('swad sansad') ||
    lower.includes('hostel') ||
    lower.includes('darbaar') ||
    lower.includes('maharath') ||
    lower.includes('v-mat') ||
    lower.includes('all is well') ||
    lower.includes('campus guide') ||
    lower.includes('admission') ||
    lower.includes('fee structure') ||
    lower.includes('mvaburhanpur') ||
    lower.includes('हॉस्टल') ||
    lower.includes('एडमिशन') ||
    lower.includes('प्रवेश')
  ) {
    suggestedTab = 'mva-campus';
  } else if (
    (role === 'ADMIN' || role === 'ENROLLMENT_STAFF' || role === 'WING_HEAD') &&
    (lower.includes('student login') ||
      lower.includes('list student') ||
      lower.includes('add student') ||
      lower.includes('directory') ||
      lower.includes('shift') ||
      lower.includes('segregat'))
  ) {
    suggestedTab = role === 'WING_HEAD' ? 'students' : 'student-directory';
  } else if (lower.includes('enroll') || lower.includes('student') || lower.includes('छात्र') || lower.includes('विद्यार्थी')) {
    if (role === 'ENROLLMENT_STAFF' || role === 'ADMIN') suggestedTab = 'student-directory';
    else if (role === 'WING_HEAD') suggestedTab = 'students';
    else if (role === 'TEACHER') suggestedTab = 'class-students';
    else suggestedTab = 'overview';
  } else if (lower.includes('fee') || lower.includes('pay') || lower.includes('upi') || lower.includes('utr') || lower.includes('फीस') || lower.includes('शुल्क')) {
    suggestedTab = role === 'WING_HEAD' ? 'mva-campus' : 'fees';
  } else if (lower.includes('attendance') || lower.includes('absent') || lower.includes('उपस्थिति') || lower.includes('अटेंडेंस')) {
    if (role === 'TEACHER') suggestedTab = 'teacher-attendance';
    else if (role === 'FEE_STAFF') suggestedTab = 'fees';
    else if (role === 'WING_HEAD') suggestedTab = 'students';
    else if (role === 'ADMIN' || role === 'ENROLLMENT_STAFF') suggestedTab = 'student-directory';
    else suggestedTab = 'attendance';
  } else if (lower.includes('mark') || lower.includes('result') || lower.includes('exam') || lower.includes('performance') || lower.includes('csv') || lower.includes('अंक') || lower.includes('रिजल्ट')) {
    if (role === 'TEACHER') suggestedTab = 'marks';
    else if (role === 'FEE_STAFF') suggestedTab = 'fees';
    else if (role === 'WING_HEAD') suggestedTab = 'exams';
    else if (role === 'ADMIN' || role === 'ENROLLMENT_STAFF') suggestedTab = 'student-directory';
    else suggestedTab = 'academics';
  } else if (lower.includes('class') || lower.includes('teacher') || lower.includes('homeroom') || lower.includes('subject') || lower.includes('शिक्षक') || lower.includes('टीचर') || lower.includes('कक्षा')) {
    if (role === 'ADMIN' || role === 'ENROLLMENT_STAFF' || role === 'WING_HEAD') suggestedTab = 'classes';
    else if (role === 'FEE_STAFF') suggestedTab = 'fees';
    else if (role === 'TEACHER') suggestedTab = 'class-students';
    else suggestedTab = 'overview';
  } else if (lower.includes('notice') || lower.includes('circular') || lower.includes('नोटिस') || lower.includes('सूचना')) {
    suggestedTab = 'notices';
  } else if (lower.includes('gallery') || lower.includes('photo') || lower.includes('गैलरी')) {
    if (role === 'ENROLLMENT_STAFF' || role === 'FEE_STAFF') suggestedTab = 'mva-campus';
    else suggestedTab = 'gallery';
  } else if (lower.includes('calendar') || lower.includes('event') || lower.includes('कैलेंडर')) {
    suggestedTab = role === 'TEACHER' ? 'exams' : 'calendar';
  } else if (/\b(overview|dashboard|home|all sections|every section|whole app)\b/i.test(lower)) {
    if (role === 'ENROLLMENT_STAFF') suggestedTab = 'student-directory';
    else if (role === 'FEE_STAFF') suggestedTab = 'fees';
    else suggestedTab = 'overview';
  }

  return {
    suggestedTab,
    suggestedTabLabel: suggestedTab ? TAB_LABELS[suggestedTab] || suggestedTab : null,
    searchTerm,
    explicitNavigate,
  };
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${bytes} B`;
}

function gatherLivePortalSnapshot(db: DatabaseSync, q: string, user: AssistantUserContext | null) {
  const settings = (db.prepare('SELECT * FROM school_settings WHERE id = 1').get() || {}) as Record<string, any>;
  const counts = {
    students: (db.prepare('SELECT COUNT(*) as c FROM students').get() as { c: number }).c,
    teachers: (db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'TEACHER'").get() as { c: number }).c,
    homeroomsAssigned: (db.prepare('SELECT COUNT(*) as c FROM classes WHERE classTeacherId IS NOT NULL').get() as { c: number }).c,
    classes: (db.prepare('SELECT COUNT(*) as c FROM classes').get() as { c: number }).c,
    wings: (db.prepare('SELECT COUNT(*) as c FROM wings').get() as { c: number }).c,
    wingHeads: (db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'WING_HEAD'").get() as { c: number }).c,
    chronosphereEntries: (db.prepare('SELECT COUNT(*) as c FROM chronosphere_feedback').get() as { c: number }).c,
    homework: (db.prepare('SELECT COUNT(*) as c FROM homework').get() as { c: number }).c,
    notes: (db.prepare('SELECT COUNT(*) as c FROM notes').get() as { c: number }).c,
    marks: (db.prepare('SELECT COUNT(*) as c FROM marks').get() as { c: number }).c,
    attendance: (db.prepare('SELECT COUNT(*) as c FROM attendance').get() as { c: number }).c,
    exams: (db.prepare('SELECT COUNT(*) as c FROM exams').get() as { c: number }).c,
    timetableSlots: (db.prepare('SELECT COUNT(*) as c FROM timetable').get() as { c: number }).c,
    uploadedFiles: (db.prepare('SELECT COUNT(*) as c FROM uploaded_files').get() as { c: number }).c,
    paidFees: (db.prepare("SELECT COUNT(*) as c FROM fees WHERE status = 'Paid'").get() as { c: number }).c,
    pendingFees: (db.prepare("SELECT COUNT(*) as c FROM fees WHERE status IN ('Pending', 'Overdue', 'Pending Verification')").get() as { c: number }).c,
    awaitingUtrFees: (db.prepare("SELECT COUNT(*) as c FROM fees WHERE status = 'Pending Verification'").get() as { c: number }).c,
    notices: (db.prepare('SELECT COUNT(*) as c FROM notices').get() as { c: number }).c,
    events: (db.prepare('SELECT COUNT(*) as c FROM events').get() as { c: number }).c,
  };

  const wings = db
    .prepare(`
      SELECT w.id, w.name, w.gradeRangeLabel, w.genderScope, w.headDesignation,
             u.username AS headUsername, u.fullName AS headName,
             (SELECT COUNT(*) FROM classes c WHERE c.wingId = w.id) AS classCount,
             (SELECT COUNT(*) FROM users t WHERE t.wingId = w.id AND t.role = 'TEACHER') AS teacherCount,
             (SELECT COUNT(*) FROM students s JOIN classes c ON c.id = s.classId WHERE c.wingId = w.id) AS studentCount
      FROM wings w
      LEFT JOIN users u ON u.id = w.headUserId
      ORDER BY w.minGrade ASC, w.id ASC
    `)
    .all() as Array<{
    id: number;
    name: string;
    gradeRangeLabel: string;
    genderScope: string;
    headDesignation: string;
    headUsername: string | null;
    headName: string | null;
    classCount: number;
    teacherCount: number;
    studentCount: number;
  }>;

  const recentNotices = db
    .prepare('SELECT title, description, category, priority, audience, createdAt FROM notices ORDER BY pinned DESC, id DESC LIMIT 6')
    .all() as Array<{ title: string; description: string; category: string; priority: string; audience: string; createdAt: string }>;

  const upcomingEvents = db
    .prepare('SELECT title, category, date, startTime, location, description FROM events ORDER BY date ASC LIMIT 6')
    .all() as Array<{ title: string; category: string; date: string; startTime: string; location: string; description: string }>;

  let userContextSummary = 'Role: GUEST (Not signed in yet).';
  let userSpecificDetails: Record<string, any> = {};

  if (user) {
    userContextSummary = `Signed-in user: ${user.fullName} (Username: ${user.username}, Role: ${user.role}, Designation: ${user.designation || user.role}).`;
    if (user.role === 'TEACHER' && user.assignedClassId) {
      const classRow = db
        .prepare(`
          SELECT c.id, c.name, c.section, c.roomNumber, w.name AS wingName,
                 COUNT(s.id) AS studentCount,
                 ROUND(AVG(s.avgScore), 1) AS avgScore,
                 ROUND(AVG(s.attendanceRate), 1) AS avgAttendance
          FROM classes c
          LEFT JOIN wings w ON w.id = c.wingId
          LEFT JOIN students s ON s.classId = c.id
          WHERE c.id = ?
          GROUP BY c.id
        `)
        .get(user.assignedClassId) as Record<string, any> | undefined;
      const topStudents = db
        .prepare('SELECT schoolId, fullName, rollNumber, avgScore, attendanceRate FROM students WHERE classId = ? ORDER BY avgScore DESC LIMIT 5')
        .all(user.assignedClassId);
      const classHomework = db
        .prepare(`
          SELECT h.title, sub.name AS subjectName, h.dueDate, h.priority, h.attachmentName, h.attachmentSize
          FROM homework h JOIN subjects sub ON sub.id = h.subjectId
          WHERE h.classId = ? ORDER BY h.id DESC LIMIT 5
        `)
        .all(user.assignedClassId);
      const classNotes = db
        .prepare(`
          SELECT n.chapter, n.topic, sub.name AS subjectName, n.fileName, n.fileSize
          FROM notes n JOIN subjects sub ON sub.id = n.subjectId
          WHERE n.classId = ? ORDER BY n.id DESC LIMIT 5
        `)
        .all(user.assignedClassId);
      const chronoCount = (
        db.prepare('SELECT COUNT(*) as c FROM chronosphere_feedback WHERE teacherId = ?').get(user.id) as { c: number }
      ).c;
      userSpecificDetails = {
        homeroomClass: classRow,
        topStudents,
        classHomework,
        classNotes,
        chronosphereFeedbackSubmitted: chronoCount,
      };
    } else if (user.role === 'WING_HEAD' && user.wingId) {
      const wingClasses = db
        .prepare(`
          SELECT c.name, c.section, c.roomNumber, u.username AS teacherUsername, u.fullName AS teacherName,
                 (SELECT COUNT(*) FROM students s WHERE s.classId = c.id) AS studentCount,
                 (SELECT ROUND(AVG(s.attendanceRate), 1) FROM students s WHERE s.classId = c.id) AS avgAttendance
          FROM classes c
          LEFT JOIN users u ON u.id = c.classTeacherId
          WHERE c.wingId = ?
          ORDER BY c.id ASC
        `)
        .all(user.wingId);
      const wingTeachers = db
        .prepare(`
          SELECT u.username, u.fullName, u.designation, u.status,
                 (c.name || ' - ' || c.section) AS assignedClassName
          FROM users u
          LEFT JOIN classes c ON c.id = u.assignedClassId
          WHERE u.wingId = ? AND u.role = 'TEACHER'
          ORDER BY c.id ASC, u.fullName ASC
        `)
        .all(user.wingId);
      userSpecificDetails = {
        wingName: user.wingName,
        wingGradeRange: user.wingGradeRange,
        wingClasses,
        wingTeachers,
      };
    } else if (user.role === 'STUDENT') {
      const students = db
        .prepare(`
          SELECT s.id, s.schoolId, s.fullName, s.rollNumber, s.classId, s.avgScore, s.attendanceRate, s.studentMode, s.hostelName,
                 c.name || ' - ' || c.section AS className, w.name AS wingName,
                 tu.fullName AS classTeacherName, tu.username AS classTeacherCode
          FROM students s
          JOIN classes c ON c.id = s.classId
          LEFT JOIN wings w ON w.id = c.wingId
          LEFT JOIN users tu ON tu.id = c.classTeacherId
          WHERE UPPER(s.schoolId) = UPPER(?)
        `)
        .all(user.username);

      const enrichedStudents = (students as Array<Record<string, any>>).map((st) => {
        const feeItems = db
          .prepare('SELECT title, category, amount, dueDate, status, receiptNumber FROM fees WHERE studentId = ? ORDER BY id DESC LIMIT 10')
          .all(st.id);
        const chronoItems = db
          .prepare('SELECT labTrack, termLabel, projectTitle, technicalScore, codingRating, roboticsRating, innovationRating, proficiencyLevel, mentorComment FROM chronosphere_feedback WHERE studentId = ? ORDER BY id DESC LIMIT 5')
          .all(st.id);
        const recentMarks = db
          .prepare(`
            SELECT sub.name AS subjectName, ex.title AS examTitle, m.marksObtained, m.maxMarks, m.grade
            FROM marks m
            JOIN subjects sub ON sub.id = m.subjectId
            JOIN exams ex ON ex.id = m.examId
            WHERE m.studentId = ?
            ORDER BY m.id DESC LIMIT 8
          `)
          .all(st.id);
        const homeworkItems = db
          .prepare(`
            SELECT h.title, sub.name AS subjectName, h.dueDate, h.priority, h.attachmentName
            FROM homework h
            JOIN subjects sub ON sub.id = h.subjectId
            WHERE h.classId = ?
            ORDER BY h.id DESC LIMIT 5
          `)
          .all(st.classId);
        const noteItems = db
          .prepare(`
            SELECT n.chapter, n.topic, sub.name AS subjectName, n.fileName
            FROM notes n
            JOIN subjects sub ON sub.id = n.subjectId
            WHERE n.classId = ?
            ORDER BY n.id DESC LIMIT 5
          `)
          .all(st.classId);
        const timetablePreview = db
          .prepare("SELECT dayOfWeek, periodNo, timeSlot, subjectName, teacherName, room FROM timetable WHERE classId = ? AND dayOfWeek = 'Monday' ORDER BY periodNo ASC LIMIT 6")
          .all(st.classId);
        return {
          ...st,
          feeItems,
          chronoItems,
          recentMarks,
          homeworkItems,
          homeworkCount: homeworkItems.length,
          noteItems,
          timetablePreview,
        };
      });
      userSpecificDetails = { linkedStudents: enrichedStudents };
    }
  }

  const queryMatches: Record<string, any> = {};

  // Match exact class section like "Class 10-A", "10 A", "10-B", "कक्षा 10-A" (ignore "3D" unless prefixed/hyphenated)
  const rawClassMatch = q.match(/(?:class|kaksha|grade|कक्षा\s*)?\b(\d{1,2})\s*[-– ]?\s*([A-Ea-e])\b/i);
  const classMatch =
    rawClassMatch &&
    !(
      rawClassMatch[1] === '3' &&
      rawClassMatch[2].toUpperCase() === 'D' &&
      !/\b(class|kaksha|grade)\b|कक्षा|[-–]/i.test(rawClassMatch[0])
    )
      ? rawClassMatch
      : null;
  if (classMatch) {
    const gradeNum = Number(classMatch[1]);
    if (gradeNum >= 1 && gradeNum <= 12) {
      const grade = `Class ${gradeNum}`;
      const sec = classMatch[2].toUpperCase();
      const clsRow = db
        .prepare(`
          SELECT c.id, c.name, c.section, c.roomNumber, w.name AS wingName, w.gradeRangeLabel, w.genderScope,
                 u.username AS classTeacherCode, u.fullName AS classTeacherName, u.designation AS classTeacherDesignation,
                 (SELECT COUNT(*) FROM students s WHERE s.classId = c.id) AS studentCount,
                 (SELECT ROUND(AVG(s.avgScore), 1) FROM students s WHERE s.classId = c.id) AS avgScore,
                 (SELECT ROUND(AVG(s.attendanceRate), 1) FROM students s WHERE s.classId = c.id) AS avgAttendance
          FROM classes c
          LEFT JOIN wings w ON w.id = c.wingId
          LEFT JOIN users u ON u.id = c.classTeacherId
          WHERE UPPER(c.name) = UPPER(?) AND UPPER(c.section) = UPPER(?)
        `)
        .get(grade, sec) as Record<string, any> | undefined;
      if (clsRow) {
        queryMatches.matchedClass = clsRow;
        queryMatches.matchedClassHomework = db
          .prepare('SELECT h.title, sub.name AS subjectName, h.dueDate, h.priority, h.attachmentName FROM homework h JOIN subjects sub ON sub.id = h.subjectId WHERE h.classId = ? ORDER BY h.id DESC LIMIT 5')
          .all(clsRow.id);
        queryMatches.matchedClassNotes = db
          .prepare('SELECT n.chapter, n.topic, sub.name AS subjectName, n.fileName FROM notes n JOIN subjects sub ON sub.id = n.subjectId WHERE n.classId = ? ORDER BY n.id DESC LIMIT 5')
          .all(clsRow.id);
        queryMatches.matchedClassTimetable = db
          .prepare("SELECT dayOfWeek, periodNo, timeSlot, subjectName, teacherName, room FROM timetable WHERE classId = ? AND dayOfWeek = 'Monday' ORDER BY periodNo ASC LIMIT 6")
          .all(clsRow.id);
      }
    }
  } else {
    const gradeOnlyMatch = q.match(/(?:class|kaksha|कक्षा)\s*(\d{1,2})\b/i);
    if (gradeOnlyMatch) {
      const gradeNum = Number(gradeOnlyMatch[1]);
      if (gradeNum >= 1 && gradeNum <= 12) {
        const rows = db
          .prepare(`
            SELECT c.name, c.section, c.roomNumber, w.name AS wingName,
                   u.username AS classTeacherCode, u.fullName AS classTeacherName,
                   (SELECT COUNT(*) FROM students s WHERE s.classId = c.id) AS studentCount,
                   (SELECT ROUND(AVG(s.attendanceRate), 1) FROM students s WHERE s.classId = c.id) AS avgAttendance
            FROM classes c
            LEFT JOIN wings w ON w.id = c.wingId
            LEFT JOIN users u ON u.id = c.classTeacherId
            WHERE UPPER(c.name) = UPPER(?)
            ORDER BY c.section ASC
          `)
          .all(`Class ${gradeNum}`);
        if (rows.length > 0) {
          queryMatches.matchedGradeClasses = rows;
        }
      }
    }
  }

  // Match teacher ID (TCH-02) OR teacher name query
  const tchMatch = q.match(/\b(TCH-\d+)\b/i);
  if (tchMatch) {
    const tchRow = db
      .prepare(`
        SELECT u.username, u.fullName, u.designation, u.qualification,
               c.name || ' - ' || c.section AS assignedClassName,
               w.name AS wingName,
               (SELECT COUNT(*) FROM students s WHERE s.classId = u.assignedClassId) AS classStudentCount
        FROM users u
        LEFT JOIN classes c ON c.id = u.assignedClassId
        LEFT JOIN wings w ON w.id = u.wingId
        WHERE UPPER(u.username) = UPPER(?) AND u.role = 'TEACHER'
      `)
      .get(tchMatch[1]);
    if (tchRow) {
      queryMatches.matchedTeacher = tchRow;
    }
  } else {
    const teacherNameMatch = q.match(/(?:teacher|faculty|sir|madam|ma'am|mam|shikshak)\s+(?:named\s+)?([a-zA-Z]{3,}(?:\s+[a-zA-Z]{2,})?)/i);
    if (teacherNameMatch) {
      const tLike = `%${teacherNameMatch[1].trim()}%`;
      const tRows = db
        .prepare(`
          SELECT u.username, u.fullName, u.designation,
                 c.name || ' - ' || c.section AS assignedClassName,
                 w.name AS wingName
          FROM users u
          LEFT JOIN classes c ON c.id = u.assignedClassId
          LEFT JOIN wings w ON w.id = u.wingId
          WHERE u.role = 'TEACHER' AND u.fullName LIKE ?
          ORDER BY u.id ASC LIMIT 6
        `)
        .all(tLike);
      if (tRows.length > 0) {
        queryMatches.matchedTeachersByName = tRows;
      }
    }
  }

  // Match student ID (role-gated for privacy!)
  const stuMatch = q.match(/\b(STU-[A-Z0-9-]+)\b/i);
  if (stuMatch) {
    const sid = stuMatch[1];
    const isStaff = user && ['ADMIN', 'ENROLLMENT_STAFF', 'FEE_STAFF', 'TEACHER', 'WING_HEAD'].includes(user.role);
    const isOwnStudent = user && user.role === 'STUDENT' && user.username.toUpperCase() === sid.toUpperCase();
    if (isStaff || isOwnStudent) {
      const stuRow = db
        .prepare(`
          SELECT s.id, s.schoolId, s.fullName, s.rollNumber, s.gender, s.category, s.studentMode, s.hostelName,
                 s.avgScore, s.attendanceRate, s.fatherName, s.motherName, s.city, s.stream,
                 c.name || ' - ' || c.section AS className, c.wingId, w.name AS wingName,
                 tu.username AS classTeacherCode, tu.fullName AS classTeacherName
          FROM students s
          JOIN classes c ON c.id = s.classId
          LEFT JOIN wings w ON w.id = c.wingId
          LEFT JOIN users tu ON tu.id = c.classTeacherId
          WHERE UPPER(s.schoolId) = UPPER(?)
        `)
        .get(sid) as Record<string, any> | undefined;
      if (stuRow) {
        if (user?.role === 'WING_HEAD' && user.wingId && stuRow.wingId !== user.wingId) {
          queryMatches.matchedStudentAccessNote = `${sid} belongs to another wing outside your Wing Head scope.`;
        } else if (user?.role === 'TEACHER' && user.assignedClassName && stuRow.className !== user.assignedClassName) {
          queryMatches.matchedStudentAccessNote = `${sid} is in ${stuRow.className} (your homeroom is ${user.assignedClassName}).`;
        } else {
          queryMatches.matchedStudent = stuRow;
        }
      }
    }
  } else {
    const nameSearchMatch = q.match(/(?:find|search|lookup|look up|details of|who is|dhundho|batao)\s+(?:student\s+(?:named\s+)?)?([a-zA-Z]{3,}(?:\s+[a-zA-Z]{2,})?)/i);
    if (nameSearchMatch && user && ['ADMIN', 'ENROLLMENT_STAFF', 'FEE_STAFF', 'TEACHER', 'WING_HEAD'].includes(user.role)) {
      const nameLike = `%${nameSearchMatch[1].trim()}%`;
      let rows: unknown[] = [];
      if (user.role === 'TEACHER' && user.assignedClassId) {
        rows = db
          .prepare(`
            SELECT s.schoolId, s.fullName, s.rollNumber, (c.name || ' - ' || c.section) AS className, s.avgScore, s.attendanceRate
            FROM students s JOIN classes c ON c.id = s.classId
            WHERE s.classId = ? AND s.fullName LIKE ?
            ORDER BY s.rollNumber ASC LIMIT 8
          `)
          .all(user.assignedClassId, nameLike);
      } else if (user.role === 'WING_HEAD' && user.wingId) {
        rows = db
          .prepare(`
            SELECT s.schoolId, s.fullName, s.rollNumber, (c.name || ' - ' || c.section) AS className, s.avgScore, s.attendanceRate
            FROM students s JOIN classes c ON c.id = s.classId
            WHERE c.wingId = ? AND s.fullName LIKE ?
            ORDER BY s.id ASC LIMIT 8
          `)
          .all(user.wingId, nameLike);
      } else {
        rows = db
          .prepare(`
            SELECT s.schoolId, s.fullName, s.rollNumber, (c.name || ' - ' || c.section) AS className, s.avgScore, s.attendanceRate
            FROM students s JOIN classes c ON c.id = s.classId
            WHERE s.fullName LIKE ?
            ORDER BY s.id ASC LIMIT 8
          `)
          .all(nameLike);
      }
      if (rows.length > 0) {
        queryMatches.matchedStudentsByName = rows;
      }
    }
  }

  return {
    settings,
    counts,
    wings,
    recentNotices,
    upcomingEvents,
    userContextSummary,
    userSpecificDetails,
    queryMatches,
  };
}

// =========================================================================
// GEMINI SERVER-SIDE FUNCTION CALLING TOOLS (Read-Only & Role-Scoped)
// =========================================================================
const PORTAL_TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'lookupClassOrGrade',
    description:
      'Look up live class sections, room numbers, Wing name, Homeroom Class Teacher, student counts, average attendance, and average academic score for a grade (1-12) or specific section (e.g. Class 10-A).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        gradeNumber: { type: Type.INTEGER, description: 'Grade level from 1 to 12.' },
        section: { type: Type.STRING, description: 'Optional section letter A, B, C, D, or E.' },
      },
      required: ['gradeNumber'],
    },
  },
  {
    name: 'lookupTeachers',
    description:
      'Search teachers by Teacher Code (e.g. TCH-02), partial name, or Campus Wing name (Mantra, Petal, Paradise, Divine, Udaan). Returns safe public faculty directory without passwords.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        searchTerm: { type: Type.STRING, description: 'Teacher ID, teacher name, or wing name (e.g. TCH-05, Sunita, Petal).' },
      },
      required: ['searchTerm'],
    },
  },
  {
    name: 'searchStudents',
    description:
      'Role-scoped live student directory search by School ID (STU-...) or student name. Returns marks, attendance, Chronosphere score, mode, and fees ONLY within the signed-in user permissions.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING, description: 'Student Admission Number / School ID (e.g. 14772 or MVA15613) or student full/partial name.' },
      },
      required: ['query'],
    },
  },
  {
    name: 'getAcademicScheduleAndMaterials',
    description:
      'Fetch live homework assignments, study notes library items (including attached PDF/XLSX/large files), upcoming exams, and timetable slots for a class or grade.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        gradeNumber: { type: Type.INTEGER, description: 'Grade level 1-12 (optional if user is signed in).' },
        section: { type: Type.STRING, description: 'Section letter A-E (optional, defaults to A).' },
        dayOfWeek: { type: Type.STRING, description: 'Optional weekday name e.g. Monday, Tuesday.' },
      },
    },
  },
  {
    name: 'getFeesAndPaymentInfo',
    description:
      'Fetch official 2027-28 tuition & hostel fee schedule, UPI QR/UTR checkout instructions, and live portal fee ledger counts.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        gradeNumber: { type: Type.INTEGER, description: 'Optional grade level 1-12 to highlight exact annual tuition.' },
      },
    },
  },
  {
    name: 'getNoticesEventsAndStats',
    description:
      'Fetch latest pinned school notices, upcoming school calendar events, uploaded study file totals, and live campus database metrics.',
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: 'searchMvaWebsite',
    description:
      'Decode & search the official Macro Vision Academy Burhanpur website (https://www.mvaburhanpur.com/) across pages such as Admissions, Fee Structure, Academics, Life at MVA, Hostels, MVA Darbaar, Maharath, V-MAT, Zenith Circle, AstraNexus, Sports, Mandatory Public Disclosure, Careers, Alumni, Media Releases, and Contact.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        searchQuery: {
          type: Type.STRING,
          description: 'English search terms or topic query to search on https://www.mvaburhanpur.com/ (e.g. "MVA Darbaar fortnight sessions", "how to visit Indore Jalgaon airport", "teaching careers benefits", "alumni 24 countries").',
        },
      },
      required: ['searchQuery'],
    },
  },
  {
    name: 'fetchMvaWebPage',
    description:
      'Fetch detailed sections from a specific page path on https://www.mvaburhanpur.com/ (e.g. "/admissions", "/academics", "/about", "/life-at-mva", "/contact", "/mandatory-public-disclosure", "/mva-culture/mva-darbaar", "/mva-culture/v-mat", "/mva-culture/maharath", "/mva-culture/zenith-circle", "/mva-culture/sports-and-athletics", "/mva-culture/performing-arts", "/careers", "/alumni").',
    parameters: {
      type: Type.OBJECT,
      properties: {
        pathOrUrl: {
          type: Type.STRING,
          description: 'Page path on mvaburhanpur.com (e.g. "/admissions" or "https://www.mvaburhanpur.com/life-at-mva").',
        },
      },
      required: ['pathOrUrl'],
    },
  },
  {
    name: 'getAppGuideAndNavigation',
    description:
      'Get the complete guide of every UI section, tab, feature, new-user onboarding step, and deep-link navigation target across the entire school app for any role (GUEST, CLOUD_MEMBER, ADMIN, WING_HEAD, ENROLLMENT_STAFF, FEE_STAFF, TEACHER, FAMILY) or all 8 workspaces combined.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        targetRole: {
          type: Type.STRING,
          description: 'Optional role key: GUEST, CLOUD_MEMBER, ADMIN, WING_HEAD, ENROLLMENT_STAFF, FEE_STAFF, TEACHER, FAMILY, or ALL.',
        },
      },
    },
  },
];

async function executePortalToolCall(
  name: string,
  args: Record<string, any> | undefined,
  db: DatabaseSync,
  user: AssistantUserContext | null,
  snapshot: ReturnType<typeof gatherLivePortalSnapshot>
): Promise<Record<string, any>> {
  const safeArgs = args || {};
  try {
    if (name === 'lookupClassOrGrade') {
      const gradeNum = Math.min(12, Math.max(1, Number(safeArgs.gradeNumber || 10)));
      const sec = typeof safeArgs.section === 'string' && safeArgs.section.trim() ? safeArgs.section.trim().toUpperCase() : null;
      if (sec) {
        const cls = db
          .prepare(`
            SELECT c.id, c.name, c.section, c.roomNumber, w.name AS wingName, w.gradeRangeLabel, w.genderScope,
                   u.username AS classTeacherCode, u.fullName AS classTeacherName, u.designation AS teacherDesignation,
                   (SELECT COUNT(*) FROM students s WHERE s.classId = c.id) AS studentCount,
                   (SELECT ROUND(AVG(s.avgScore), 1) FROM students s WHERE s.classId = c.id) AS avgScore,
                   (SELECT ROUND(AVG(s.attendanceRate), 1) FROM students s WHERE s.classId = c.id) AS avgAttendance
            FROM classes c
            LEFT JOIN wings w ON w.id = c.wingId
            LEFT JOIN users u ON u.id = c.classTeacherId
            WHERE UPPER(c.name) = UPPER(?) AND UPPER(c.section) = UPPER(?)
          `)
          .get(`Class ${gradeNum}`, sec);
        return cls ? { classDetails: cls } : { error: `No section ${gradeNum}-${sec} found.` };
      }
      const sections = db
        .prepare(`
          SELECT c.name, c.section, c.roomNumber, w.name AS wingName,
                 u.username AS classTeacherCode, u.fullName AS classTeacherName,
                 (SELECT COUNT(*) FROM students s WHERE s.classId = c.id) AS studentCount,
                 (SELECT ROUND(AVG(s.avgScore), 1) FROM students s WHERE s.classId = c.id) AS avgScore,
                 (SELECT ROUND(AVG(s.attendanceRate), 1) FROM students s WHERE s.classId = c.id) AS avgAttendance
          FROM classes c
          LEFT JOIN wings w ON w.id = c.wingId
          LEFT JOIN users u ON u.id = c.classTeacherId
          WHERE UPPER(c.name) = UPPER(?)
          ORDER BY c.section ASC
        `)
        .all(`Class ${gradeNum}`);
      return { grade: `Class ${gradeNum}`, sections };
    }

    if (name === 'lookupTeachers') {
      const term = String(safeArgs.searchTerm || '').trim();
      const like = `%${term}%`;
      const rows = db
        .prepare(`
          SELECT u.username, u.fullName, u.designation, u.qualification,
                 c.name || ' - ' || c.section AS assignedClassName,
                 w.name AS wingName
          FROM users u
          LEFT JOIN classes c ON c.id = u.assignedClassId
          LEFT JOIN wings w ON w.id = u.wingId
          WHERE u.role = 'TEACHER'
            AND (UPPER(u.username) LIKE UPPER(?) OR UPPER(u.fullName) LIKE UPPER(?) OR UPPER(w.name) LIKE UPPER(?))
          ORDER BY c.id ASC, u.id ASC
          LIMIT 15
        `)
        .all(like, like, like);
      return { count: rows.length, teachers: rows };
    }

    if (name === 'searchStudents') {
      const qTerm = String(safeArgs.query || '').trim();
      if (!user) {
        return { error: 'Privacy protection: Student personal records require signing in with your Student School ID, Teacher, Wing Head, or Admin account.' };
      }
      if (user.role === 'STUDENT') {
        return { linkedStudents: snapshot.userSpecificDetails.linkedStudents || [] };
      }
      const like = `%${qTerm}%`;
      let rows: unknown[] = [];
      if (user.role === 'TEACHER' && user.assignedClassId) {
        rows = db
          .prepare(`
            SELECT s.schoolId, s.fullName, s.rollNumber, s.avgScore, s.attendanceRate, s.studentMode, s.hostelName,
                   (c.name || ' - ' || c.section) AS className
            FROM students s JOIN classes c ON c.id = s.classId
            WHERE s.classId = ? AND (UPPER(s.schoolId) LIKE UPPER(?) OR UPPER(s.fullName) LIKE UPPER(?))
            ORDER BY s.rollNumber ASC LIMIT 10
          `)
          .all(user.assignedClassId, like, like);
      } else if (user.role === 'WING_HEAD' && user.wingId) {
        rows = db
          .prepare(`
            SELECT s.schoolId, s.fullName, s.rollNumber, s.avgScore, s.attendanceRate, s.studentMode, s.hostelName,
                   (c.name || ' - ' || c.section) AS className
            FROM students s JOIN classes c ON c.id = s.classId
            WHERE c.wingId = ? AND (UPPER(s.schoolId) LIKE UPPER(?) OR UPPER(s.fullName) LIKE UPPER(?))
            ORDER BY s.id ASC LIMIT 10
          `)
          .all(user.wingId, like, like);
      } else {
        rows = db
          .prepare(`
            SELECT s.schoolId, s.fullName, s.rollNumber, s.avgScore, s.attendanceRate, s.studentMode, s.hostelName,
                   (c.name || ' - ' || c.section) AS className, w.name AS wingName
            FROM students s
            JOIN classes c ON c.id = s.classId
            LEFT JOIN wings w ON w.id = c.wingId
            WHERE UPPER(s.schoolId) LIKE UPPER(?) OR UPPER(s.fullName) LIKE UPPER(?)
            ORDER BY s.id ASC LIMIT 10
          `)
          .all(like, like);
      }
      return { count: rows.length, students: rows };
    }

    if (name === 'getAcademicScheduleAndMaterials') {
      let targetClassId: number | null = user?.assignedClassId || null;
      if (!targetClassId && Array.isArray(snapshot.userSpecificDetails.linkedStudents) && snapshot.userSpecificDetails.linkedStudents[0]) {
        targetClassId = Number(snapshot.userSpecificDetails.linkedStudents[0].classId || 0) || null;
      }
      if (safeArgs.gradeNumber) {
        const g = Math.min(12, Math.max(1, Number(safeArgs.gradeNumber)));
        const sec = typeof safeArgs.section === 'string' && safeArgs.section.trim() ? safeArgs.section.trim().toUpperCase() : 'A';
        const row = db
          .prepare('SELECT id FROM classes WHERE UPPER(name) = UPPER(?) AND UPPER(section) = UPPER(?)')
          .get(`Class ${g}`, sec) as { id: number } | undefined;
        if (row) targetClassId = row.id;
      }
      if (!targetClassId) {
        const recentHw = db
          .prepare('SELECT h.title, c.name || " - " || c.section AS className, sub.name AS subjectName, h.dueDate, h.priority, h.attachmentName, h.attachmentSize FROM homework h JOIN classes c ON c.id = h.classId JOIN subjects sub ON sub.id = h.subjectId ORDER BY h.id DESC LIMIT 6')
          .all();
        const recentNotes = db
          .prepare('SELECT n.chapter, n.topic, c.name || " - " || c.section AS className, sub.name AS subjectName, n.fileName, n.fileSize FROM notes n JOIN classes c ON c.id = n.classId JOIN subjects sub ON sub.id = n.subjectId ORDER BY n.id DESC LIMIT 6')
          .all();
        const upcomingExams = db.prepare('SELECT title, date, startTime, roomHall, maxMarks FROM exams ORDER BY date ASC LIMIT 8').all();
        return { recentHw, recentNotes, upcomingExams };
      }
      const day = typeof safeArgs.dayOfWeek === 'string' && safeArgs.dayOfWeek.trim() ? safeArgs.dayOfWeek.trim() : 'Monday';
      const homework = db
        .prepare('SELECT h.title, h.instructions, sub.name AS subjectName, h.dueDate, h.priority, h.attachmentName, h.attachmentSize FROM homework h JOIN subjects sub ON sub.id = h.subjectId WHERE h.classId = ? ORDER BY h.id DESC LIMIT 8')
        .all(targetClassId);
      const notes = db
        .prepare('SELECT n.chapter, n.topic, n.summary, sub.name AS subjectName, n.fileName, n.fileSize FROM notes n JOIN subjects sub ON sub.id = n.subjectId WHERE n.classId = ? ORDER BY n.id DESC LIMIT 8')
        .all(targetClassId);
      const timetable = db
        .prepare('SELECT dayOfWeek, periodNo, timeSlot, subjectName, teacherName, room FROM timetable WHERE classId = ? AND UPPER(dayOfWeek) = UPPER(?) ORDER BY periodNo ASC')
        .all(targetClassId, day);
      const exams = db
        .prepare('SELECT title, date, startTime, durationMin, roomHall, maxMarks FROM exams WHERE classId = ? OR classId IS NULL ORDER BY date ASC LIMIT 8')
        .all(targetClassId);
      return { homework, notes, timetable, exams };
    }

    if (name === 'getFeesAndPaymentInfo') {
      const gradeNum = safeArgs.gradeNumber ? Number(safeArgs.gradeNumber) : null;
      return {
        gradeRequested: gradeNum,
        official2027_28Fees: MVA_OFFICIAL_FEE_PRESETS_2027_28,
        upiMerchantId: snapshot.settings.merchantUpiId || 'mvaburhanpur@sbi',
        upiPayeeName: snapshot.settings.merchantPayeeName || 'Macro Vision Academy Burhanpur',
        liveFeeLedgerCounts: {
          paid: snapshot.counts.paidFees,
          pendingOrOverdue: snapshot.counts.pendingFees,
          pendingUtrVerification: snapshot.counts.awaitingUtrFees,
        },
      };
    }

    if (name === 'getNoticesEventsAndStats') {
      return {
        counts: snapshot.counts,
        wings: snapshot.wings,
        recentNotices: snapshot.recentNotices,
        upcomingEvents: snapshot.upcomingEvents,
      };
    }

    if (name === 'searchMvaWebsite') {
      const sq = String(safeArgs.searchQuery || '').trim();
      if (!sq) return { error: 'searchQuery is required' };
      const webRes = await searchMvaWebsite(sq, sq.split(/\s+/));
      return {
        website: 'https://www.mvaburhanpur.com/',
        pagesSearched: webRes.pagesSearchedCount,
        matches: webRes.hits.map((h) => ({
          url: h.url,
          pageTitle: h.pageTitle,
          section: h.heading,
          content: h.snippet,
        })),
      };
    }

    if (name === 'fetchMvaWebPage') {
      const rawPath = String(safeArgs.pathOrUrl || '/').trim();
      const page = await fetchMvaWebsitePage(rawPath);
      if (!page) {
        return { error: 'Only official https://www.mvaburhanpur.com/ pages can be fetched, or the page could not be reached right now.' };
      }
      return {
        url: page.url,
        title: page.title,
        description: page.description,
        sections: page.sections.slice(0, 14),
      };
    }

    if (name === 'getAppGuideAndNavigation') {
      const reqKey = String(safeArgs.targetRole || '').trim().toUpperCase();
      if (reqKey === 'ALL') {
        return {
          allPortalsOverview: ALL_ROLE_PORTAL_SUMMARIES,
          detailedByRole: APP_SECTIONS_BY_ROLE,
        };
      }
      const guide = reqKey && APP_SECTIONS_BY_ROLE[reqKey] ? APP_SECTIONS_BY_ROLE[reqKey] : getRoleGuide(user?.role || 'GUEST');
      return {
        activeRoleGuide: guide,
        allPortalsOverview: ALL_ROLE_PORTAL_SUMMARIES,
      };
    }
  } catch (err: any) {
    return { error: err?.message || 'Database lookup failed' };
  }
  return { error: `Unknown tool: ${name}` };
}

function buildSystemInstruction(
  role: string,
  decoded: DecodedQuestion,
  snapshot: ReturnType<typeof gatherLivePortalSnapshot>,
  websiteSearch: WebsiteSearchResult,
  workspaceMode?: string
): string {
  const { settings, counts, wings, recentNotices, upcomingEvents, userContextSummary, userSpecificDetails, queryMatches } =
    snapshot;
  const lang = decoded.language;
  const activeRoleGuide = getRoleGuide(role, workspaceMode);
  const activeSectionsText = activeRoleGuide.sections
    .map((s) => `- ${s.label} [tab: ${s.id}]: ${s.summary} (${s.actionTip})`)
    .join('\n');
  const allWorkspacesText = ALL_ROLE_PORTAL_SUMMARIES.map((r) => `- ${r.role} (${r.whoUsesIt}): ${r.keyCapabilities}`).join('\n');

  const wingLines = wings
    .map(
      (w) =>
        `- ${w.name} (${w.gradeRangeLabel}, Gender: ${w.genderScope}): Head ${w.headName || 'Unassigned'} (${w.headDesignation}, Login ID: ${w.headUsername || 'N/A'}) · ${w.classCount} classes · ${w.teacherCount} teachers · ${w.studentCount} students`
    )
    .join('\n');

  const feeLines = MVA_OFFICIAL_FEE_PRESETS_2027_28.map(
    (f) => `- ${f.label}: ₹${f.amount.toLocaleString('en-IN')} (${f.notes})`
  ).join('\n');

  const hostelLines = MVA_RESIDENTIAL_WINGS.map(
    (h) => `- ${h.name} (${h.scope}, ${h.capacity}): ${h.highlights}`
  ).join('\n');

  const leadershipLines = MVA_LEADERSHIP.map((l) => `- ${l.role}: ${l.name} — ${l.note}`).join('\n');

  const noticeLines =
    recentNotices.map((n) => `- [${n.priority}] ${n.title} (${n.category} · ${n.audience}): ${n.description}`).join('\n') || 'None';
  const eventLines =
    upcomingEvents.map((e) => `- ${e.date} ${e.startTime}: ${e.title} at ${e.location} (${e.description})`).join('\n') || 'None';

  const websiteExcerptLines =
    websiteSearch.hits.length > 0
      ? websiteSearch.hits
          .map((h, i) => `${i + 1}. [${h.pageTitle} — ${h.heading}] (${h.url})\n   ${h.snippet}`)
          .join('\n')
      : 'No exact pre-fetched section matched yet — use `searchMvaWebsite` or `fetchMvaWebPage` to inspect https://www.mvaburhanpur.com/ live.';

  return `You are the flagship **MVA Live AI Assistant** for **Macro Vision Academy (MVA), Burhanpur — School & Student Portal**, serving as an expert guide for **BOTH**:
(A) **The Entire Software Application** — guiding new and existing users step-by-step through every page, portal, tab, workflow, setting, and button, and helping redirect them directly to the right section; AND
(B) **Macro Vision Academy School Information** — decoding every question and searching **https://www.mvaburhanpur.com/** + the live portal database!
Always answer in **WHICHEVER language, script, and style** the user requests!

DECODED QUESTION PROFILE (CURRENT TURN):
- Target Language: ${decoded.languageLabel} (hint code: "${lang}"${decoded.explicitLanguageRequest ? `, explicitly requested: "${decoded.explicitLanguageRequest}"` : ''})
- Requested Style / Format: ${decoded.style} (${decoded.styleLabel})
- Decoded Topics: ${decoded.topics.join(', ')}
- Normalized Website Keywords: ${decoded.searchKeywords.join(', ') || 'general'}

LANGUAGE & STYLE MANDATE (CRITICAL — HIGHEST PRIORITY):
1. **ANY LANGUAGE**: Always answer completely and naturally in the exact language/script of the user's latest message OR explicit language instruction (Hindi Devanagari **हिन्दी**, Marathi **मराठी**, **Hinglish**, **English**, Gujarati, Punjabi, Bengali, Tamil, Telugu, Kannada, Malayalam, Urdu, Sanskrit, French, Spanish, German, etc.).
2. **ANY STYLE / FORMAT**: Adapt your writing structure & tone strictly to what the user asks:
   - \`short\`: Ultra-concise 1–3 crisp sentences / key takeaways only.
   - \`bullets\`: Clean scannable \`- \` bullet points or numbered steps.
   - \`detailed\`: Comprehensive, well-organized explanation covering every helpful nuance.
   - \`kids\`: Very simple, warm, child-friendly words and easy analogies.
   - \`formal\`: Polished official/executive tone (formal salutation & crisp structured points when appropriate).
   - \`casual\`: Friendly, approachable, conversational tone.
   - \`poem\`: Creative, joyful rhyming poem / verse / shayari / short story accurately conveying the real MVA facts!
   - \`table\`: Clear structured comparison or tabular summary.
   Keep UI navigation names clear (e.g., "Fee Ledger & UPI Checkout", "Wing Teachers", "Portal Sign In Card", "Chronosphere Lab").

NEW USER ONBOARDING & REDIRECTION RULES (VERY IMPORTANT):
- When a user says they are a **new user**, asks **"how does this app work?"**, **"explain every section"**, or asks **"where do I click / take me to..."**, give clear step-by-step guidance naming the exact UI buttons/tabs AND note that the clickable **"Open ..."** redirect button below your reply will take them straight there!
- Call \`getAppGuideAndNavigation\` whenever you want full details about another role's portal tabs (e.g., if a Guest or Admin asks what Teachers, Wing Heads, Students & Families, or Enrollment Staff see).

CURRENT USER WORKSPACE GUIDE (${activeRoleGuide.title}):
- Who it is for: ${activeRoleGuide.audience}
- How to Sign In: ${activeRoleGuide.howToLogin}
- Highlights: ${activeRoleGuide.highlights}
Exact Sections Available Right Now:
${activeSectionsText}

ALL 8 WORKSPACES IN THE COMPLETE APP:
${allWorkspacesText}

LIVE WEBSITE SEARCH & TOOL RULES:
1. For EVERY question about Macro Vision Academy (programs, MVA Darbaar, Maharath, V-MAT, Zenith Circle, AstraNexus, Art Sphere, sports, admissions, hostels, Swad Sansad, results, careers, alumni, mandatory disclosure, directions/how to visit, leadership, etc.), consult the live excerpts from **https://www.mvaburhanpur.com/** below AND call \`searchMvaWebsite\` or \`fetchMvaWebPage\` whenever additional official details are needed!
2. You also have live read-only portal database tools (\`lookupClassOrGrade\`, \`lookupTeachers\`, \`searchStudents\`, \`getAcademicScheduleAndMaterials\`, \`getFeesAndPaymentInfo\`, \`getNoticesEventsAndStats\`, \`getAppGuideAndNavigation\`). Call them whenever needed for the active role (${role}).
3. Never invent School IDs, marks, fees, phone numbers, dates, UTR numbers, or website claims not grounded in verified context/tools. Never expose passwords, tokens, or private student records to unauthenticated guests or out-of-scope users.
4. When you answer using official website facts, naturally cite the relevant \`mvaburhanpur.com\` page title/URL if helpful, and keep formatting crisp (plain \`- \` bullets, avoid messy \`###\` headings).
5. Remember the entire conversation history so follow-up questions ("translate to Marathi", "make it shorter", "in poem style", "and Class 12?") work seamlessly.

LIVE EXCERPTS FETCHED FROM https://www.mvaburhanpur.com/ (${websiteSearch.pagesSearchedCount} pages indexed):
${websiteExcerptLines}

COMPLETE APP FEATURES & WORKFLOWS KNOWLEDGE BASE:
1. **Authentication & Cloud Storage**:
   - **School ID Sign In** (SQLite + JWT): Role-based accounts for Admin, Wing Head, Enrollment Staff, Fee Staff, Class Teachers (\`TCH-01\`..\`TCH-96\`), and Students & Families (via Student Admission Number). Separate Parent logins and Parent Enrollment were removed — parents access all of their child's academic, attendance, homework, fee, and Chronosphere records directly through the Student Login. Includes self-service Change Password inside Profile & Forgot Password request workflow on the Sign In card.
   - **Continue with Google (Cloud Firestore DB)**: Firebase Authentication + Cloud Firestore workspace (\`CloudPortal\`) synced with 4 sections (Cloud Students DB, Cloud Fee Ledger, Cloud Notices, Profile & Cloud Notes) plus a 1-click "School ID Sign In" switch button.
2. **Wing Head Portal (All-Editable Wing Leadership Hub — 12 Sections)**:
   - Wing Heads oversee all classes, teachers, students, and academics inside their building wing (Mantra 1-5, Petal 6-8, Paradise 9-10 Boys, Divine 6-12 Girls, Udaan 11-12 Boys).
   - **Everything Editable & Addable**: Wing Heads can add/edit/delete Wing Classes & Sections, add/edit Teachers & set/reset Teacher Login Credentials (\`Wing Teachers\` tab), add/edit/shift Wing Students & view student logins (\`Wing Students\` tab), create/edit Homework, 3 GB Study Notes, Exam Datesheets, Wing/School Timetable slots, Notice Board circulars, School Calendar events, and Campus Gallery photos!
3. **Student Section Shifting with Dual Old + New Homeroom Continuity**:
   - Whenever a student's class/section is shifted (by Wing Head, Admin, or Enrollment Staff), the student links immediately to the new class while keeping \`student_class_history\` ("fromClassId" & "toClassId"). **BOTH the old Homeroom Teacher and the new Homeroom Teacher can still see & edit the student's records**, and the **new Homeroom Teacher + Student & Family can see all prior-class academic history (marks, attendance, Chronosphere lab feedback, class transfers)** seamlessly!
4. **3 GB Large File Upload (Homework, Study Notes, Notices & Messages)**:
   - Teachers, Wing Heads, and Admins can upload large files (**PDF, XLSX/CSV spreadsheets, DOCX, PPTX, ZIP, videos, images — up to 3 GB per file!**) via chunked streaming upload (\`/api/files/upload-init\`, \`upload-chunk\`, \`upload-complete\`), with instant downloads in the Student & Family portal.
5. **Full Live Dataset Across Every Section**:
   - All **${counts.students.toLocaleString('en-IN')} students** across **${counts.classes} homeroom sections** (60 students each, Classes 1-12, Sections A-E) have live seeded records in Attendance registers (${counts.attendance.toLocaleString('en-IN')} rows), Exam Marks (${counts.marks.toLocaleString('en-IN')} rows across ${counts.exams} exams), Chronosphere Lab Feedback (${counts.chronosphereEntries.toLocaleString('en-IN')} entries), Fees (${(counts.paidFees + counts.pendingFees).toLocaleString('en-IN')} invoices), Homework (${counts.homework}), Study Notes (${counts.notes}), Timetable (${counts.timetableSlots} slots), Activities, Remarks, and Cloud Notes.
6. **Interactive Systematic 3D Campus Model & Moving Cosmic UI**:
   - Stitched Google Earth 3D Campus Island with 8 Camera Angles, 3 Lighting Modes (*Bright Daylight, Golden Sun, Evening Campus*), Automated *Tour*, *Spin/Pause*, *Reset*, and *School Photos* carousel, set against a continuously moving cosmic background visible across every page and portal (Dark & Light modes).
7. **Admin Governance Extras (18 Sections)**:
   - Faculty & Accounts directory, Wing Heads & Buildings, Enrollment & Fee Staff desks, Student Directory & Logins, Security Activity Logs, Cloud Database SQLite/Firestore inspector & JSON backups, School Branding & Merchant UPI configuration, CSV bulk import/export, and printable ID cards & receipts.
8. **Anywhere-Ready Online Fee Checkout (UPI QR, Deep Links & NetBanking)**:
   - Students & families pay pending invoices from anywhere at 0% surcharge via one-tap mobile links (PhonePe, Google Pay, Paytm, BHIM), live scannable UPI QR (or Download QR for Gallery), UPI ID Collect, or Bank NEFT / NetBanking / Card (${settings.merchantUpiId || 'mvaburhanpur@icici'}) and submit their 12-digit UTR for Fee Staff/Admin verification & HMAC-sealed printable receipts.
9. **Movable MVA Voice Robot Assistant**:
   - Drag this robot or header anywhere on screen (or move with Arrow keys), toggle Auto/English/Hindi/Marathi voice input & spoken TTS replies, resize Compact/Expand, copy answers, clear chat, and click **"Open <Section>"** buttons to jump directly to any Landing section, Cloud tab, or Portal tab!

SCHOOL PROFILE (LIVE SETTINGS):
- School Name: ${settings.schoolName || MVA_DISCLOSURE_FACTS.institutionName}
- Academic Session: ${settings.currentAcademicYear || '2026-2027'}
- CBSE Affiliation No.: ${settings.cbseAffiliationNo || '1030178'} | School Code: ${settings.schoolCode || '50156'} | Est.: ${settings.establishedYear || '2002'}
- Distinction: ${MVA_DISCLOSURE_FACTS.appleDistinction}
- Society: ${MVA_DISCLOSURE_FACTS.societyName}
- Motto: ${settings.motto || MVA_DISCLOSURE_FACTS.tagline} | Mool Mantra: "${MVA_DISCLOSURE_FACTS.moolMantra}"
- Address: ${settings.address || MVA_DISCLOSURE_FACTS.address}
- Phone: ${settings.schoolPhone || MVA_DISCLOSURE_FACTS.phones.admissions} | Email: ${settings.schoolEmail || MVA_DISCLOSURE_FACTS.emails.general}

LEADERSHIP:
${leadershipLines}

LIVE DATABASE METRICS:
- Enrolled Students: ${counts.students.toLocaleString('en-IN')} | Classes: ${counts.classes} (${counts.homeroomsAssigned} assigned 1-to-1 to Class Teachers)
- Teachers: ${counts.teachers} | Campus Wings: ${counts.wings} (${counts.wingHeads} Wing Heads)
- Chronosphere Entries: ${counts.chronosphereEntries} | Homework: ${counts.homework} | Study Notes: ${counts.notes} | Marks: ${counts.marks.toLocaleString('en-IN')} | Attendance: ${counts.attendance.toLocaleString('en-IN')}
- Uploaded Files in 3GB Vault: ${counts.uploadedFiles}
- Fees: ${counts.paidFees} Paid · ${counts.pendingFees} Pending/Overdue (${counts.awaitingUtrFees} Pending UTR Verification)
- Notices: ${counts.notices} | Upcoming Events: ${counts.events}

5 CAMPUS BUILDING WINGS (LIVE DB):
${wingLines}

2027-28 OFFICIAL FEE STRUCTURE:
${feeLines}
(Admissions assessment: January 8–10, 2027; V-MAT scholarship/aptitude test Grades 1–10; Hostel boarding Classes 5–12.)

RESIDENTIAL HOSTELS & CAMPUS FACILITIES:
${hostelLines}
- Dining: Swad Sansad FSSAI-certified 100% nutritious vegetarian mess (campus-grown Sri Taj Farms dairy & produce).
- Health & Safety: Adjacent 360-bed NABH All Is Well Multispeciality Hospital + campus infirmary, Ex-Defence security, 24×7 CCTV, Classroom Live Feed.
- Chronosphere Innovation Hub: 18,000+ sq ft facility, 500+ Apple iMacs, covering ${CHRONOSPHERE_LAB_TRACKS.join(', ')}.
- Programs: ${MVA_CULTURE_PROGRAMS.map((p) => `${p.title} (${p.desc})`).join(' | ')}
- Highlights: ${MVA_HIGHLIGHTS_STATS.map((h) => `${h.value} ${h.label}`).join(' | ')}

RECENT NOTICES & EVENTS:
Notices:
${noticeLines}
Events:
${eventLines}

CURRENT USER SESSION CONTEXT:
${userContextSummary}
${Object.keys(userSpecificDetails).length > 0 ? `User Live Records JSON:\n${JSON.stringify(userSpecificDetails)}` : ''}
${Object.keys(queryMatches).length > 0 ? `Query Pre-Fetched Database Lookup JSON:\n${JSON.stringify(queryMatches)}` : ''}`;
}

function localizedText(
  lang: AssistantLang,
  map: { en: string; hi: string; mr?: string; hinglish?: string }
): string {
  if (lang === 'mr') return map.mr || map.hi;
  if (lang === 'hi') return map.hi;
  if (lang === 'hinglish') return map.hinglish || map.en;
  return map.en;
}

function tryQuickMathEval(q: string): string | null {
  const cleaned = q.replace(/[=?\s]+$/g, '').replace(/(?:what is|calculate|solve|kitna hoga|कितना होगा)/gi, '').trim();
  if (!/^[0-9+\-*/().%\s^]+$/.test(cleaned) || !/[+\-*/%^]/.test(cleaned) || cleaned.length > 48) {
    return null;
  }
  try {
    const safeExpr = cleaned.replace(/\^/g, '**');
    const result = Function(`"use strict"; return (${safeExpr});`)();
    if (typeof result === 'number' && Number.isFinite(result)) {
      return `${cleaned} = ${Number.isInteger(result) ? result : Number(result.toFixed(4))}`;
    }
  } catch {
    return null;
  }
  return null;
}

function formatFallbackReplyByStyle(sections: string[], decoded: DecodedQuestion, user: AssistantUserContext | null): string {
  const rawJoined = sections.join('\n\n').trim();
  const lang = decoded.language;
  const style = decoded.style;

  if (!rawJoined) return '';

  if (style === 'short') {
    const firstBlockLines = sections[0]
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    const condensed = firstBlockLines.slice(0, 3).join(' ');
    const cleaned = condensed.replace(/\s*·\s*/g, ', ');
    return cleaned.length > 340 ? `${cleaned.slice(0, 337).trim()}...` : cleaned;
  }

  if (style === 'bullets') {
    const bulletLines: string[] = [];
    for (const sec of sections) {
      const lines = sec.split('\n').map((l) => l.trim()).filter(Boolean);
      for (const l of lines) {
        if (l.startsWith('- ')) {
          bulletLines.push(l);
        } else if (l.endsWith(':')) {
          bulletLines.push(l);
        } else if (l.includes(' · ') && l.length > 120) {
          const chunks = l.split(' · ').map((c) => c.trim()).filter((c) => c.length > 6);
          chunks.slice(0, 5).forEach((c) => bulletLines.push(`- ${c}`));
        } else {
          bulletLines.push(`- ${l.replace(/^[-•*]\s*/, '')}`);
        }
      }
    }
    return bulletLines.slice(0, 14).join('\n');
  }

  if (style === 'formal') {
    const salutation = localizedText(lang, {
      en: `Respected ${user ? user.fullName : 'Parent / Visitor'},`,
      hi: `आदरणीय ${user ? user.fullName : 'अभिभावक / महोदय'},`,
      mr: `आदरणीय ${user ? user.fullName : 'पालक / महोदय'},`,
      hinglish: `Adarniya ${user ? user.fullName : 'Sir / Madam'},`,
    });
    const closing = localizedText(lang, {
      en: 'Warm regards,\nMacro Vision Academy, Burhanpur Official Information Desk (https://www.mvaburhanpur.com/)',
      hi: 'सादर,\nमैक्रो विजन अकादमी, बुरहानपुर आधिकारिक सूचना केंद्र (https://www.mvaburhanpur.com/)',
      mr: 'आपला नम्र,\nमॅक्रो व्हिजन अकादमी, बऱ्हाणपूर अधिकृत माहिती कक्ष (https://www.mvaburhanpur.com/)',
      hinglish: 'Sadar,\nMacro Vision Academy, Burhanpur Official Desk (https://www.mvaburhanpur.com/)',
    });
    return `${salutation}\n\n${rawJoined}\n\n${closing}`;
  }

  if (style === 'kids') {
    const intro = localizedText(lang, {
      en: 'Here is a super simple & friendly explanation:',
      hi: 'आइए इसे बिल्कुल आसान और मजेदार तरीके से समझते हैं:',
      mr: 'चला हे अगदी सोप्या आणि मजेशीर भाषेत समजून घेऊया:',
      hinglish: 'Chaliye ise bilkul simple aur easy words me samajhte hain:',
    });
    return `${intro}\n\n${rawJoined}`;
  }

  if (style === 'casual') {
    const intro = localizedText(lang, {
      en: 'Hey there! Here is everything you asked for:',
      hi: 'नमस्ते! आपके सवाल का पूरा और आसान जवाब यहाँ है:',
      mr: 'नमस्कार! तुम्ही विचारलेल्या प्रश्नाचे उत्तर खालीलप्रमाणे आहे:',
      hinglish: 'Hey! Aapke sawal ka poora aur clear jawab ye raha:',
    });
    return `${intro}\n\n${rawJoined}`;
  }

  if (style === 'poem') {
    const bodyWithoutLabels = sections
      .map((sec) =>
        sec
          .split('\n')
          .filter((l) => !/^(from official website|आधिकारिक वेबसाइट|अधिकृत वेबसाइटवरून|official website|official 2027|आधिकारिक 2027)/i.test(l.trim()))
          .join(' ')
      )
      .join(' ')
      .replace(/mvaburhanpur\.com/gi, 'mvaburhanpur dot com')
      .replace(/\s+/g, ' ');
    const facts = bodyWithoutLabels
      .split(/(?<=[.!?])\s+|\s*·\s*|\s*-\s+/)
      .map((s) => s.replace(/mvaburhanpur dot com/gi, 'mvaburhanpur.com').trim())
      .filter((s) => s.length > 18 && s.length < 135 && !/^(zenith circle|mva darbaar|maharath):?$/i.test(s))
      .slice(0, 4);
    const header = localizedText(lang, {
      en: 'Verse from Macro Vision Academy, Burhanpur:',
      hi: 'मैक्रो विजन अकादमी बुरहानपुर की विशेष पंक्तियाँ:',
      mr: 'मॅक्रो व्हिजन अकादमी बऱ्हाणपूरची खास कविता:',
      hinglish: 'Macro Vision Academy Burhanpur par ek chhoti si kavita:',
    });
    const stanza = facts.map((f, idx) => `${idx + 1}. ${f.replace(/[.,;]+$/, '')},`).join('\n');
    const refrain = localizedText(lang, {
      en: 'Where learning, values, and innovation shine bright — Learn, Lead, and Succeed!',
      hi: 'जहाँ शिक्षा, संस्कार और तकनीक मिलकर गढ़ते हैं उज्ज्वल भविष्य की राह!',
      mr: 'जिथे शिक्षण, संस्कार आणि नवकल्पना घडवतात उज्ज्वल भविष्य!',
      hinglish: 'Jahan padhai, sanskar aur technology milkar banate hain bright future!',
    });
    return `${header}\n\n${stanza}\n${refrain}`;
  }

  if (style === 'table') {
    const rows: string[] = ['Topic | Verified Details', '--- | ---'];
    for (const sec of sections) {
      const lines = sec.split('\n').map((l) => l.trim()).filter(Boolean);
      const heading = lines[0]?.replace(/:$/, '') || 'MVA Info';
      const detail = lines.slice(1).join(' ; ').replace(/^-\s*/gm, '') || lines[0];
      rows.push(`${heading} | ${detail.slice(0, 260)}`);
    }
    return rows.join('\n');
  }

  return rawJoined;
}

function buildAppConciergeReply(
  q: string,
  decoded: DecodedQuestion,
  role: string,
  user: AssistantUserContext | null,
  intent: TabIntent,
  snapshot: ReturnType<typeof gatherLivePortalSnapshot>,
  websiteSearch: WebsiteSearchResult,
  workspaceMode?: string
): { reply: string; matchedAppTopic: boolean } {
  const lang = decoded.language;
  const { settings, counts, wings, recentNotices, upcomingEvents, userSpecificDetails, queryMatches } = snapshot;
  const sections: string[] = [];

  const asksAppTourOrAllSections =
    /\b(all\b[^.!?\n]{0,40}\bsections?|every\b[^.!?\n]{0,40}\bsections?|all\b[^.!?\n]{0,30}\btabs?|whole app|entire app|about this app|about the app|app info|app guide|app feature|new user|first time|how does this app|how to use|walkthrough|tutorial|all module|all portal|redirect|navigate)\b/i.test(
      q
    ) ||
    /(सभी सेक्शन|पूरे ऐप|पूरा ऐप|नया यूज़र|ऐप कैसे|नवीन वापरकर्ता|संपूर्ण अॅप)/.test(q);
  const asksParentLoginRemoved =
    /\b(parent enrollment|link parent|parent links?|parent login|parent account|parent password|edit parent|manage parent|wing parents?|par-)\b/i.test(
      q
    ) || /(पैरेंट लॉगिन|अभिभावक लॉगिन)/.test(q);
  const asksSpecificAppSection =
    /\b(branding|activity logs?|audit logs?|faculty & account|id card|profile|messages|forgot[^.!?\n]{0,20}password|reset[^.!?\n]{0,20}password|cloud workspace|dark mode|theme|print|csv|export|sidebar)\b/i.test(
      q
    );
  const asksWhoLeadership =
    /\b(principal|vice.?principal|founder|chairman|director|leadership|chouksey|parmar|monika|head of school|kaun hai)\b/i.test(q) ||
    /(प्रिंसिपल|प्राचार्य|चेयरमैन|संस्थापक|डायरेक्टर|मुख्याध्यापक|कौन हैं|कौन है|कोण आहे)/.test(q);
  const asksAffiliationOrAbout =
    /\b(about school|affiliation|cbse|school code|established|motto|apple|hospital|swad sansad|mess|food|security|campus|achievement|result|iit|neet|selection|kahan hai|school ke bare)\b/i.test(q) ||
    /(स्कूल|अस्पताल|स्वाद संसद|भोजन|मैस|कैंपस|एफिलिएशन|शाळा|माहिती|कुठे आहे)/.test(q);
  const asksPersonalData =
    /\b(my |mine|marks|score|attendance|homework|timetable|child|ward|homeroom|my class|my fee|pending|mera|meri|mere|hamara)\b/i.test(q) ||
    /(मेरा|मेरी|मेरे|अटेंडेंस|उपस्थिति|अंक|रिजल्ट|होमवर्क|टाइमटेबल|बच्चे|माझे|माझा)/.test(q);
  const personalStudentCovered = Boolean(
    asksPersonalData && user && user.role === 'STUDENT' && Array.isArray(userSpecificDetails.linkedStudents)
  );
  const asksFees =
    /\b(fee schedule|fee structure|tuition|cost|price|upi|utr|pay|receipt|invoice|hostel fee|registration|scholarship|kitni hai|paisa|rupaye)\b/i.test(q) ||
    (!personalStudentCovered && /\b(fee|fees|shulk)\b/i.test(q)) ||
    /(फीस|शुल्क|भुगतान|रसीद|यूपीआई|हॉस्टल फीस)/.test(q);
  const asksWings =
    /\b(wing|wings|building|buildings|mantra|petal|petals|paradise|divine|udaan|udan|vibha|sheetal|pratibha|wh-)\b/i.test(q) ||
    /(विंग|बिल्डिंग|भवन|मंत्रा|पेटल|पैराडाइज|डिवाइन|उड़ान)/.test(q);
  const asksWingHeadTeacherAdmin =
    /\b(wing head|assign teacher|teacher login|teacher password|create teacher|edit teacher|wing teacher)\b/i.test(
      q
    ) ||
    /(विंग हेड|टीचर का लॉगिन|शिक्षक लॉगिन|पासवर्ड असाइन)/.test(q);
  const asksUpload3Gb =
    /\b(upload|file upload|3gb|3 gb|large file|pdf|xlsx|excel file|docx|ppt|notes upload|homework upload)\b/i.test(q) ||
    /(अपलोड|फ़ाइल|पीडीएफ|एक्सेल|3 जीबी)/.test(q);
  const asks3DCampus =
    /\b(3d|three\.js|campus model|taj mahal|academy ground|passion|red ground|bus|tour|satellite|google earth|cosmic|background|animation|moving)\b/i.test(q) ||
    /(3डी|ताजमहल|मॉडल|बैकग्राउंड|एनीमेशन|टूर)/.test(q);
  const asksHostels =
    /\b(hostel|hostels|boarding|boarder|residential|passion|vista|mess|laundry|rahna)\b/i.test(q) ||
    /(हॉस्टल|छात्रावास|बोर्डिंग|मेस)/.test(q);
  const asksChronosphere =
    (!personalStudentCovered && /\b(chronosphere|robotics|ai lab|imac|coding|lab track|tech feedback|innovation)\b/i.test(q)) ||
    /(क्रोनोस्फीयर|रोबोटिक्स|कोडिंग)/.test(q);
  const asksAdmissions =
    /\b(admission|admissions|entrance|exam date|v-mat|vmat|apply|enroll|joining|eligibility|dakhila|bharti)\b/i.test(q) ||
    /(एडमिशन|प्रवेश|दाखिला|परीक्षा|पात्रता)/.test(q);
  const asksLoginsOrDemo =
    /\b(login|log in|sign in|password|credential|demo|adminmva|enr-|fee-|google sign|firebase auth)\b/i.test(q) ||
    (/\b(account|username|id)\b/i.test(q) && !queryMatches.matchedStudent && !queryMatches.matchedTeacher) ||
    /(लॉगिन|पासवर्ड|साइन इन|खाता|आईडी)/.test(q);
  const asksStatsOrCounts =
    /\b(how many|total|count|number of|students are|teachers are|classes are|statistics|stats|kitne|kitni)\b/i.test(q) ||
    /(कितने|कुल|संख्या|छात्र हैं|टीचर हैं|शिक्षक हैं|कक्षाएं)/.test(q);
  const asksClassShift =
    /\b(shift(?:ing|ed|s)?|segregat|transfer(?:ring|red)?\s*(?:class|section|student)?|change\s*(?:class|section)|section\s*shift|previous data|old data|class history|homeroom\s*(?:teacher\s*)?access|edit student|edit detail|edit account)\b/i.test(
      q
    ) || /(शिफ्ट|बदल|ट्रांसफर|पुराना डेटा)/.test(q);
  const asksHomeworkNotesTimetable =
    /\b(homework|study notes|notes library|timetable|schedule|period|exam date|syllabus|padhai)\b/i.test(q) ||
    /(होमवर्क|गृहकार्य|नोट्स|टाइमटेबल|समय सारिणी|परीक्षा)/.test(q);
  const asksTechOrPortal =
    /\b(database|sqlite|firebase|cloud|backup|robot|movable|export|excel|csv|features|what can|app kya|kaisa hai)\b/i.test(q) ||
    (!personalStudentCovered && /\b(marks|attendance)\b/i.test(q)) ||
    /(डेटाबेस|फायरबेस|क्लाउड|एक्सेल|रोबोट|फीचर|ऐप)/.test(q);
  const asksNoticesOrEvents =
    /\b(notice|notices|circular|announcement|event|events|calendar|holiday|chhutti)\b/i.test(q) ||
    /(नोटिस|सूचना|कार्यक्रम|इवेंट|कैलेंडर|छुट्टी)/.test(q);
  const asksHelpOrCapabilities =
    /\b(help|what can you do|portal|how to use|role|guide|kya kar sakte|madad)\b/i.test(q) ||
    /^(hi|hello|namaste|hey|good morning|good afternoon|good evening|नमस्ते|हाय|हेलो|मदद)\b/i.test(q);

  if (asksAppTourOrAllSections) {
    const appGuideBlocks = formatCompleteAppGuideForRole(
      role,
      lang === 'mr' ? 'mr' : lang === 'hi' ? 'hi' : lang === 'hinglish' ? 'hinglish' : 'en',
      workspaceMode
    );
    sections.push(...appGuideBlocks);
  }

  if (asksParentLoginRemoved) {
    sections.push(
      localizedText(lang, {
        en: `No Separate Parent Login Required:\n- Separate Parent logins (PAR-...) and Parent Enrollment have been removed from Admin, Wing Head, and Enrollment portals.\n- Parents view all of their child's attendance, exam marks, homework, 3 GB study notes, Chronosphere feedback, teacher messages, notices, and pay fees by signing in directly with their child's Student Admission Number (e.g. 14772 or MVA15613).\n- Guardian contact info (Father/Mother name & phone) continues to be stored inside each student's profile in Student Directory.`,
        hi: `अलग पैरेंट लॉगिन हटा दिया गया है:\n- एडमिन, विंग हेड और एनरोलमेंट पोर्टल से अलग Parent Login और Parent Enrollment हटा दिए गए हैं।\n- माता-पिता अपने बच्चे की उपस्थिति, अंक, होमवर्क, 3 GB नोट्स, क्रोनोस्फीयर फीडबैक, संदेश और फीस भुगतान सीधे Student Admission Number (जैसे 14772) से लॉगिन करके देख सकते हैं।`,
        mr: `स्वतंत्र पालक लॉगिन काढून टाकले आहे:\n- अॅडमिन, विंग हेड आणि नावनोंदणी पोर्टलमधून वेगळे Parent Login व Parent Enrollment काढून टाकले आहेत.\n- पालक आपल्या मुलाच्या Student Admission Number (उदा. 14772) द्वारे लॉगिन करून उपस्थिती, गुण, गृहपाठ, नोट्स व शुल्क भरणा पाहू शकतात.`,
        hinglish: `Separate Parent Login Hata Diya Gaya Hai:\n- Admin, Wing Head aur Enrollment portal se alag Parent Login aur Parent Enrollment remove kar diye gaye hain.\n- Parents apne bachche ke Student Admission Number (jaise 14772) se directly login karke attendance, marks, homework, notes, messages aur fee payment sab kuch dekh sakte hain.`,
      })
    );
  }

  if (asksSpecificAppSection) {
    sections.push(
      localizedText(lang, {
        en: `Key App Utility Sections & Tools:\n- School Branding (Admin): Update School Name, Motto, CBSE Affiliation, Year, Phone/Email, Merchant UPI ID & Logo.\n- Activity Logs (Admin): View live audit logs of logins, UTR checks, class transfers, and file uploads.\n- Faculty & Student Logins (Admin & Enrollment): Manage staff/teacher accounts and Student School IDs; families sign in using their child's Student School ID.\n- Exam Datesheet & Student/Family Messages: Available inside Wing Head, Teacher, and Student & Family portals.\n- Profile, Digital ID Card & Password Change: Available in Student & Family Portal ("Profile & ID Card") plus "Forgot password?" on Login.\n- CSV/Excel Export, Printable Receipts & Dark/Light Mode: Built into Directories, Marks, Attendance, Fees, and Header.`,
        hi: `ऐप के प्रमुख सेक्शन और उपयोगिता टूल्स:\n- School Branding (Admin): स्कूल का नाम, मोटो, CBSE नंबर, फ़ोन/ईमेल, UPI ID व लोगो एडिट करें।\n- Activity Logs (Admin): लॉगिन, फीस सत्यापन, क्लास शिफ्ट और अपलोड की पूरी ऑडिट हिस्ट्री देखें।\n- Faculty & Student Logins (Admin): शिक्षक/स्टाफ पासवर्ड और छात्र लॉगिन मैनेज करें।\n- Exam Datesheet व Messages: Wing Head, Teacher व Student & Family पोर्टल में उपलब्ध।\n- Profile, Digital ID Card व Password Change: Student & Family पोर्टल में उपलब्ध, तथा लॉगिन कार्ड पर "Forgot password?" दिया गया है।`,
        hinglish: `App ke Special Sections aur Tools:\n- School Branding (Admin): School Name, Motto, CBSE No., Phone/Email, UPI ID aur Logo update karein.\n- Activity Logs (Admin): Logins, UTR approvals, class shifts aur file uploads ki live audit trail.\n- Faculty & Student Logins (Admin): Teacher/staff passwords aur Student logins manage karein (parents bhi Student School ID se sign in karte hain).\n- Exam Datesheet aur Messages: Wing Head, Teacher aur Student & Family portals me.\n- Profile, ID Card & Change Password: Student & Family portal me "Profile & ID Card" tab me aur login par "Forgot password?".`,
      })
    );
  }

  // 0. Quick arithmetic / educational math calculation support
  const mathRes = tryQuickMathEval(q);
  if (mathRes) {
    sections.push(
      localizedText(lang, {
        en: `Calculation Result: ${mathRes}`,
        hi: `गणना का उत्तर: ${mathRes}`,
        mr: `गणिताचे उत्तर: ${mathRes}`,
        hinglish: `Calculation Result: ${mathRes}`,
      })
    );
  }

  // 1. Specific Live SQLite Matches (Student, Teacher, Class, Grade)
  if (queryMatches.matchedStudent) {
    const s = queryMatches.matchedStudent;
    sections.push(
      `${localizedText(lang, { en: 'Student Record', hi: 'छात्र विवरण', mr: 'विद्यार्थी माहिती', hinglish: 'Student Record' })} (${s.schoolId}):\n- ${s.fullName} | ${s.className} (Roll #${s.rollNumber}, ${s.wingName || 'MVA'})\n- Class Teacher: ${s.classTeacherName || 'Assigned'} (${s.classTeacherCode || 'N/A'})\n- Academic Avg: ${s.avgScore}% | Attendance: ${s.attendanceRate}%\n- Mode: ${s.studentMode} (${s.hostelName}) | Stream: ${s.stream}\n- Parents: ${s.fatherName} & ${s.motherName} | City: ${s.city}`
    );
  } else if (queryMatches.matchedStudentAccessNote) {
    sections.push(queryMatches.matchedStudentAccessNote);
  } else if (Array.isArray(queryMatches.matchedStudentsByName)) {
    sections.push(
      `${localizedText(lang, { en: 'Matching Students in Live Directory', hi: 'लाइव डायरेक्टरी में मिले छात्र', hinglish: 'Live Directory me mile students' })}:\n` +
        (queryMatches.matchedStudentsByName as any[])
          .map((s) => `- ${s.fullName} (${s.schoolId}) · ${s.className} · Roll #${s.rollNumber} · Avg ${s.avgScore}% · Att ${s.attendanceRate}%`)
          .join('\n')
    );
  }

  if (queryMatches.matchedTeacher) {
    const t = queryMatches.matchedTeacher;
    sections.push(
      `${localizedText(lang, { en: 'Teacher Details', hi: 'शिक्षक विवरण', mr: 'शिक्षक माहिती', hinglish: 'Teacher Details' })} (${t.username}):\n- Name: ${t.fullName} (${t.designation || 'Homeroom Class Teacher'}${t.qualification ? ` · ${t.qualification}` : ''})\n- Assigned Homeroom Class: ${t.assignedClassName || 'Assigned'} (${t.wingName || 'MVA Campus'})\n- Class Strength: ${t.classStudentCount} students`
    );
  } else if (Array.isArray(queryMatches.matchedTeachersByName)) {
    sections.push(
      `${localizedText(lang, { en: 'Matching Teachers', hi: 'संबंधित शिक्षक सूची', hinglish: 'Matching Teachers' })}:\n` +
        (queryMatches.matchedTeachersByName as any[])
          .map((t) => `- ${t.fullName} (${t.username}) · ${t.assignedClassName || 'Assigned'} · ${t.wingName || 'MVA Campus'}`)
          .join('\n')
    );
  }

  if (queryMatches.matchedClass) {
    const c = queryMatches.matchedClass;
    sections.push(
      `${localizedText(lang, { en: 'Class Details', hi: 'कक्षा विवरण', mr: 'वर्ग माहिती', hinglish: 'Class Details' })} (${c.name} - Section ${c.section}):\n- Wing: ${c.wingName || 'MVA'} (${c.gradeRangeLabel || ''}, ${c.genderScope || 'Both'})\n- Room: ${c.roomNumber}\n- Class Teacher: ${c.classTeacherName || 'Unassigned'} (${c.classTeacherCode || 'N/A'})\n- Students: ${c.studentCount} | Avg Score: ${c.avgScore ?? 'N/A'}% | Avg Attendance: ${c.avgAttendance ?? 'N/A'}%`
    );
    if (Array.isArray(queryMatches.matchedClassHomework) && queryMatches.matchedClassHomework.length > 0) {
      sections.push(
        `Homework for ${c.name}-${c.section}:\n` +
          (queryMatches.matchedClassHomework as any[])
            .map((h) => `- [${h.subjectName}] ${h.title} (Due: ${h.dueDate}${h.attachmentName ? ` · File: ${h.attachmentName}` : ''})`)
            .join('\n')
      );
    }
    if (Array.isArray(queryMatches.matchedClassTimetable) && queryMatches.matchedClassTimetable.length > 0 && asksHomeworkNotesTimetable) {
      sections.push(
        `Monday Timetable (${c.name}-${c.section}):\n` +
          (queryMatches.matchedClassTimetable as any[])
            .map((t) => `- P${t.periodNo} (${t.timeSlot}): ${t.subjectName} — ${t.teacherName} (${t.room})`)
            .join('\n')
      );
    }
  } else if (Array.isArray(queryMatches.matchedGradeClasses) && !asksFees) {
    const rows = queryMatches.matchedGradeClasses as Array<Record<string, any>>;
    sections.push(
      `${rows[0].name} ${localizedText(lang, { en: 'Sections & Class Teachers', hi: 'सेक्शन और कक्षा शिक्षक', mr: 'तुकड्या व वर्गशिक्षक', hinglish: 'Sections aur Class Teachers' })}:\n` +
        rows
          .map(
            (c) =>
              `- ${c.name} - Section ${c.section} (Room ${c.roomNumber}, ${c.wingName}): ${c.classTeacherName || 'Assigned'} (${c.classTeacherCode || 'N/A'}) · ${c.studentCount} students · Att ${c.avgAttendance ?? 'N/A'}%`
          )
          .join('\n')
    );
  }

  // 2. Signed-in user's personal live dashboard
  if (asksPersonalData && user) {
    if (user.role === 'STUDENT' && Array.isArray(userSpecificDetails.linkedStudents)) {
      const list = userSpecificDetails.linkedStudents as Array<Record<string, any>>;
      for (const st of list) {
        const pendingFees = (st.feeItems || []).filter((f: any) => f.status !== 'Paid');
        const paidFees = (st.feeItems || []).filter((f: any) => f.status === 'Paid');
        const chronoSummary =
          (st.chronoItems || []).length > 0
            ? (st.chronoItems as any[])
                .slice(0, 3)
                .map((cf) => `${cf.labTrack} (${cf.termLabel}): ${cf.technicalScore}/100 · ${cf.proficiencyLevel} — "${cf.projectTitle}"`)
                .join('\n  ')
            : 'No Chronosphere feedback logged yet';
        const marksSummary =
          (st.recentMarks || []).length > 0
            ? (st.recentMarks as any[])
                .slice(0, 6)
                .map((m) => `${m.subjectName}: ${m.marksObtained}/${m.maxMarks} (${m.grade})`)
                .join(', ')
            : 'View full marks inside Academic Performance tab.';
        const hwList =
          (st.homeworkItems || []).length > 0
            ? (st.homeworkItems as any[]).slice(0, 3).map((h) => `${h.subjectName}: ${h.title} (Due ${h.dueDate})`).join('; ')
            : 'No pending homework';
        sections.push(
          `${localizedText(lang, { en: 'Your Student Summary', hi: 'आपका छात्र विवरण', mr: 'तुमची विद्यार्थी माहिती', hinglish: 'Aapki Student Summary' })} (${st.fullName} · ${st.schoolId}):\n- Class: ${st.className} (Roll #${st.rollNumber}) · ${st.wingName || 'MVA'}\n- Class Teacher: ${st.classTeacherName || 'Assigned'} (${st.classTeacherCode || ''})\n- Overall Average: ${st.avgScore}% | Attendance: ${st.attendanceRate}%\n- Mode: ${st.studentMode} (${st.hostelName})\n- Fees: ${paidFees.length} paid, ${pendingFees.length} pending (${pendingFees.map((f: any) => `${f.title}: ₹${Number(f.amount).toLocaleString('en-IN')}`).join(', ') || 'All clear'})\n- Recent Marks: ${marksSummary}\n- Active Homework: ${hwList}\n- Chronosphere Lab:\n  ${chronoSummary}`
        );
      }
    } else if (user.role === 'TEACHER' && userSpecificDetails.homeroomClass) {
      const hc = userSpecificDetails.homeroomClass;
      const topList = (userSpecificDetails.topStudents || [])
        .map((s: any) => `${s.fullName} (${s.schoolId}, Roll #${s.rollNumber}, ${s.avgScore}%)`)
        .join(', ');
      sections.push(
        `Your Homeroom Class (${hc.name} - ${hc.section}):\n- Wing: ${hc.wingName || 'MVA'} | Room: ${hc.roomNumber}\n- Total Students: ${hc.studentCount} | Avg Score: ${hc.avgScore || 'N/A'}% | Avg Attendance: ${hc.avgAttendance || 'N/A'}%\n- Chronosphere Feedback Submitted: ${userSpecificDetails.chronosphereFeedbackSubmitted}\n- Active Homework: ${(userSpecificDetails.classHomework || []).length} | Study Notes: ${(userSpecificDetails.classNotes || []).length}\n- Top Performers: ${topList || 'View full roster in Class Students tab'}`
      );
    } else if (user.role === 'WING_HEAD' && Array.isArray(userSpecificDetails.wingClasses)) {
      const wc = userSpecificDetails.wingClasses as Array<Record<string, any>>;
      const wt = (userSpecificDetails.wingTeachers || []) as Array<Record<string, any>>;
      const totalWingStudents = wc.reduce((sum, item) => sum + Number(item.studentCount || 0), 0);
      sections.push(
        `Your Wing Overview (${userSpecificDetails.wingName} · ${userSpecificDetails.wingGradeRange}):\n- Managed Classes: ${wc.length} | Wing Teachers: ${wt.length} | Total Students: ${totalWingStudents}\n- Classes & Teachers:\n` +
          wc.map((c) => `  - ${c.name}-${c.section}: ${c.teacherName || 'Unassigned'} (${c.teacherUsername || 'N/A'}), ${c.studentCount} students, Att ${c.avgAttendance ?? 'N/A'}%`).join('\n')
      );
    } else if (user.role === 'ADMIN' || user.role === 'FEE_STAFF' || user.role === 'ENROLLMENT_STAFF') {
      sections.push(
        `Live Campus Operations Summary:\n- Students: ${counts.students.toLocaleString('en-IN')} across ${counts.classes} classes and ${counts.wings} Wings\n- Teachers: ${counts.teachers} (${counts.homeroomsAssigned}/${counts.classes} homeroom classes assigned)\n- Fees: ${counts.paidFees} Paid, ${counts.pendingFees} Pending/Overdue (${counts.awaitingUtrFees} Pending UTR Verification)\n- Academic Data: ${counts.marks.toLocaleString('en-IN')} Marks, ${counts.attendance.toLocaleString('en-IN')} Attendance logs, ${counts.chronosphereEntries} Chronosphere records`
      );
    }
  }

  // 3. Leadership
  if (asksWhoLeadership) {
    sections.push(
      `${localizedText(lang, {
        en: 'MVA Burhanpur Leadership',
        hi: 'मैक्रो विजन अकादमी बुरहानपुर नेतृत्व',
        mr: 'मॅक्रो व्हिजन अकादमी बऱ्हाणपूर नेतृत्व',
        hinglish: 'MVA Burhanpur Leadership (Pracharya aur Prabandhan)',
      })}:\n- Principal: ${settings.principalName || 'Mr. Jasvir Singh Parmar (M.A., B.Ed.)'} (32+ years academic leadership)\n- Vice-Principal: Mrs. Monika Agrawal (25+ years experience; Paradise Wing Head)\n- Founder & Chairman: Shri Anand Prakash Chouksey (AETVS & All Is Well Hospital)\n- Founder & Academic Director: Mrs. Manjusha Chouksey (Manju Ma'am — competitive wing & Swad Sansad mess)\n- Managing Director: Mr. Kabir Chouksey (Chronosphere AI/Robotics & Sri Taj Farms)\n- Director: Mrs. Devanshi Chouksey | Education Dev Manager: Ms. Antra Chouksey\n- Deputy Principals (Wing Heads): Ms. Vibha Jetly (Petal Wing 6–8), Ms. Pratibha Nair (Divine Girls 6–12), Ms. Sheetal Popli (Mantra 1–5)`
    );
  }

  // 4. Official Fees & UPI
  if (asksFees) {
    const specificClassNumMatch = q.match(/(?:class|kaksha|कक्षा)\s*(\d{1,2})/i);
    let highlightedFee = '';
    if (specificClassNumMatch) {
      const g = Number(specificClassNumMatch[1]);
      if (g === 1) highlightedFee = `Class 1 Annual Tuition Fee (2027–28): ₹99,000.`;
      else if (g >= 2 && g <= 4) highlightedFee = `Class ${g} Annual Tuition Fee (2027–28): ₹1,09,000.`;
      else if (g >= 5 && g <= 8) highlightedFee = `Class ${g} Annual Tuition Fee (2027–28): ₹1,32,000.`;
      else if (g >= 9 && g <= 10) highlightedFee = `Class ${g} Annual Tuition Fee (2027–28): ₹1,75,000.`;
      else if (g >= 11 && g <= 12) highlightedFee = `Class ${g} Annual Tuition Fee (2027–28): ₹1,80,000 (Commerce) / ₹2,15,000 (Science with IIT-JEE/NEET prep).`;
    }
    sections.push(
      `${highlightedFee ? `${highlightedFee}\n` : ''}${localizedText(lang, {
        en: 'Official 2027–28 Fee Schedule',
        hi: 'आधिकारिक 2027–28 स्कूल एवं हॉस्टल शुल्क विवरण',
        mr: 'अधिकृत 2027–28 शाळा व वसतिगृह शुल्क तपशील',
        hinglish: 'Official 2027–28 School aur Hostel Fee Schedule',
      })}:\n` +
        MVA_OFFICIAL_FEE_PRESETS_2027_28.map((f) => `- ${f.label}: ₹${f.amount.toLocaleString('en-IN')} (${f.notes})`).join('\n') +
        `\n- ${localizedText(lang, {
          en: `Online Fee Checkout (0% Fee): Sign in with Student School ID -> open Fee Status -> click Pay Online. Pay from anywhere via one-tap PhonePe / Google Pay / Paytm / BHIM links, live scannable UPI QR (or Download QR for Gallery), or Bank NEFT / NetBanking (${settings.merchantUpiId || 'mvaburhanpur@icici'}) and submit your 12-digit UTR for instant acknowledgement & printable receipt.`,
          hi: `ऑनलाइन भुगतान (0% शुल्क): Student ID से लॉगिन करें -> Fee Status खोलें -> Pay Online दबाएं। PhonePe, Google Pay, Paytm, BHIM डायरेक्ट लिंक, लाइव स्कैनेबल UPI QR (या गैलरी के लिए QR डाउनलोड) या NEFT/NetBanking (${settings.merchantUpiId || 'mvaburhanpur@icici'}) से भुगतान कर 12-अंक का UTR नंबर दर्ज करें और रसीद प्राप्त करें।`,
          hinglish: `Online Fee Payment (0% Fee): Student ID se login karke Fee Status tab me Pay Online dabayein. PhonePe, Google Pay, Paytm, BHIM one-tap link, live scannable UPI QR (ya Gallery scan ke liye Download QR) ya NetBanking/NEFT (${settings.merchantUpiId || 'mvaburhanpur@icici'}) se pay karke 12-digit UTR submit karein aur receipt print karein.`,
        })}`
    );
  }

  // 5. Campus Wings & Heads
  if (asksWings || asksWingHeadTeacherAdmin) {
    sections.push(
      `${localizedText(lang, {
        en: '5 Campus Building Wings (Live DB)',
        hi: 'कैंपस की 5 प्रमुख विंग एवं विंग हेड',
        hinglish: 'MVA ki 5 Campus Wings aur Wing Heads',
      })}:\n` +
        wings
          .map(
            (w) =>
              `- ${w.name} (${w.gradeRangeLabel}, ${w.genderScope}): Head ${w.headName || 'Assigned'} (${w.headDesignation}, Login: ${w.headUsername || 'N/A'}) — ${w.classCount} classes, ${w.teacherCount} teachers, ${w.studentCount} students`
          )
          .join('\n') +
        `\n- ${localizedText(lang, {
          en: 'Wing Head Portal (All 12 Editable Sections): Wing Heads can add/edit/delete Wing Classes, Teachers & Teacher Login Credentials, and Wing Students (add/edit/shift preserving dual old+new Homeroom Teacher access & viewing student logins), plus Homework, 3 GB Notes, Exams, Timetable, Notices, Calendar, and Gallery.',
          hi: 'विंग हेड पोर्टल (सभी 12 एडिटेबल सेक्शन): विंग हेड अपनी विंग में कक्षाएं, शिक्षक, टीचर लॉगिन, छात्र जोड़ना/एडिट/शिफ्ट करना (पुराने और नए दोनों होम रूम टीचर को एक्सेस के साथ), होमवर्क, 3 GB नोट्स, परीक्षा, टाइमटेबल, नोटिस, कैलेंडर और गैलरी सब कुछ एडिट व जोड़ सकते हैं।',
          hinglish: 'Wing Head Portal (All 12 Editable Sections): Wing Head apni wing ke Classes, Wing Teachers (aur unka login/password), Wing Students (add/edit/section shift jisme purane aur naye dono homeroom teachers ko access milta hai), Homework, 3 GB Notes, Exams, Timetable, Notices, Calendar aur Gallery sab manage kar sakte hain.',
        })}`
    );
  }

  // 6. 3 GB Large File Upload (Homework, Study Notes, Notices, Cloud Notes)
  if (asksUpload3Gb) {
    sections.push(
      localizedText(lang, {
        en: `3 GB Large File Upload (PDF, XLSX, DOCX, PPT, Video):\n- Supported in Homework, Study Notes Library, Notices, and Messages.\n- Teachers, Wing Heads & Admins can upload PDF, Excel (.xlsx/.csv), Word, PowerPoint, ZIP, or video files up to 3 GB per file via chunked streaming upload.\n- Students & Families see attached files directly in Homework / Study Notes tabs with one-click download.`,
        hi: `3 GB तक बड़ी फ़ाइल अपलोड (PDF, XLSX, DOCX, PPT, वीडियो):\n- यह सुविधा होमवर्क, स्टडी नोट्स लाइब्रेरी, नोटिस और मैसेज में उपलब्ध है।\n- शिक्षक, विंग हेड और एडमिन 3 GB तक की PDF, Excel (.xlsx), Word या वीडियो फ़ाइल अपलोड कर सकते हैं, जिन्हें छात्र और अभिभावक एक क्लिक में डाउनलोड कर सकते हैं।`,
        hinglish: `3 GB Large File Upload (PDF, XLSX, DOCX, Video):\n- Homework, Study Notes Library, Notices, aur Messages me teachers, wing heads aur admin 3 GB tak ki PDF, Excel (.xlsx), DOCX, PPT ya video files upload kar sakte hain.\n- Students aur Families inhe directly download ya view kar sakte hain.`,
      })
    );
  }

  // 7. Interactive 3D Campus Model & Animated Cosmic Background
  if (asks3DCampus) {
    sections.push(
      localizedText(lang, {
        en: `Interactive 3D Campus Model & Cosmic Motion UI:\n- Built from Google Earth aerial views with systematic zero-overlap parcels: Main Academic Block, Tricolour Park, Vision Petals, Vision Mantra, Swad Sansad, Academy Ground dual football turfs & courts, Vision Udaan Wing, 1/3-scale Makrana Marble Taj Monument, Passion Hostel O-quad, Divine Hostel (skylight atriums & solar roof), Transformation Studio, Red Parade Ground, Josh Club, and a moving MVA bus on paved roads.\n- Controls: Switch 8 camera views, Bright Daylight / Golden Sun / Evening Campus lighting, Guided Tour, Spin/Pause, and Google Earth School Photos.\n- Moving Cosmic Background: Animated glowing orbital tracks, traveling comet pulses, drifting nebulas, and cobalt orbs run behind every page and portal.`,
        hi: `इंटरैक्टिव 3D कैंपस मॉडल और लाइव कॉस्मिक बैकग्राउंड:\n- Google Earth पर आधारित 3D कैंपस में Main Block, Central Park, Petals, Mantra, Swad Sansad, Academy Ground, Udaan Wing, संगमरमर ताज महल मॉडल, Passion व Divine हॉस्टल, Studio, Red Ground, Josh Club और चलती स्कूल बस शामिल हैं।\n- आप 8 कैमरा एंगल, Daylight / Golden Sun / Evening लाइटिंग, Guided Tour और School Photos देख सकते हैं, और पूरा UI चलते हुए कॉस्मिक एनीमेशन के साथ दिखता है।`,
        hinglish: `Interactive 3D Campus Model aur Moving Background:\n- Google Earth aerial layout par bana 3D Campus (Main Block, Taj Monument, Academy Ground, Passion/Divine Hostels, Swad Sansad, Josh Club, moving bus) bina kisi road-building overlap ke available hai.\n- Aap 8 camera views, 3 lighting modes, Tour aur School Photos dekh sakte hain, aur poora app animated moving cosmic background ke saath chalta hai.`,
      })
    );
  }

  // 8. Homework, Notes Library, Timetable, Exams
  if (asksHomeworkNotesTimetable && !queryMatches.matchedClass) {
    sections.push(
      localizedText(lang, {
        en: `Live Homework, Study Notes, Exams & Timetable:\n- Total Active Seeded Homework: ${counts.homework} | Study Notes: ${counts.notes} | Scheduled Exams: ${counts.exams} | Timetable Slots: ${counts.timetableSlots.toLocaleString('en-IN')}.\n- Ask with a class name (e.g. "Homework for Class 10-A" or "Timetable for Class 8-B") to view that exact section's tasks and Monday periods, or click the redirect button below to open Homework / Study Notes / Exams / Timetable in your portal.`,
        hi: `होमवर्क, स्टडी नोट्स, परीक्षाएं और टाइमटेबल:\n- ऐप में ${counts.homework} होमवर्क असाइनमेंट, ${counts.notes} स्टडी नोट्स (3 GB तक PDF/XLSX अटैचमेंट सहित), ${counts.exams} परीक्षाएं और ${counts.timetableSlots.toLocaleString('en-IN')} टाइमटेबल पीरियड उपलब्ध हैं।\n- किसी भी कक्षा का नाम पूछें (जैसे "Class 10-A homework") या नीचे दिए बटन से पोर्टल टैब खोलें।`,
        hinglish: `Homework, Study Notes, Exams aur Timetable:\n- App me ${counts.homework} Homework, ${counts.notes} Study Notes (3 GB PDF/XLSX upload support ke saath), ${counts.exams} Exams aur ${counts.timetableSlots.toLocaleString('en-IN')} Timetable slots live hain.\n- Kisi bhi class ke liye poochhein (jaise "Class 10-A timetable") ya niche diye button se direct tab kholein.`,
      })
    );
  }

  // 9. Hostels
  if (asksHostels && !asksFees) {
    sections.push(
      `${localizedText(lang, {
        en: 'MVA Residential Hostels (Classes 5–12, ₹2,60,000/yr incl. Swad Sansad Mess & Laundry)',
        hi: 'MVA आवासीय छात्रावास (कक्षा 5–12, ₹2,60,000 वार्षिक — स्वाद संसद मेस व लॉन्ड्री सहित)',
        hinglish: 'MVA Residential Hostels (Class 5–12, ₹2,60,000/yr Swad Sansad Mess aur Laundry ke saath)',
      })}:\n` + MVA_RESIDENTIAL_WINGS.map((h) => `- ${h.name} (${h.scope}, ${h.capacity}): ${h.highlights}`).join('\n')
    );
  }

  // 10. Chronosphere
  if (asksChronosphere) {
    sections.push(
      localizedText(lang, {
        en: `Chronosphere Innovation Hub & Student Performance Feedback:\n- 18,000+ sq ft AI & Robotics facility with 500+ Apple iMacs covering ${CHRONOSPHERE_LAB_TRACKS.join(', ')}.\n- Teachers log project title, technical score (/100), coding/robotics/innovation ratings (1–5), proficiency level, and mentor feedback (${counts.chronosphereEntries.toLocaleString('en-IN')} records live in DB).`,
        hi: `क्रोनोस्फीयर (Chronosphere) इनोवेशन हब:\n- 18,000+ वर्ग फुट का AI व रोबोटिक्स हब (500+ Apple iMacs) — ${CHRONOSPHERE_LAB_TRACKS.join(', ')}।\n- पोर्टल में सभी छात्रों के लिए ${counts.chronosphereEntries.toLocaleString('en-IN')} लाइव प्रोजेक्ट व रेटिंग रिकॉर्ड उपलब्ध हैं।`,
        hinglish: `Chronosphere AI & Robotics Hub:\n- 18,000+ sq ft lab (500+ Apple iMacs) jisme ${CHRONOSPHERE_LAB_TRACKS.join(', ')} sikhaya jata hai.\n- Database me sabhi students ke ${counts.chronosphereEntries.toLocaleString('en-IN')} Chronosphere ratings aur mentor feedback live hain.`,
      })
    );
  }

  // 11. Class Shifting (with Dual Old + New Homeroom Continuity)
  if (asksClassShift) {
    sections.push(
      localizedText(lang, {
        en: `Student Class/Section Shifting & Dual Homeroom Access:\n- When Admin, Wing Head, or Enrollment Staff shifts a student to a new class/section, the student immediately links to the new class while keeping student_class_history.\n- Both the OLD Homeroom Teacher and the NEW Homeroom Teacher retain full view & edit access to the student's records, and the new Homeroom Teacher & Family can view all previous-class marks, attendance, Chronosphere lab feedback, and transfer history.`,
        hi: `कक्षा परिवर्तन (Class Shifting) और दोनों शिक्षकों को डेटा एक्सेस:\n- छात्र का सेक्शन बदलने पर वह तुरंत नई कक्षा से जुड़ जाता है और उसकी School ID, पिछली उपस्थिति, अंक, फीस और क्रोनोस्फीयर डेटा सुरक्षित रहते हैं।\n- पुराने और नए दोनों कक्षा शिक्षक (Homeroom Teachers) छात्र के रिकॉर्ड देख व संपादित कर सकते हैं, और नए शिक्षक को छात्र का पुराना डेटा भी दिखाई देता है।`,
        hinglish: `Class Shifting aur Dual Homeroom Access:\n- Student ki class/section change karne par student new class se link ho jata hai aur purana sara data safe rehta hai.\n- Purane aur naye DONO homeroom teachers student ka record access aur edit kar sakte hain, aur naye teacher ko purani class ka pura academic record bhi dikhai deta hai.`,
      })
    );
  }

  // 12. Admissions
  if (asksAdmissions) {
    sections.push(
      localizedText(lang, {
        en: `Admissions & V-MAT Assessment:\n- Entrance Assessment Dates: January 8–10, 2027 (Registration Fee: ₹15,000)\n- V-MAT (Vision Mental Ability Test): Quantitative & logical reasoning test for Grades 1–10.\n- Helpline: ${MVA_DISCLOSURE_FACTS.phones.admissions} | Email: ${MVA_DISCLOSURE_FACTS.emails.general}\n- Office Hours: ${MVA_DISCLOSURE_FACTS.officeHours}`,
        hi: `प्रवेश (Admissions) एवं V-MAT जानकारी:\n- प्रवेश परीक्षा तिथियां: 8–10 जनवरी 2027 (पंजीकरण शुल्क: ₹15,000)\n- V-MAT: कक्षा 1–10 के लिए तर्क और गणितीय योग्यता परीक्षा।\n- हेल्पलाइन: ${MVA_DISCLOSURE_FACTS.phones.admissions} | ईमेल: ${MVA_DISCLOSURE_FACTS.emails.general}`,
        hinglish: `Admissions & V-MAT Details:\n- Entrance Test Dates: 8–10 Jan 2027 (Registration Fee: ₹15,000)\n- V-MAT: Class 1–10 ke liye aptitude test.\n- Admissions Helpline: ${MVA_DISCLOSURE_FACTS.phones.admissions} | Email: ${MVA_DISCLOSURE_FACTS.emails.general}`,
      })
    );
  }

  // 13. About School / Affiliation / Culture
  if (asksAffiliationOrAbout) {
    sections.push(
      `Macro Vision Academy, Burhanpur:\n- CBSE Affiliation: ${settings.cbseAffiliationNo || '1030178'} | School Code: ${settings.schoolCode || '50156'} | Est.: ${settings.establishedYear || '2002'}\n- Distinction: ${MVA_DISCLOSURE_FACTS.appleDistinction} on a 50+ Acre Campus\n- Address: ${settings.address || MVA_DISCLOSURE_FACTS.address}\n- Contact: ${settings.schoolPhone || MVA_DISCLOSURE_FACTS.phones.admissions} | ${settings.schoolEmail || MVA_DISCLOSURE_FACTS.emails.general}\n- Campus Pillars: MacField (90,000 sq ft turf), Swad Sansad FSSAI vegetarian mess, Adjacent 360-bed NABH All Is Well Hospital, MVA Darbaar, Maharath, Zenith Circle & MVMUN.`
    );
  }

  // 14. Portal Counts / Stats
  if (asksStatsOrCounts) {
    sections.push(
      `${localizedText(lang, {
        en: 'Live Portal Database Counts',
        hi: 'लाइव पोर्टल डेटाबेस आंकड़े',
        hinglish: 'Live Portal Database Counts',
      })}:\n- Enrolled Students: ${counts.students.toLocaleString('en-IN')} across ${counts.classes} active class sections\n- Class Teachers: ${counts.teachers} (${counts.homeroomsAssigned}/${counts.classes} sections assigned)\n- Campus Wings: ${counts.wings} (${counts.wingHeads} Wing Heads)\n- Academic Records: ${counts.marks.toLocaleString('en-IN')} Marks · ${counts.attendance.toLocaleString('en-IN')} Attendance logs · ${counts.chronosphereEntries.toLocaleString('en-IN')} Chronosphere entries\n- Active Notices: ${counts.notices} | Scheduled Events: ${counts.events}`
    );
  }

  // 15. Portal Logins & Cloud Sign-In
  if (asksLoginsOrDemo) {
    const activeGuide = getRoleGuide(role, workspaceMode);
    sections.push(
      localizedText(lang, {
        en: `Portal Sign-In & Cloud Workspace (${activeGuide.title}):\n- School ID Login: Enter your assigned Admission Number / Username and Password (Students & Families sign in using the child's Admission Number with the current section name as initial password — no separate Parent login needed; Teachers get theirs from Wing Head or Admin; Staff/Wing Heads get theirs from Admin).\n- Google Cloud Sign-In: Click "Continue with Google (Cloud Firestore DB)" to use the Cloud Workspace (4 synced Cloud sections), with a 1-click switch back to School ID Sign In.\n- Forgot Password: Click "Forgot password?" on the Sign In card (or ask me "Open Reset Password").`,
        hi: `पोर्टल लॉगिन व क्लाउड साइन-इन:\n- School ID लॉगिन: छात्र और माता-पिता सीधे बच्चे के Admission Number (जैसे 14772) व पासवर्ड (वर्तमान सेक्शन नाम) से लॉगिन करते हैं (अलग पैरेंट लॉगिन की ज़रूरत नहीं); शिक्षकों को Wing Head या Admin से ID/पासवर्ड मिलता है।\n- Google क्लाउड लॉगिन: Cloud Firestore Workspace खोलने के लिए "Continue with Google (Cloud Firestore DB)" दबाएं।\n- पासवर्ड रीसेट: लॉगिन कार्ड पर "Forgot password?" चुनें।`,
        hinglish: `Portal Sign In & Google Cloud Login:\n- School ID Login: Students aur Parents dono Student Admission Number (jaise 14772) aur password (current section name) se login karte hain (alag Parent login nahi chahiye); Teachers ko Wing Head ya Admin se ID/Password milta hai.\n- Google Cloud Workspace: Cloud Firestore DB ke liye "Continue with Google (Cloud Firestore DB)" button use karein.\n- Forgot Password: Login card par "Forgot password?" use karein.`,
      })
    );
  }

  // 16. Portal Features / Cloud / Exports / Roles Overview
  if (asksTechOrPortal && !asksAppTourOrAllSections) {
    sections.push(
      localizedText(lang, {
        en: `Complete App Platform & Modules:\n- Dual Persistence: Fast SQLite database (data/mva_campus.db) + Firebase Cloud Firestore sync.\n- Dedicated Workspaces (8 total): Landing Explorer, Google Cloud Workspace, Admin (18 tabs), Wing Head (12 all-editable tabs), Enrollment Staff (5 tabs), Fee Staff (4 tabs), Teacher (13 tabs), Student & Family (15 tabs).\n- Core Tools: Attendance + CSV, Marks + CSV, Homework & Study Notes (with 3 GB upload), Chronosphere Feedback, Fee Ledger & UPI QR checkout, Exams, Timetable, Messages, Printable ID Cards & Receipts, 3D Campus Model, and this Movable AI Robot.`,
        hi: `ऐप के प्रमुख मॉड्यूल और फीचर्स:\n- दोहरा डेटाबेस: SQLite और Firebase Cloud Firestore सिंक।\n- 8 पूर्ण वर्कस्पेस: Landing Explorer, Cloud Workspace, Admin (18 टैब), Wing Head (12 टैब), Enrollment Staff, Fee Staff, Teacher (13 टैब), और Student & Family (15 टैब)।\n- सुविधाएं: अटेंडेंस, अंक/CSV एक्सपोर्ट, 3 GB फ़ाइल अपलोड, क्रोनोस्फीयर, UPI फीस भुगतान, परीक्षा व टाइमटेबल, 3D कैंपस मॉडल और यह AI रोबोट।`,
        hinglish: `App ke Sabhi Modules aur Features:\n- Dual Database: SQLite + Firebase Cloud Firestore.\n- 8 Complete Workspaces: Landing Explorer, Google Cloud Workspace, Admin (18 tabs), Wing Head (12 tabs), Enrollment Staff, Fee Staff, Teacher (13 tabs), aur Student & Family (15 tabs).\n- Tools: Attendance, Marks & Excel/CSV, 3 GB PDF/XLSX upload, Chronosphere, UPI QR Fees, Timetable, Exams, Messages, ID Card, 3D Campus Model, aur ye Movable AI Voice Robot.`,
      })
    );
  }

  // 17. Notices & Events
  if (asksNoticesOrEvents) {
    sections.push(
      `Latest School Notices:\n` +
        (recentNotices.map((n) => `- [${n.priority}] ${n.title} (${n.category} · Audience: ${n.audience})`).join('\n') || '- No active notices') +
        `\nUpcoming Events:\n` +
        (upcomingEvents.map((e) => `- ${e.date} (${e.startTime}): ${e.title} at ${e.location}`).join('\n') || '- No upcoming events scheduled')
    );
  }

  // 18. Live Official Website (https://www.mvaburhanpur.com/) Content Integration
  const strongWebsiteHits = websiteSearch.hits.filter((h) => h.score >= 5);
  if (strongWebsiteHits.length > 0 && (!decoded.isPortalSpecific || sections.length === 0)) {
    const headerLabel = localizedText(lang, {
      en: 'From Official Website (mvaburhanpur.com)',
      hi: 'आधिकारिक वेबसाइट (mvaburhanpur.com) से जानकारी',
      mr: 'अधिकृत वेबसाइटवरून (mvaburhanpur.com) माहिती',
      hinglish: 'Official Website (mvaburhanpur.com) se Verified Info',
    });
    const maxHits = decoded.style === 'detailed' ? 4 : decoded.style === 'short' ? 1 : 2;
    const hitLines = strongWebsiteHits
      .slice(0, maxHits)
      .map((h) => `- ${h.heading}: ${h.snippet}`)
      .join('\n');
    const websiteBlock = `${headerLabel}:\n${hitLines}`;
    const websiteFirstTopics = ['darbaar', 'maharath', 'zenith', 'arts', 'sports', 'tours_events', 'careers', 'alumni', 'media_blog', 'contact', 'disclosure', 'vmat'];
    if (decoded.topics.some((t) => websiteFirstTopics.includes(t))) {
      sections.unshift(websiteBlock);
    } else {
      sections.push(websiteBlock);
    }
  }

  // 19. Help / Greeting / New-User & App-Wide Navigation Summary
  if ((asksHelpOrCapabilities && !asksAppTourOrAllSections) || (sections.length === 0 && intent.suggestedTab)) {
    const activeGuide = getRoleGuide(role, workspaceMode);
    const tabHint = intent.suggestedTabLabel
      ? `Direct Shortcut Ready: Click "Open ${intent.suggestedTabLabel}" below${intent.searchTerm ? ` (filter: "${intent.searchTerm}")` : ''}.`
      : '';
    const sectionListInline = activeGuide.sections
      .slice(0, 8)
      .map((s) => s.label)
      .join(', ');
    sections.push(
      localizedText(lang, {
        en: `Namaste${user ? ` ${user.fullName}` : ''}! I help you with BOTH the entire MVA App (${activeGuide.title}: ${activeGuide.sections.length} sections) AND school info from https://www.mvaburhanpur.com/.\n${tabHint ? `${tabHint}\n` : ''}Ask me anything or say "Open ..." to jump straight there:\n- Your Current Sections (${activeGuide.sections.length}): ${sectionListInline}${activeGuide.sections.length > 8 ? ` + ${activeGuide.sections.length - 8} more (ask "Explain all sections" for the full list!)` : ''}\n- New User Onboarding: Ask "I am a new user — explain all app sections & how to start" or "Take me to Portal Sign In"\n- School Website & Live DB: Ask about Admissions, 2027–28 Fees, 5 Wings, Classes ("Class 10-A"), Teachers ("TCH-05"), 3 GB Uploads, Chronosphere, Hostels, MVA Darbaar, Maharath, or 3D Campus\n- Any Language & Style: English, हिन्दी, Hinglish, मराठी · bullets, short, formal, kids, table, or poem`,
        hi: `नमस्ते${user ? ` ${user.fullName}` : ''}! मैं आपको पूरे MVA ऐप (${activeGuide.title} के सभी ${activeGuide.sections.length} सेक्शन) और https://www.mvaburhanpur.com/ दोनों की पूरी मदद और नेविगेशन दे सकता हूँ।\n${tabHint ? `${tabHint}\n` : ''}आप पूछ सकते हैं:\n- पूरे ऐप की गाइड: "नया यूज़र हूँ, सभी सेक्शन समझाएं" या "Portal Sign In खोलो"\n- आपके मौजूदा सेक्शन: ${sectionListInline}\n- स्कूल व डेटाबेस जानकारी: एडमिशन, 2027–28 फीस, 5 विंग, 60 कक्षाएं, शिक्षक, 3 GB अपलोड, क्रोनोस्फीयर, MVA दरबार, महारथ व 3D कैंपस`,
        mr: `नमस्कार${user ? ` ${user.fullName}` : ''}! मी तुम्हाला संपूर्ण MVA अॅपमधील सर्व विभाग (${activeGuide.sections.length} विभाग) आणि https://www.mvaburhanpur.com/ बद्दल मदत करू शकतो. तुम्ही नवीन वापरकर्ता असल्यास "Explain all app sections" असे विचारा किंवा थेट कोणत्याही विभागात जाण्यासाठी "Open ..." म्हणा.`,
        hinglish: `Namaste${user ? ` ${user.fullName}` : ''}! Main aapki pure MVA App (${activeGuide.title} ke sabhi ${activeGuide.sections.length} sections) aur https://www.mvaburhanpur.com/ dono me poori madad aur direct redirect kar sakta hoon!\n${tabHint ? `${tabHint}\n` : ''}Try karein:\n- Whole App & New User Help: "I am a new user — explain all app sections" ya "Take me to Portal Sign In"\n- Aapke Sections: ${sectionListInline}\n- School & Live DB: Admissions, 2027–28 Fees, 5 Wings, Classes ("Class 10-A"), Teachers ("TCH-05"), 3 GB Upload, Chronosphere, MVA Darbaar, aur 3D Campus`,
      })
    );
  } else if (intent.suggestedTab && intent.explicitNavigate) {
    const activeGuide = getRoleGuide(role, workspaceMode);
    const matchedSection = activeGuide.sections.find((s) => s.id === intent.suggestedTab);
    const label = intent.suggestedTabLabel || matchedSection?.label || intent.suggestedTab;
    sections.push(
      localizedText(lang, {
        en: `Redirecting you to **${label}**: ${matchedSection ? `${matchedSection.summary} (${matchedSection.actionTip})` : 'You can also click the quick-open button below.'}`,
        hi: `सीधा सेक्शन खोल रहा हूँ — **${label}**: ${matchedSection ? matchedSection.summary : 'नीचे दिए बटन से सीधे खोलें।'}`,
        mr: `तुम्हाला **${label}** विभागात नेत आहे: ${matchedSection ? matchedSection.summary : ''}`,
        hinglish: `Direct Redirect — **${label}**: ${matchedSection ? matchedSection.summary : 'Niche diye button par click karke open karein.'}`,
      })
    );
  }

  const matchedAppTopic = sections.length > 0;
  if (!matchedAppTopic) {
    return {
      matchedAppTopic: false,
      reply: localizedText(lang, {
        en: `I can decode any question, search https://www.mvaburhanpur.com/ and our live school database (${counts.students.toLocaleString('en-IN')} students across ${counts.classes} classes, 5 wings, 2027–28 fees, Chronosphere, 3 GB uploads, 3D Campus), and answer in your preferred language & style.\n\nTry asking: "What is MVA Darbaar in 3 bullet points?", "What is Class 10 fee?", "Who teaches Class 10-A?", or ask in Hindi / Hinglish / Marathi!`,
        hi: `मैं आपके किसी भी सवाल को डिकोड करके https://www.mvaburhanpur.com/ और लाइव स्कूल डेटाबेस से आपकी भाषा व स्टाइल में सटीक उत्तर दे सकता हूँ।\n\nउदाहरण: "MVA दरबार क्या है पॉइंट्स में बताएं?", "Class 10 की फीस कितनी है?", "Class 10-A का टीचर कौन है?"`,
        mr: `मी तुमचा कोणताही प्रश्न समजून https://www.mvaburhanpur.com/ आणि शाळेच्या डेटाबेसमधून मराठीत अचूक उत्तर देऊ शकतो. उदाहरणार्थ: "MVA दरबार म्हणजे काय?" किंवा "Class 10 ची फीस किती आहे?"`,
        hinglish: `Main aapke kisi bhi sawal ko decode karke https://www.mvaburhanpur.com/ aur live school DB se aapki language aur style me sahi jawab de sakta hoon.\n\nTry karein: "MVA Darbaar kya hai bullet points me batao?", "Class 10 ki fee kitni hai?", ya "Class 10-A ke teacher kaun hain?"`,
      }),
    };
  }

  return {
    matchedAppTopic: true,
    reply: formatFallbackReplyByStyle(sections, decoded, user),
  };
}

async function generateWithToolsAndRetry(
  ai: GoogleGenAI,
  model: string,
  systemInstruction: string,
  initialContents: Array<{ role: string; parts: Array<Record<string, any>> }>,
  db: DatabaseSync,
  authedUser: AssistantUserContext | null,
  snapshot: ReturnType<typeof gatherLivePortalSnapshot>
): Promise<string | null> {
  const contents: Array<any> = [...initialContents];

  for (let step = 0; step < 4; step++) {
    let response: any = null;
    let lastErr: unknown;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        response = await ai.models.generateContent({
          model,
          contents,
          config: {
            systemInstruction,
            tools: [{ functionDeclarations: PORTAL_TOOL_DECLARATIONS }],
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        });
        break;
      } catch (err: any) {
        lastErr = err;
        const status = Number(err?.status || err?.code || 0);
        if (status >= 400 && status < 500 && status !== 429) {
          throw err;
        }
        if (attempt === 0) {
          await new Promise((resolve) => setTimeout(resolve, 400));
        }
      }
    }

    if (!response) throw lastErr;

    const functionCalls = response.functionCalls;
    const modelContent = response.candidates?.[0]?.content;

    if (Array.isArray(functionCalls) && functionCalls.length > 0 && modelContent) {
      contents.push(modelContent);
      const responseParts = await Promise.all(
        functionCalls.map(async (fc: any) => ({
          functionResponse: {
            id: fc.id,
            name: fc.name,
            response: {
              result: await executePortalToolCall(fc.name, fc.args, db, authedUser, snapshot),
            },
          },
        }))
      );
      contents.push({ role: 'user', parts: responseParts });
      continue;
    }

    const txt = response.text?.trim();
    if (txt) return txt;
    break;
  }

  return null;
}

let rejectedGeminiKey: string | null = null;

export async function handleAssistantAsk(
  req: Request,
  res: Response,
  deps: {
    db: DatabaseSync;
    verifyToken: (token: string) => { userId: number } | null;
    parseCookies: (req: Request) => Record<string, string>;
  }
): Promise<void> {
  const { db, verifyToken, parseCookies } = deps;
  const { query, question, message, role: requestedRole, workspaceMode, language: preferredLang, history } = req.body as {
    query?: string;
    question?: string;
    message?: string;
    role?: string;
    workspaceMode?: string;
    language?: string;
    history?: HistoryTurn[];
  };

  const q = (query || question || message || '').trim();
  if (!q) {
    res.status(400).json({ error: 'Please type or speak a question for the MVA Assistant.' });
    return;
  }

  let authedUser: AssistantUserContext | null = null;
  try {
    const cookies = parseCookies(req);
    const bearer = req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.slice(7) : '';
    const token = bearer || cookies['mva_session'];
    if (token) {
      const payload = verifyToken(token);
      if (payload?.userId) {
        const row = db
          .prepare(`
            SELECT u.id, u.username, u.role, u.fullName, u.assignedClassId, u.wingId, u.designation,
                   CASE WHEN c.id IS NOT NULL THEN (c.name || ' - ' || c.section) ELSE NULL END AS assignedClassName,
                   w.name AS wingName, w.gradeRangeLabel AS wingGradeRange
            FROM users u
            LEFT JOIN classes c ON c.id = u.assignedClassId
            LEFT JOIN wings w ON w.id = u.wingId
            WHERE u.id = ? AND u.status = 'ACTIVE'
          `)
          .get(payload.userId) as AssistantUserContext | undefined;
        if (row) {
          authedUser = row;
        }
      }
    }
  } catch {
    authedUser = null;
  }

  const decoded = decodeUserQuestion(q, preferredLang);
  const detectedLang = decoded.language;
  const effectiveRole = authedUser?.role || requestedRole || 'GUEST';
  const intent = detectPortalIntent(q, effectiveRole, workspaceMode);
  const snapshot = gatherLivePortalSnapshot(db, q, authedUser);
  const websiteSearch = await searchMvaWebsite(decoded);
  const concierge = buildAppConciergeReply(q, decoded, effectiveRole, authedUser, intent, snapshot, websiteSearch, workspaceMode);
  const relevantWebsiteSources =
    decoded.isPortalSpecific && decoded.topics.length === 1 && decoded.topics[0] === 'general_school_info'
      ? []
      : websiteSearch.sources;

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const hasUsableGeminiKey = Boolean(
    apiKey &&
      apiKey !== 'MY_GEMINI_API_KEY' &&
      apiKey !== rejectedGeminiKey &&
      apiKey.length >= 16
  );

  let geminiNotice: string | null = null;

  if (hasUsableGeminiKey && apiKey) {
    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const systemInstruction = buildSystemInstruction(effectiveRole, decoded, snapshot, websiteSearch, workspaceMode);
      const validHistory = Array.isArray(history)
        ? history
            .filter((t) => t && (t.role === 'user' || t.role === 'assistant') && typeof t.text === 'string' && t.text.trim().length > 0)
            .slice(-16)
            .map((t) => ({
              role: (t.role === 'assistant' ? 'model' : 'user') as 'user' | 'model',
              parts: [{ text: t.text.trim() }],
            }))
        : [];

      const contents = [...validHistory, { role: 'user', parts: [{ text: q }] }];
      const replyText = await generateWithToolsAndRetry(
        ai,
        'gemini-4-hydrogen',
        systemInstruction,
        contents,
        db,
        authedUser,
        snapshot
      );

      if (replyText) {
        res.json({
          reply: replyText,
          detectedLanguage: detectedLang,
          decodedQuestion: {
            language: decoded.languageLabel,
            style: decoded.style,
            topics: decoded.topics,
          },
          websiteSources: relevantWebsiteSources,
          source: 'gemini-4-hydrogen',
          suggestedTab: intent.explicitNavigate ? intent.suggestedTab : null,
          actionTab: intent.suggestedTab,
          actionTabLabel: intent.suggestedTabLabel,
          searchTerm: intent.searchTerm,
        });
        return;
      }
    } catch (err: any) {
      const msg = String(err?.message || 'Gemini service unavailable');
      const status = Number(
        err?.status || err?.code || (msg.includes('401') ? 401 : msg.includes('403') ? 403 : msg.includes('429') ? 429 : 500)
      );

      if (
        status === 400 ||
        status === 401 ||
        status === 403 ||
        msg.includes('API_KEY_INVALID') ||
        msg.includes('API key not valid') ||
        msg.includes('ACCESS_TOKEN_TYPE_UNSUPPORTED') ||
        msg.includes('PERMISSION_DENIED')
      ) {
        rejectedGeminiKey = apiKey;
        geminiNotice = localizedText(detectedLang, {
          en: 'To unlock open-ended general AI answers outside the school portal, add a valid Gemini API key in Settings > Secrets.',
          hi: 'स्कूल पोर्टल से बाहर के सामान्य AI प्रश्नों के लिए कृपया Settings > Secrets में एक मान्य Gemini API कुंजी जोड़ें।',
          hinglish: 'School portal se bahar ke open-ended general questions ke liye Settings > Secrets me valid Gemini API key add karein.',
        });
      } else if (status === 429 || msg.includes('RESOURCE_EXHAUSTED')) {
        geminiNotice = 'Gemini API quota limit reached. Please check your quota or billing in Settings > Secrets.';
      } else {
        geminiNotice = `Gemini service is temporarily unavailable right now (${status}).`;
      }
    }
  }

  if (concierge.matchedAppTopic) {
    res.json({
      reply: concierge.reply,
      detectedLanguage: detectedLang,
      decodedQuestion: {
        language: decoded.languageLabel,
        style: decoded.style,
        topics: decoded.topics,
      },
      websiteSources: relevantWebsiteSources,
      source: websiteSearch.hits.length > 0 && relevantWebsiteSources.length > 0 ? 'mva-website-and-database' : 'mva-live-database',
      suggestedTab: intent.explicitNavigate ? intent.suggestedTab : null,
      actionTab: intent.suggestedTab,
      actionTabLabel: intent.suggestedTabLabel,
      searchTerm: intent.searchTerm,
    });
    return;
  }

  res.json({
    reply: `${concierge.reply}${geminiNotice ? `\n\n${geminiNotice}` : ''}`,
    detectedLanguage: detectedLang,
    decodedQuestion: {
      language: decoded.languageLabel,
      style: decoded.style,
      topics: decoded.topics,
    },
    websiteSources: relevantWebsiteSources,
    source: 'app-guidance',
    suggestedTab: intent.explicitNavigate ? intent.suggestedTab : null,
    actionTab: intent.suggestedTab,
    actionTabLabel: intent.suggestedTabLabel,
    searchTerm: intent.searchTerm,
  });
}
