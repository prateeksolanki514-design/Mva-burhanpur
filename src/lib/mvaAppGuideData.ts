export interface AppSectionDescriptor {
  id: string;
  label: string;
  summary: string;
  actionTip: string;
}

export interface RolePortalDescriptor {
  roleKey: string;
  title: string;
  audience: string;
  howToLogin: string;
  highlights: string;
  sections: AppSectionDescriptor[];
}

export const APP_SECTIONS_BY_ROLE: Record<string, RolePortalDescriptor> = {
  GUEST: {
    roleKey: 'GUEST',
    title: 'Landing Page & Visitor Explorer',
    audience: 'New users, prospective parents, visitors, and anyone before signing in',
    howToLogin:
      'Enter your assigned Username / School ID & Password in the top-right Portal Sign In card, or click "Continue with Google (Cloud Firestore DB)" for Google Cloud access. Use "Forgot password?" on the login card if you forgot your credentials.',
    highlights:
      'Explore the systematic Google Earth 3D Campus Island, School Photos, Role Portals showcase, Student Directory info, UPI Fee Checkout preview, CBSE Disclosure & 2027–28 Admissions Guide, and Portal Sign In.',
    sections: [
      {
        id: 'guest:top',
        label: 'Home & Navigation Bar',
        summary: 'Top navigation capsule, dark/light theme switcher, notifications bell, and quick Portal Sign In button.',
        actionTip: 'Use the top bar to jump across Portals, Students, Academics, Online Fees, Campus 3D, and CBSE & Admissions.',
      },
      {
        id: 'guest:campus',
        label: 'Live 3D Campus Island',
        summary: 'Interactive systematic 3D model of Macro Vision Academy Burhanpur with map-style building headlines, 10 camera presets, 3 lighting modes (Bright Daylight, Golden Sun, Evening Campus), spin/pause, and reset.',
        actionTip: 'Drag to orbit or click any building headline across Main Block, Vision Petals, Vision Mantra (Class 1–5 Academic Wing), Swad Sansad, White House, Marble Taj Dome, Academy Ground, Udaan Wing, Passion Hostel, Divine Girls Hostel & Academic Wing, Vision Vista (Staff Stay & Girls Classes), and Josh Club.',
      },
      {
        id: 'guest:tour',
        label: '3D Campus Guided Tour',
        summary: 'Automated cinematic camera tour moving smoothly across all campus landmarks with live captions.',
        actionTip: 'Click "Tour" below the 3D island to start or stop the guided aerial tour.',
      },
      {
        id: 'guest:photos',
        label: 'Google Earth Campus Photos',
        summary: 'Real aerial and campus photography carousel covering buildings, turfs, labs, and monuments.',
        actionTip: 'Click "School Photos" above the 3D viewport to toggle between Live 3D Island and campus photographs.',
      },
      {
        id: 'guest:login',
        label: 'Portal Sign In Card',
        summary: 'Sign in with your School ID (Admin, Wing Head, Enrollment Staff, Fee Staff, Teacher, or Student/Family) or with Google Cloud Firestore DB.',
        actionTip: 'Enter your assigned Username / School ID and Password, or click Continue with Google.',
      },
      {
        id: 'guest:forgot-password',
        label: 'Forgot Password Helper',
        summary: 'Submit a password reset request with your Username / School ID and registered phone number.',
        actionTip: 'Click "Forgot password?" on the Sign In card to open the reset request form.',
      },
      {
        id: 'guest:portals',
        label: 'Campus Role & Academic Hubs',
        summary: 'Overview cards for Student & Family Hub, Class Teacher Workspace, Smart Search & AI Navigator, and School Administration.',
        actionTip: 'Click any role card CTA (Open Student Sign In, Faculty Sign In, Get Started, Admin Sign In) to jump right to Sign In.',
      },
      {
        id: 'guest:student-directory',
        label: 'Student Directory & Enrollment Info',
        summary: 'Shows indexed school roster strength across 60 sections (Classes 1A–12E) and Enrollment Staff / Student login guidance.',
        actionTip: 'New students receive their School ID and password from Enrollment Staff or their Class Teacher.',
      },
      {
        id: 'guest:academics',
        label: 'Academics & Portal Modules Showcase',
        summary: 'Highlights marks tracking, attendance streaks, 3 GB homework/notes uploads, Chronosphere lab reels, and school governance.',
        actionTip: 'Review what teachers, parents, and administrators can do once logged in.',
      },
      {
        id: 'guest:online-fees',
        label: 'Verified Online Fee Checkout Preview',
        summary: 'Explains 0% surcharge UPI QR & UTR payment via PhonePe, Google Pay, Paytm, and BHIM with server-verified amounts.',
        actionTip: 'Click "Pay Fees" or "Fees Staff Sign In" to jump directly to sign-in.',
      },
      {
        id: 'guest:cbse-disclosure',
        label: 'MVA Campus Guide, CBSE Disclosure & 2027–28 Admissions',
        summary: 'Complete official school guide: CBSE Affiliation No. 1030178, School Code 50156, 2027–28 tuition & hostel fees, V-MAT test dates, 5 Wings, Hostels, Swad Sansad, and All Is Well Hospital.',
        actionTip: 'Scroll here anytime—even without logging in—for official school disclosure and admissions details.',
      },
    ],
  },

  CLOUD_MEMBER: {
    roleKey: 'CLOUD_MEMBER',
    title: 'Google Cloud Firestore Workspace',
    audience: 'Users signed in via "Continue with Google (Cloud Firestore DB)"',
    howToLogin:
      'Click "Continue with Google (Cloud Firestore DB)" on the Sign In card. You can switch back to School ID Sign In anytime from the top bar or sidebar.',
    highlights:
      'Cloud-synced workspace powered by Firebase Authentication & Firestore for Students DB, Fee Ledger, Cloud Notices, and Profile & Cloud Notes.',
    sections: [
      {
        id: 'cloud:students',
        label: 'Cloud Students DB',
        summary: 'Browse, add, and manage student directory records synced to Cloud Firestore.',
        actionTip: 'Search or update student entries in real time across devices.',
      },
      {
        id: 'cloud:fees',
        label: 'Cloud Fee Ledger',
        summary: 'Track school fee invoices, statuses, and payment logs in Cloud Firestore.',
        actionTip: 'Review fee records and cloud settlement status.',
      },
      {
        id: 'cloud:notices',
        label: 'Cloud Notices',
        summary: 'Read and post cloud-synced campus circulars and announcements.',
        actionTip: 'Check pinned school notices or publish cloud announcements if authorized.',
      },
      {
        id: 'cloud:records',
        label: 'Profile & Cloud Notes',
        summary: 'Manage your Google Cloud user profile and save private or shared cloud study notes.',
        actionTip: 'View your Google account role and manage synced notes.',
      },
      {
        id: 'cloud:school-login',
        label: 'Switch to School ID Sign In',
        summary: 'Returns to the main Portal Sign In screen to log in with an assigned Admin, Wing Head, Teacher, Staff, or Student School ID.',
        actionTip: 'Use this whenever you want full homeroom marks, attendance registers, 3 GB vault, or role dashboards.',
      },
    ],
  },

  ADMIN: {
    roleKey: 'ADMIN',
    title: 'Principal & System Administrator Portal',
    audience: 'School Admin / Principal / IT Governance',
    howToLogin: 'Sign in with your Administrator Username / School ID and password.',
    highlights:
      'Full 18-section campus command center covering all 5 Wings, 96 sections, 3,950+ students, staff accounts, fees, 3 GB academic uploads, audit logs, cloud DB sync, and school branding.',
    sections: [
      { id: 'overview', label: 'Overview', summary: 'Live KPIs for students, teachers, fees collected/pending, attendance anomalies, pending UTR checks, and class-wise stats.', actionTip: 'Start here for an executive pulse of the campus.' },
      { id: 'student-directory', label: 'Add & List Students', summary: 'Admit students, shift/segregate classes while preserving full academic & dual-homeroom history, edit every profile field, bulk import/export CSV, and print ID cards/slips.', actionTip: 'Filter by class, mode, or login status and edit or shift any student.' },
      { id: 'enrollment-staff', label: 'Enrollment Staff', summary: 'Create, edit, reset passwords for, and manage Enrollment Desk accounts.', actionTip: 'Assign and manage ENR staff credentials.' },
      { id: 'fee-staff', label: 'Fees Staff', summary: 'Create, edit, and manage Fees Desk staff accounts.', actionTip: 'Control FEE staff portal access and status.' },
      { id: 'wings', label: 'Wing Heads & Buildings', summary: 'Oversee the 5 campus Wings (Mantra 1–5, Petal 6–8, Paradise 9–10 Boys, Divine 6–12 Girls, Udaan 11–12 Boys) and assign/edit Wing Head accounts.', actionTip: 'Click any wing to update its Head credentials and scope.' },
      { id: 'classes', label: 'Classes & Homeroom Teachers', summary: 'View all 96 sections across Classes 1–12, assign homeroom teachers, manage room numbers, and inspect class strength.', actionTip: 'Ensure 1-to-1 Class Teacher assignment across sections.' },
      { id: 'users', label: 'Faculty & Accounts', summary: 'Complete directory of teachers and institutional user accounts with password reset and activation controls.', actionTip: 'Manage faculty profiles and login credentials.' },
      { id: 'fees', label: 'Fee Ledger', summary: 'Create class-wide or individual invoices, verify student/family UTR payments, approve/reject proofs, export CSV, and print receipts.', actionTip: 'Filter by Pending Verification to clear UPI payments fast.' },
      { id: 'homework', label: 'Homework (3 GB Uploads)', summary: 'Publish, edit, and attach PDF/XLSX/DOCX/video files up to 3 GB across classes and subjects.', actionTip: 'Select a class and attach up to 3 GB files.' },
      { id: 'notes', label: 'Study Notes (3 GB Uploads)', summary: 'Upload and curate digital study notes libraries with large 3 GB PDF, Excel, presentation, or video attachments.', actionTip: 'Share chapter-wise resources with any section.' },
      { id: 'notices', label: 'Notice Board', summary: 'Publish school-wide or audience-targeted circulars with priority badges and large file attachments.', actionTip: 'Pin urgent circulars to all dashboards.' },
      { id: 'timetable', label: 'Timetable', summary: 'Manage weekly period schedules, timings, rooms, and assigned teachers across all 96 sections.', actionTip: 'Pick any class to add or edit periods.' },
      { id: 'gallery', label: 'Campus Gallery', summary: 'Curate and upload official campus event photography and highlights.', actionTip: 'Keep gallery albums updated for parents and students.' },
      { id: 'calendar', label: 'School Calendar', summary: 'Schedule academic events, exams, holidays, V-MAT dates, and celebrations.', actionTip: 'Add upcoming campus dates visible across all roles.' },
      { id: 'activity', label: 'Activity Logs', summary: 'Real-time security audit trail of logins, UTR verifications, class shifts, uploads, and administrative edits.', actionTip: 'Monitor who changed what and when.' },
      { id: 'mva-campus', label: 'MVA Campus Guide', summary: 'Interactive CBSE Public Disclosure, 2027–28 fees, wings, hostels, leadership, and Swad Sansad reference.', actionTip: 'Quick reference for institutional facts.' },
      { id: 'cloud-db', label: 'Cloud Database', summary: 'Inspect SQLite database tables and sync or backup data with Cloud Firestore.', actionTip: 'Run JSON backups or inspect cloud DB health.' },
      { id: 'branding', label: 'School Branding', summary: 'Edit school name, motto, CBSE affiliation, academic year, official phone/email, merchant UPI ID, payee name, and logo.', actionTip: 'Update official UPI ID or school profile settings cleanly.' },
    ],
  },

  WING_HEAD: {
    roleKey: 'WING_HEAD',
    title: 'Wing Head Leadership Portal',
    audience: 'Building Wing Heads / Deputy Principals (Mantra, Petal, Paradise, Divine, Udaan)',
    howToLogin: 'Sign in with your assigned Wing Head ID (e.g., WH-MANTRA, WH-PETAL, WH-PARADISE, WH-DIVINE, WH-UDAAN) and password.',
    highlights:
      'Complete editable control over everything in your Wing: Classes & Teachers, Wing Teacher Login Credentials, Adding & Shifting Students across sections (both old and new homeroom teachers retain access!), Student Login Credentials, Homework, 3 GB Notes, Exams, Notices, Timetable, Calendar, and Gallery.',
    sections: [
      { id: 'overview', label: 'Wing Overview', summary: 'Live metrics for your wing only: sections, teachers, students, attendance %, academic score %, and pending items.', actionTip: 'Monitor wing performance at a glance.' },
      { id: 'classes', label: 'Classes & Sections', summary: 'Create, edit, or delete wing sections, set room numbers, and assign homeroom teachers.', actionTip: 'Manage every section inside your wing.' },
      { id: 'teachers', label: 'Wing Teachers', summary: 'View all teachers in your wing, add new teachers, edit designation/qualification/phone, assign classes, and set/reset teacher login usernames & passwords.', actionTip: 'Set or reset a teacher portal password anytime right here.' },
      { id: 'students', label: 'Wing Students & Section Shift', summary: 'Browse, add, and fully edit students in your wing (including guardian contact details), issue student credentials (used by both students and parents), and shift/transfer students between sections (both old and new homeroom teachers retain access to historical & updated records).', actionTip: 'Use Shift Class to move a student cleanly while preserving full history.' },
      { id: 'homework', label: 'Wing Homework', summary: 'Create, edit, and delete homework across wing classes with up to 3 GB file attachments.', actionTip: 'Upload PDFs, XLSX worksheets, or lecture clips.' },
      { id: 'notes', label: 'Wing Study Notes', summary: 'Create, edit, and organize chapter study notes with up to 3 GB PDF/XLSX/DOCX/video uploads.', actionTip: 'Keep study material updated for all grades in your wing.' },
      { id: 'exams', label: 'Exam Datesheet', summary: 'Add, edit, and delete exam schedules, halls, timings, and max marks for wing classes.', actionTip: 'Publish test and terminal exam schedules for your wing.' },
      { id: 'notices', label: 'Notice Board', summary: 'Publish, edit, and manage wing-targeted or school-wide notices with attachments.', actionTip: 'Communicate circulars directly to your wing.' },
      { id: 'timetable', label: 'Wing Timetable', summary: 'Add, edit, and delete period-by-period weekly timetables for every class in your wing.', actionTip: 'Select a class section and edit any period slot.' },
      { id: 'calendar', label: 'School Calendar', summary: 'Add, edit, and manage wing and school calendar events.', actionTip: 'Schedule PTM, assemblies, or wing competitions.' },
      { id: 'gallery', label: 'Campus Gallery', summary: 'Add, edit, and curate photos from your wing activities and events.', actionTip: 'Highlight wing student achievements.' },
      { id: 'mva-campus', label: 'MVA Campus Guide', summary: 'Official school guide, wing breakdown, fees, and CBSE disclosure reference.', actionTip: 'Quick reference for parent inquiries.' },
    ],
  },

  ENROLLMENT_STAFF: {
    roleKey: 'ENROLLMENT_STAFF',
    title: 'Enrollment & Admissions Desk Portal',
    audience: 'Enrollment Officers / Admission Desk Staff (ENR-...)',
    howToLogin: 'Sign in with your assigned Enrollment Staff ID (e.g., ENR-01) and password.',
    highlights:
      'Dedicated admission, roster indexing, bulk CSV import/export, student login issuance, and lossless student section shifting.',
    sections: [
      { id: 'student-directory', label: 'Add & List Students', summary: 'Admit new students with auto-generated IDs & roll numbers, set initial login username/password, edit complete student profiles, shift classes/sections preserving history, import/export bulk CSV, and print credential slips or ID cards.', actionTip: 'Use this tab to enroll new students and issue their portal logins.' },
      { id: 'classes', label: 'Classes & Sections', summary: 'View capacity, student counts, room numbers, and assigned homeroom teachers across all 96 sections before placing new students.', actionTip: 'Check section strength before assigning a new admission.' },
      { id: 'notices', label: 'Notice Board', summary: 'Read official circulars and admission announcements.', actionTip: 'Stay synced with admission dates and deadlines.' },
      { id: 'calendar', label: 'School Calendar', summary: 'Track V-MAT test dates, entrance schedules, and academic events.', actionTip: 'Verify upcoming assessment dates for parents.' },
      { id: 'mva-campus', label: 'MVA Campus Guide', summary: 'Official CBSE disclosure, 2027–28 fee sheet, hostels, and admission helpline guide.', actionTip: 'Share accurate fee and campus information with new families.' },
    ],
  },

  FEE_STAFF: {
    roleKey: 'FEE_STAFF',
    title: 'Fees & Accounts Desk Portal',
    audience: 'Fees Management Staff / Accounts Team (FEE-...)',
    howToLogin: 'Sign in with your assigned Fee Staff ID (e.g., FEE-01) and password.',
    highlights:
      'Centralized fee ledger management, bulk class invoice issuance, UTR payment proof verification, printable official receipts, and Excel/CSV reconciliation.',
    sections: [
      { id: 'fees', label: 'Fee Ledger & UTR Desk', summary: 'View all student invoices, filter by Paid / Pending / Overdue / Pending Verification, verify or reject parent UPI UTR submissions, create class-wide or single invoices, export CSV, and print official receipts.', actionTip: 'Check "Pending Verification" first to approve parent UPI UTR payments.' },
      { id: 'notices', label: 'Notice Board', summary: 'View school notices and fee circulars.', actionTip: 'Track fee due-date circulars and campus alerts.' },
      { id: 'calendar', label: 'School Calendar', summary: 'Check academic terms and fee schedule milestones.', actionTip: 'View upcoming term events.' },
      { id: 'mva-campus', label: 'MVA Campus Guide', summary: 'Reference 2027–28 tuition/hostel fee presets and UPI merchant details.', actionTip: 'Cross-check official fee presets by grade.' },
    ],
  },

  TEACHER: {
    roleKey: 'TEACHER',
    title: 'Class Teacher & Faculty Portal',
    audience: 'Homeroom Class Teachers (TCH-01 to TCH-96)',
    howToLogin: 'Sign in with your Teacher ID (e.g., TCH-01) and the password assigned by Admin or your Wing Head.',
    highlights:
      'Manage your assigned homeroom class plus any shifted students linked to you: mark daily attendance, upload marks/CSV, grade Chronosphere AI/Robotics tracks, upload up to 3 GB PDF/XLSX/video homework & notes, and message parents.',
    sections: [
      { id: 'overview', label: 'Overview', summary: 'Homeroom snapshot: class strength, attendance %, average marks %, pending homework/notices, and Chronosphere progress.', actionTip: 'Check your daily homeroom summary immediately after sign-in.' },
      { id: 'class-students', label: 'Class Students (incl. Shifted Dual Access)', summary: 'Manage students in your assigned class AND view/edit shifted-out or newly transferred students with full prior-class academic history badge. Also set/reset student login credentials and print student dossiers.', actionTip: 'If a student was transferred in or out of your section, click View Academic History to see their full old-class & new-class records.' },
      { id: 'teacher-attendance', label: 'Daily Attendance', summary: 'Mark Present, Absent, or Late for every student on any date and export CSV attendance sheets.', actionTip: 'Submit attendance in seconds with bulk-present controls.' },
      { id: 'marks', label: 'Marks & CSV', summary: 'Enter subject marks manually or bulk upload CSV score sheets across exams, and inspect old-class marks for transferred students.', actionTip: 'Export or import class marks cleanly via CSV.' },
      { id: 'chronosphere', label: 'Chronosphere Lab Feedback', summary: 'Log AI, Robotics, iMac Coding, Drone & Design Innovation scores (/100), star ratings (1–5), proficiency level, and mentor remarks per student.', actionTip: 'Submit practical lab assessments for your students.' },
      { id: 'homework', label: 'Homework (Up to 3 GB Upload)', summary: 'Assign homework with due dates, priority, and attach large PDF, XLSX, DOCX, or video files up to 3 GB.', actionTip: 'Attach large worksheets or video walkthroughs cleanly.' },
      { id: 'notes', label: 'Study Notes (Up to 3 GB Upload)', summary: 'Build a chapter-wise Study Notes Library with PDF, Excel (.xlsx), PPTX, ZIP, or video files up to 3 GB per file.', actionTip: 'Share reusable revision packs with your class.' },
      { id: 'exams', label: 'Exam Timetable', summary: 'View scheduled exam dates, halls, durations, and max marks for your class.', actionTip: 'Keep students informed of upcoming exam dates.' },
      { id: 'timetable', label: 'Timetable', summary: 'View weekly Monday–Saturday period schedule, rooms, and subjects for your homeroom class.', actionTip: 'Review period timings and subject allocations.' },
      { id: 'messages', label: 'Messages', summary: 'Send direct messages and attachments to parents or guardians of students in your class.', actionTip: 'Follow up with parents on attendance or academic progress.' },
      { id: 'notices', label: 'Notice Board', summary: 'Read official school/wing circulars and attach/view documents.', actionTip: 'Stay updated on circulars from Admin & Wing Heads.' },
      { id: 'gallery', label: 'Campus Gallery', summary: 'Browse and enjoy campus photography and event albums.', actionTip: 'Explore recent campus highlights.' },
      { id: 'mva-campus', label: 'MVA Campus Guide', summary: 'Official CBSE disclosure, 2027–28 fees, wings, hostels, and leadership reference.', actionTip: 'Look up official school facts during parent calls.' },
    ],
  },

  FAMILY: {
    roleKey: 'FAMILY',
    title: 'Student & Family Portal',
    audience: 'Students & Parents/Guardians signing in with Student Admission No.',
    howToLogin: 'Parents and students sign in together using the Student Admission Number (e.g. 14772 or MVA15613) and password (defaulting to current section name, or custom password issued by Enrollment Staff, Wing Head, or Class Teacher). Separate Parent IDs are not needed.',
    highlights:
      'One-stop child journey dashboard across 15 sections: Dashboard, Exam Marks & Report Card, Chronosphere Lab, Attendance Heatmap, UPI QR/UTR Fee Checkout, 3 GB Homework & Notes Downloads, Exams, Timetable, Teacher Messages, Notices, Gallery, Calendar, Campus Guide, and Printable ID Card.',
    sections: [
      { id: 'overview', label: 'Dashboard', summary: 'At-a-glance academic average, attendance %, pending fees, latest marks, homework, and notices for the student and family.', actionTip: 'Check daily attendance, latest marks, and due fee balance right away.' },
      { id: 'academics', label: 'Marks & Report', summary: 'Subject-by-subject exam marks, grades, class history (if shifted sections), and printable academic report card.', actionTip: 'Inspect exam scores and download/print your report summary.' },
      { id: 'chronosphere', label: 'Chronosphere Lab', summary: 'View AI, Robotics, iMac Coding, and Innovation project ratings, scores (/100), proficiency badges, and mentor remarks.', actionTip: 'Track hands-on tech skills beyond textbook exams.' },
      { id: 'attendance', label: 'Attendance Record', summary: 'Daily attendance log, present/absent/late breakdown, percentage indicator, and monthly status history.', actionTip: 'Monitor attendance consistency throughout the session.' },
      { id: 'fees', label: 'Fee Status & UPI Checkout', summary: 'Review itemized fee invoices, scan dynamic UPI QR (PhonePe, GPay, Paytm, BHIM at 0% surcharge), submit 12-digit UTR reference, and print official paid receipts.', actionTip: 'Click Pay Now on any pending invoice to open instant UPI QR checkout.' },
      { id: 'homework', label: 'Homework', summary: 'View subject homework, due dates, priority tags, and download attached PDF/XLSX/video files up to 3 GB.', actionTip: 'Download teacher worksheets directly from each assignment.' },
      { id: 'notes', label: 'Study Notes', summary: 'Browse chapter-wise teacher study notes and download large PDF, Excel, PPT, or video packs.', actionTip: 'Use filters by subject to revise quickly before exams.' },
      { id: 'exams', label: 'Exam Timetable', summary: 'Upcoming exam dates, start times, durations, rooms/halls, and maximum marks.', actionTip: 'Check exam halls and timings ahead of test days.' },
      { id: 'timetable', label: 'Class Timetable', summary: 'Full Monday–Saturday period schedule with teacher names and room numbers.', actionTip: 'Plan daily books and lab sessions easily.' },
      { id: 'messages', label: 'Teacher Messages', summary: 'Direct inbox and messaging thread with your Class Teacher.', actionTip: 'Send a quick note to your homeroom teacher anytime.' },
      { id: 'notices', label: 'Notice Board', summary: 'Official school and wing circulars, holidays, event notices, and downloadable PDFs.', actionTip: 'Check pinned circulars regularly.' },
      { id: 'gallery', label: 'Campus Gallery', summary: 'Browse campus life, science fairs, sports, and celebration photos.', actionTip: 'Explore student activity highlights.' },
      { id: 'calendar', label: 'School Calendar', summary: 'Month-by-month academic calendar with holidays, exams, V-MAT, and cultural events.', actionTip: 'Never miss a PTM or school event.' },
      { id: 'mva-campus', label: 'MVA Campus Guide', summary: 'Official CBSE disclosure, 2027–28 fees, wings, hostels, Swad Sansad, and contact details.', actionTip: 'View official campus policies and helpline numbers.' },
      { id: 'profile', label: 'Profile & ID Card', summary: 'View complete student/guardian dossier, APAAR/PEN/hostel details, printable Digital ID Card, and self-service Change Password.', actionTip: 'Print your School ID Card or update your portal password here.' },
    ],
  },
};

