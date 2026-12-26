export type UserRole = 'ADMIN' | 'WING_HEAD' | 'TEACHER' | 'ENROLLMENT_STAFF' | 'FEE_STAFF' | 'STUDENT';

export interface SchoolSettings {
  id: number;
  schoolName: string;
  currentAcademicYear: string;
  tagline: string;
  schoolEmail: string;
  schoolPhone: string;
  address: string;
  primaryColor: string;
  accentColor: string;
  merchantUpiId: string;
  merchantPayeeName: string;
  bankAccountSummary: string;
  logoUrl: string;
  cbseAffiliationNo?: string;
  schoolCode?: string;
  principalName?: string;
  motto?: string;
  establishedYear?: string;
  totalStudents?: number;
  totalClasses?: number;
}

export interface WingItem {
  id: number;
  name: string;
  gradeRangeLabel: string;
  minGrade: number;
  maxGrade: number;
  genderScope: 'Both' | 'Boys' | 'Girls';
  headUserId: number | null;
  headName?: string | null;
  headUsername?: string | null;
  headDesignation: string;
  headPhone?: string | null;
  hasHeadPassword?: boolean;
  headStatus?: 'ACTIVE' | 'DISABLED' | 'NONE';
  classCount?: number;
  studentCount?: number;
  createdAt?: string;
}

export interface AuthUser {
  id: number;
  username: string;
  role: UserRole;
  fullName: string;
  email: string;
  phone: string;
  assignedClassId: number | null;
  assignedClassName?: string | null;
  wingId?: number | null;
  wingName?: string | null;
  wingGradeRange?: string | null;
  designation?: string;
  department?: string;
  qualification?: string;
  address?: string;
  joiningDate?: string;
  notes?: string;
  status: 'ACTIVE' | 'DISABLED';
  mustChangePassword?: boolean;
  linkedStudents?: StudentRecord[];
}

export interface PortalAccountRecord {
  id: number;
  username: string;
  role: UserRole;
  fullName: string;
  email: string;
  phone: string;
  assignedClassId: number | null;
  assignedClassName?: string | null;
  wingId?: number | null;
  wingName?: string | null;
  wingGradeRange?: string | null;
  designation?: string;
  department?: string;
  qualification?: string;
  address?: string;
  joiningDate?: string;
  notes?: string;
  status: 'ACTIVE' | 'DISABLED';
  hasPassword?: boolean;
  mustChangePassword?: boolean;
  createdAt?: string;
}

export interface ClassItem {
  id: number;
  name: string;
  section: string;
  roomNumber: string;
  classTeacherId: number | null;
  classTeacherName?: string | null;
  classTeacherSchoolId?: string | null;
  wingId?: number | null;
  wingName?: string | null;
  studentCount?: number;
  avgAttendance?: number;
  avgScore?: number;
}

export interface SubjectItem {
  id: number;
  name: string;
  code: string;
  department: string;
}

export interface ClassSubjectAllocation {
  id: number;
  classId: number;
  className: string;
  subjectId: number;
  subjectName: string;
  subjectCode: string;
  teacherId: number;
  teacherName: string;
  teacherSchoolId: string;
}