export function resolveRoleGuideKey(role: string | null | undefined, workspaceMode?: string): string {
  if (workspaceMode === 'CLOUD' || role === 'CLOUD_MEMBER') return 'CLOUD_MEMBER';
  const r = String(role || 'GUEST').toUpperCase();
  if (r === 'ADMIN') return 'ADMIN';
  if (r === 'WING_HEAD') return 'WING_HEAD';
  if (r === 'ENROLLMENT_STAFF') return 'ENROLLMENT_STAFF';
  if (r === 'FEE_STAFF') return 'FEE_STAFF';
  if (r === 'TEACHER') return 'TEACHER';
  if (r === 'STUDENT') return 'FAMILY';
  return 'GUEST';
}

export function getRoleGuide(role: string | null | undefined, workspaceMode?: string): RolePortalDescriptor {
  return APP_SECTIONS_BY_ROLE[resolveRoleGuideKey(role, workspaceMode)] || APP_SECTIONS_BY_ROLE.GUEST;
}

export const ALL_ROLE_PORTAL_SUMMARIES: Array<{ role: string; whoUsesIt: string; keyCapabilities: string }> = [
  {
    role: 'Landing Page (Before Login)',
    whoUsesIt: 'New users, parents, visitors',
    keyCapabilities: '3D Campus Island (8 views, 3 lighting modes, Tour, School Photos), Portal Sign In, Google Cloud login, Forgot Password, CBSE Disclosure & 2027–28 Fee Guide.',
  },
  {
    role: 'Student & Family Portal (15 sections)',
    whoUsesIt: 'Students & Parents via Student Admission No.',
    keyCapabilities: 'Parents access all child information directly using the Student Admission Number Login: Dashboard, Marks & Report Card, Chronosphere Lab, Attendance, UPI QR/UTR Fee Checkout & Receipts, Homework & Study Notes (3 GB downloads), Exams, Timetable, Teacher Messages, Notices, Gallery, Calendar, Campus Guide, Printable ID Card & Password Change.',
  },
  {
    role: 'Teacher Portal (13 sections)',
    whoUsesIt: 'Homeroom Class Teachers (TCH-01..TCH-96)',
    keyCapabilities: 'Homeroom Overview, Class Students (including shifted old+new student continuity), Daily Attendance + CSV, Marks & CSV, Chronosphere Lab Grading, 3 GB Homework & Notes Uploads, Exams, Timetable, Student & Family Messages, Notices, Gallery, Campus Guide.',
  },
  {
    role: 'Wing Head Portal (12 sections)',
    whoUsesIt: '5 Building Wing Heads (WH-MANTRA..WH-UDAAN)',
    keyCapabilities: 'Full editable Wing Hub: Classes & Sections, Wing Teachers (set/reset teacher login & edit details), Wing Students (add/edit/shift section keeping dual old+new homeroom access & issue student credentials), Homework, 3 GB Study Notes, Exams, Notices, Timetable, Calendar, Gallery.',
  },
  {
    role: 'Enrollment Staff Portal (5 sections)',
    whoUsesIt: 'Admissions & Enrollment Desk (ENR-...)',
    keyCapabilities: 'Add & List Students with APAAR/PEN/guardian contact/hostel/transport details, generate student logins, lossless Class Shifting, bulk CSV import/export, printable ID Cards/Slips, Classes strength view, Notices, Calendar.',
  },
  {
    role: 'Fee Staff Portal (4 sections)',
    whoUsesIt: 'Accounts & Fee Desk (FEE-...)',
    keyCapabilities: 'Fee Ledger, approve/reject student/family UPI UTR proofs, issue single/class invoices, print receipts, CSV export, Notices, Calendar.',
  },
  {
    role: 'Admin Portal (18 sections)',
    whoUsesIt: 'Principal / School Administrator',
    keyCapabilities: 'Full institution control: Student Logins, Enrollment/Fee/Wing Head/Faculty accounts, Classes, Fee Ledger, 3 GB Homework/Notes, Notices, Timetable, Gallery, Calendar, Security Activity Logs, Cloud DB sync & backups, School Branding & UPI settings.',
  },
  {
    role: 'Google Cloud Workspace (4 sections)',
    whoUsesIt: 'Users signed in via Continue with Google',
    keyCapabilities: 'Firebase Cloud Firestore sync for Cloud Students DB, Cloud Fee Ledger, Cloud Notices, Profile & Cloud Notes, plus 1-click switch back to School ID login.',
  },
];

export function formatCompleteAppGuideForRole(
  role: string | null | undefined,
  lang: 'en' | 'hi' | 'mr' | 'hinglish',
  workspaceMode?: string
): string[] {
  const guide = getRoleGuide(role, workspaceMode);
  const blocks: string[] = [];

  if (lang === 'hi') {
    blocks.push(
      `ऐप गाइड — ${guide.title}:\n- किसके लिए: ${guide.audience}\n- लॉगिन कैसे करें: ${guide.howToLogin}\n- मुख्य सुविधाएं: ${guide.highlights}`
    );
    blocks.push(
      `आपके सभी सेक्शन (${guide.sections.length}):\n` +
        guide.sections.map((s) => `- ${s.label}: ${s.summary}`).join('\n')
    );
    if (guide.roleKey === 'GUEST') {
      blocks.push(
        `नए उपयोगकर्ता के लिए आसान शुरुआत (New User Steps):\n1. ऊपर-दाईं ओर "Portal Sign In" कार्ड में स्कूल द्वारा दिया Username/School ID व पासवर्ड दर्ज करें (या Cloud Firestore के लिए "Continue with Google" दबाएं)।\n2. पासवर्ड भूल गए हों तो "Forgot password?" पर क्लिक करें।\n3. लॉगिन से पहले भी आप इसी पेज पर Live 3D Campus (Tour/Photos), CBSE Disclosure, और 2027–28 फीस देख सकते हैं।\n4. नीचे/कहीं भी ले जाए जा सकने वाले इस AI रोबोट से आप कह सकते हैं: "Open Portal Sign In", "Open 3D Campus Tour", या लॉगिन के बाद "Open Fees" / "Open Timetable"।`
      );
    }
    blocks.push(
      `पूरे ऐप के सभी 8 वर्कस्पेस/रोल्स:\n` +
        ALL_ROLE_PORTAL_SUMMARIES.map((r) => `- ${r.role}: ${r.keyCapabilities}`).join('\n')
    );
  } else if (lang === 'mr') {
    blocks.push(
      `अॅप मार्गदर्शन — ${guide.title}:\n- कोणासाठी: ${guide.audience}\n- लॉगिन कसे करावे: ${guide.howToLogin}\n- प्रमुख वैशिष्ट्ये: ${guide.highlights}`
    );
    blocks.push(
      `तुमचे सर्व विभाग (${guide.sections.length}):\n` +
        guide.sections.map((s) => `- ${s.label}: ${s.summary}`).join('\n')
    );
    blocks.push(
      `संपूर्ण अॅपमधील सर्व पोर्टल्स:\n` +
        ALL_ROLE_PORTAL_SUMMARIES.map((r) => `- ${r.role}: ${r.keyCapabilities}`).join('\n')
    );
  } else if (lang === 'hinglish') {
    blocks.push(
      `App Complete Guide — ${guide.title}:\n- Kis ke liye: ${guide.audience}\n- Login kaise karein: ${guide.howToLogin}\n- Highlights: ${guide.highlights}`
    );
    blocks.push(
      `Aapke Current Role ke Sabhi Sections (${guide.sections.length}):\n` +
        guide.sections.map((s) => `- ${s.label}: ${s.summary}`).join('\n')
    );
    if (guide.roleKey === 'GUEST') {
      blocks.push(
        `New User Quick Start Steps:\n1. School ID se login karne ke liye right side ke "Portal Sign In" card me Username/ID aur Password daalein (Students aur Parents dono Student School ID STU-... se hi login karte hain; Teachers ko Wing Head ya Admin login deta hai).\n2. Cloud database workspace ke liye "Continue with Google (Cloud Firestore DB)" click karein.\n3. Bina login ke bhi aap Live 3D Campus Tour, School Photos, Fee info aur CBSE Admissions Guide dekh sakte hain.\n4. Redirect karne ke liye bas bolein: "Open Portal Sign In", "Open 3D Campus Tour", "Show Online Fees" ya login ke baad kisi bhi tab ka naam!`
      );
    }
    blocks.push(
      `Pure App ke Sabhi 8 Portals / Workspaces:\n` +
        ALL_ROLE_PORTAL_SUMMARIES.map((r) => `- ${r.role}: ${r.keyCapabilities}`).join('\n')
    );
  } else {
    blocks.push(
      `Complete App Guide — ${guide.title}:\n- Who it's for: ${guide.audience}\n- How to Sign In: ${guide.howToLogin}\n- Key Highlights: ${guide.highlights}`
    );
    blocks.push(
      `All ${guide.sections.length} Sections in Your Current View:\n` +
        guide.sections.map((s) => `- ${s.label}: ${s.summary}`).join('\n')
    );
    if (guide.roleKey === 'GUEST') {
      blocks.push(
        `New User Step-by-Step Onboarding:\n1. Sign In with School ID: Enter the Username/School ID and password provided by your Class Teacher, Enrollment Staff, Wing Head, or Admin in the Portal Sign In card.\n2. Google Cloud Workspace: Alternatively click "Continue with Google (Cloud Firestore DB)" to browse synced Cloud Students, Fees, Notices, and Cloud Notes.\n3. Need Help Signing In? Click "Forgot password?" on the Sign In card or call the Admissions Desk (+91 93025 11111).\n4. Instant Redirection: Ask me anytime to jump directly to any section — e.g. "Open Portal Sign In", "Start 3D Campus Tour", "Show School Photos", "Open Online Fees", or "Open CBSE Admissions" (and inside any portal, say "Open Marks", "Open Homework", "Open Timetable", "Open Wing Teachers", etc.)!`
      );
    }
    blocks.push(
      `Every Role & Workspace in the Entire App:\n` +
        ALL_ROLE_PORTAL_SUMMARIES.map((r) => `- ${r.role}: ${r.keyCapabilities}`).join('\n')
    );
  }

  return blocks;
}