export interface StudentRecord {
  id: number;
  schoolId: string;
  admissionNumber: string;
  academicSession: string;
  fullName: string;
  classId: number;
  className: string;
  rollNumber: number;
  dob: string;
  birthPlace: string;
  admissionDate: string;
  gender: string;
  bloodGroup: string;
  nationality: string;
  religion: string;
  category: string;
  motherTongue: string;
  stream: string;
  secondLanguage: string;
  admissionType: string;
  // Govt & Academic Identifiers
  aadhaarMasked: string;
  apaarId: string;
  penNumber: string;
  samagraId: string;
  boardRegistrationNo: string;
  // Transfer Certificate (TC) & Previous Schooling
  previousSchool: string;
  previousSchoolBoard: string;
  previousSchoolUdise: string;
  previousClassPassed: string;
  tcNumber: string;
  tcIssueDate: string;
  tcStatus: string;
  // Parents & Family
  fatherName: string;
  fatherOccupation: string;
  fatherQualification: string;
  fatherPhone: string;
  motherName: string;
  motherOccupation: string;
  motherQualification: string;
  motherPhone: string;
  guardianPhone: string;
  alternatePhone: string;
  emergencyContact: string;
  guardianEmail: string;
  annualFamilyIncome: string;
  // Detailed Addresses
  address: string;
  city: string;
  district: string;
  state: string;
  pinCode: string;
  permanentAddress: string;
  // Boarding, Transport, Health & Documents
  studentMode: string;
  hostelName: string;
  transportRoute: string;
  ewsScholarship: string;
  medicalNotes: string;
  allergies: string;
  heightCm: string;
  weightKg: string;
  documentsVerified: string;
  // Portal & Academic Status
  portalEnabled: boolean;
  hasPortalPassword?: boolean;
  portalAccountStatus?: 'ACTIVE' | 'DISABLED' | 'NONE';
  mustChangePassword?: boolean;
  attendanceRate: number;
  avgScore: number;
  status: string;
  classHistory?: StudentClassHistoryItem[];
  shiftRelation?: 'CURRENT' | 'SHIFTED_IN' | 'SHIFTED_OUT';
  latestShift?: StudentClassHistoryItem | null;
}

export interface StudentClassHistoryItem {
  id: number;
  studentId: number;
  fromClassId: number | null;
  fromClassName: string;
  fromRollNumber: number;
  toClassId: number;
  toClassName: string;
  toRollNumber: number;
  reason: string;
  notes: string;
  academicSession: string;
  prevAttendanceRate: number;
  prevAvgScore: number;
  shiftedByUsername: string;
  shiftedByRole: string;
  shiftedAt: string;
}

export interface MarkRecord {
  id: number;
  studentId: number;
  studentSchoolId?: string;
  studentName?: string;
  className?: string;
  subjectId: number;
  subjectName: string;
  examId: number;
  examTitle: string;
  marksObtained: number;
  maxMarks: number;
  percentage: number;
  grade: string;
  classAvg: number;
  remark: string;
  createdAt: string;
}

export interface AttendanceRecord {
  id: number;
  studentId: number;
  studentSchoolId?: string;
  studentName?: string;
  rollNumber?: number;
  classId: number;
  date: string;
  status: 'Present' | 'Absent' | 'Late' | 'Excused' | 'Holiday';
  note: string;
}

export interface HomeworkItem {
  id: number;
  classId: number;
  className?: string;
  subjectId: number;
  subjectName?: string;
  teacherId: number;
  teacherName?: string;
  title: string;
  instructions: string;
  dueDate: string;
  priority: 'Low' | 'Medium' | 'High';
  maxScore: number;
  attachmentName: string;
  attachmentUrl?: string;
  attachmentSize?: number;
  attachmentMime?: string;
  createdAt: string;
}

export interface StudyNoteItem {
  id: number;
  classId: number;
  className?: string;
  subjectId: number;
  subjectName?: string;
  teacherId: number;
  teacherName?: string;
  chapter: string;
  topic: string;
  summary: string;
  fileName: string;
  fileUrl?: string;
  fileSize?: number;
  fileMime?: string;
  createdAt: string;
}

export interface NoticeItem {
  id: number;
  title: string;
  description: string;
  category: 'Announcement' | 'PTM' | 'Exam' | 'Event' | 'Emergency';
  priority: 'Normal' | 'Important' | 'Urgent';
  audience: 'All Users' | 'Parents' | 'Students' | 'Teachers';
  pinned: boolean;
  authorName: string;
  attachmentName?: string;
  attachmentUrl?: string;
  attachmentSize?: number;
  attachmentMime?: string;
  createdAt: string;
}

export interface ExamItem {
  id: number;
  title: string;
  classId: number | null;
  className?: string;
  subjectId: number | null;
  subjectName?: string;
  date: string;
  startTime: string;
  durationMin: number;
  roomHall: string;
  maxMarks: number;
}

export interface EventItem {
  id: number;
  title: string;
  category: 'School Event' | 'Competition' | 'Exam' | 'PTM' | 'Holiday';
  date: string;
  startTime: string;
  location: string;
  description: string;
  attachmentName?: string;
  attachmentUrl?: string;
  attachmentSize?: number;
  attachmentMime?: string;
}

export interface CalendarDocumentItem {
  id: number;
  title: string;
  academicYear: string;
  category:
    | 'Annual Calendar'
    | 'Exam Calendar'
    | 'Holiday List'
    | 'Activity Calendar'
    | 'PTM Schedule'
    | 'Wing Calendar'
    | 'Other';
  description: string;
  fileName: string;
  fileUrl: string;
  fileSize: number;
  fileMime: string;
  uploadedBy: string;
  uploadedById?: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface FeeInvoice {
  id: number;
  studentId: number;
  studentSchoolId?: string;
  studentName?: string;
  className?: string;
  title: string;
  category: 'Tuition' | 'Lab' | 'Transport' | 'Annual' | 'Hostel';
  amount: number;
  dueDate: string;
  status: 'Paid' | 'Pending' | 'Overdue' | 'Pending Verification';
  receiptNumber: string | null;
  utrRef: string | null;
  paymentMethod: string | null;
  payerName: string | null;
  payerMobile: string | null;
  paidAt: string | null;
  payerEmail?: string | null;
  payerUpiId?: string | null;
  transactionRef?: string | null;
  verifiedSignature?: string | null;
  reconciliationNote?: string | null;
  verifiedBy?: string | null;
  verifiedAt?: string | null;
}

export interface MessageContact {
  id: number;
  username: string;
  role: UserRole;
  fullName: string;
  designation?: string;
  department?: string;
  assignedClassId?: number | null;
  className?: string | null;
  wingId?: number | null;
  wingName?: string | null;
  subjects?: string;
  isMyClassTeacher?: boolean;
  isMyWing?: boolean;
}

export interface MessageItem {
  id: number;
  senderId: number;
  recipientId: number;
  senderName: string;
  senderRole: UserRole;
  senderUsername?: string;
  recipientName?: string;
  recipientRole?: UserRole;
  recipientUsername?: string;
  subject: string;
  body: string;
  attachmentName?: string;
  attachmentUrl?: string;
  attachmentSize?: number;
  attachmentMime?: string;
  createdAt: string;
  readAt: string | null;
}

export interface GalleryItem {
  id: number;
  title: string;
  category: string;
  date: string;
  description: string;
  mediaUrl: string;
  mediaType: 'image' | 'video';
  uploadedBy: string;
}

export interface ActivityReelItem {
  id: number;
  studentId: number;
  title: string;
  date: string;
  description: string;
  mediaUrl: string;
  mediaType: 'image' | 'video';
  uploadedBy: string;
}

export interface RemarkItem {
  id: number;
  studentId: number;
  teacherId: number;
  teacherName: string;
  category: 'Progress' | 'Academic' | 'Behavior';
  priority: 'Low Priority' | 'Medium Priority' | 'High Priority';
  note: string;
  createdAt: string;
}

export type ChronosphereProficiency = 'Emerging' | 'Developing' | 'Proficient' | 'Exemplary';

export interface ChronosphereFeedbackItem {
  id: number;
  studentId: number;
  studentSchoolId?: string;
  studentName?: string;
  rollNumber?: number;
  className?: string;
  teacherId: number;
  teacherName: string;
  labTrack: string;
  termLabel: string;
  projectTitle: string;
  technicalScore: number;
  codingRating: number;
  roboticsRating: number;
  innovationRating: number;
  proficiencyLevel: ChronosphereProficiency;
  strengths: string;
  areasToImprove: string;
  mentorComment: string;
  createdAt: string;
  updatedAt: string;
}

export interface TimetableRow {
  id: number;
  classId: number;
  dayOfWeek: string;
  periodNo: number;
  timeSlot: string;
  subjectName: string;
  teacherName: string;
  room: string;
}

export interface NotificationItem {
  id: number;
  userId: number;
  title: string;
  body: string;
  category: string;
  targetTab: string;
  isRead: boolean;
  createdAt: string;
}

export interface AuditLogItem {
  id: number;
  actorUsername: string;
  actorRole: string;
  action: string;
  target: string;
  details: string;
  createdAt: string;
}
