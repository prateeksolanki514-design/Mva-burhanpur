import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  deleteDoc,
} from 'firebase/firestore';
import {
  CheckCircle2,
  Cloud,
  Database,
  Download,
  FileSpreadsheet,
  FileText,
  Lock,
  LogOut,
  Megaphone,
  Plus,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { useFirebase } from '../contexts/FirebaseContext';
import {
  BLUEPRINT_LIMITS,
  clampStr,
  db,
  handleFirestoreError,
  OperationType,
  sanitizeId,
} from '../lib/firebase';
import { printStructuredReport } from '../lib/printDocuments';
import { SchoolSettings } from '../types';
import { BulkActionBar } from './BulkActionBar';
import { ConfirmDialog } from './ConfirmDialog';

interface CloudStudentDoc {
  id: string;
  ownerId: string;
  schoolId: string;
  admissionNumber?: string;
  fullName: string;
  className: string;
  rollNumber: number;
  gender?: 'Male' | 'Female' | 'Other';
  dob?: string;
  fatherName?: string;
  motherName?: string;
  guardianPhone?: string;
  tcNumber?: string;
  tcStatus?: string;
  previousSchool?: string;
  city?: string;
  state?: string;
  pinCode?: string;
  address?: string;
  studentMode?: 'Day Scholar' | 'Hostel Boarder';
  apaarId?: string;
  penNumber?: string;
  samagraId?: string;
  status: 'ACTIVE' | 'TC_ISSUED' | 'ARCHIVED';
  createdAt?: any;
}

interface CloudFeeDoc {
  id: string;
  ownerId: string;
  studentSchoolId: string;
  studentName: string;
  className?: string;
  title: string;
  category: 'Tuition' | 'Lab' | 'Transport' | 'Annual' | 'Hostel';
  amount: number;
  dueDate?: string;
  status: 'Pending' | 'Pending Verification' | 'Paid' | 'Overdue';
  receiptNumber?: string;
  utrRef?: string;
  paymentMethod?: string;
  createdAt?: any;
}

interface CloudNoticeDoc {
  id: string;
  ownerId: string;
  authorName: string;
  title: string;
  description: string;
  category: 'Announcement' | 'PTM' | 'Exam' | 'Event' | 'Emergency';
  priority: 'Normal' | 'Important' | 'Urgent';
  audience: 'ALL' | 'PARENTS' | 'STUDENTS' | 'TEACHERS';
  pinned: boolean;
  createdAt?: any;
}

interface UserRecordDoc {
  id: string;
  ownerId: string;
  title: string;
  category: 'Note' | 'Archive' | 'Dataset' | 'Audit';
  content: string;
  tags?: string[];
  createdAt?: any;
}

export type CloudHubSection = 'students' | 'fees' | 'notices' | 'records';

interface CloudDatabaseHubProps {
  settings: SchoolSettings | null;
  initialSection?: CloudHubSection;
}

export const CloudDatabaseHub: React.FC<CloudDatabaseHubProps> = ({
  settings,
  initialSection = 'students',
}) => {
  const {
    firebaseUser,
    userProfile,
    userPrivateInfo,
    isBootstrappedAdmin,
    isAdmin,
    authReady,
    authBusy,
    authError,
    authErrorCode,
    isEmbeddedIframe,
    currentHostname,
    signInWithGoogle,
    signInWithGoogleRedirect,
    signOutGoogle,
    updateMyCloudProfile,
    clearAuthError,
  } = useFirebase();
  const [copiedDomain, setCopiedDomain] = useState(false);

  const [section, setSection] = useState<CloudHubSection>(initialSection);
  const [queryWindow, setQueryWindow] = useState(250);
  const [search, setSearch] = useState('');
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const [cloudStudents, setCloudStudents] = useState<CloudStudentDoc[]>([]);
  const [cloudFees, setCloudFees] = useState<CloudFeeDoc[]>([]);
  const [cloudNotices, setCloudNotices] = useState<CloudNoticeDoc[]>([]);
  const [userRecords, setUserRecords] = useState<UserRecordDoc[]>([]);
  const [snapshotsLoaded, setSnapshotsLoaded] = useState<{
    uid: string | null;
    stu: boolean;
    fee: boolean;
    notice: boolean;
    rec: boolean;
  }>({ uid: null, stu: false, fee: false, notice: false, rec: false });

  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [selectedFeeIds, setSelectedFeeIds] = useState<string[]>([]);
  const [selectedNoticeIds, setSelectedNoticeIds] = useState<string[]>([]);
  const [selectedRecordIds, setSelectedRecordIds] = useState<string[]>([]);

  const [confirmDelete, setConfirmDelete] = useState<{
    col: 'cloudStudents' | 'cloudFees' | 'cloudNotices' | 'userRecords';
    ids: string[];
    label: string;
  } | null>(null);

  // Forms
  const [stuForm, setStuForm] = useState({
    schoolId: '',
    admissionNumber: '',
    fullName: '',
    className: 'Class 10 - A',
    rollNumber: 1,
    gender: 'Male' as 'Male' | 'Female' | 'Other',
    fatherName: '',
    guardianPhone: '',
    tcNumber: '',
    tcStatus: 'Not Applicable',
    previousSchool: '',
    city: 'Burhanpur',
    state: 'Madhya Pradesh',
    pinCode: '450331',
    address: '',
    studentMode: 'Day Scholar' as 'Day Scholar' | 'Hostel Boarder',
    apaarId: '',
    penNumber: '',
    samagraId: '',
  });

  const [csvImportOpen, setCsvImportOpen] = useState(false);
  const [csvText, setCsvText] = useState(
    'School ID,Full Name,Class,Roll Number,Father Name,Guardian Phone,TC Number,City,Address\nSTU-10A-001,Aarav Sharma,Class 10 - A,1,Rajesh Sharma,+91 98260 11223,TC/2026/014,Burhanpur,Renuka Mata Road'
  );

  const [feeForm, setFeeForm] = useState({
    studentSchoolId: '',
    studentName: '',
    className: 'Class 10 - A',
    title: 'Term 1 Tuition Fee',
    category: 'Tuition' as CloudFeeDoc['category'],
    amount: 18500,
    dueDate: new Date().toISOString().slice(0, 10),
  });

  const [noticeForm, setNoticeForm] = useState({
    title: '',
    description: '',
    category: 'Announcement' as CloudNoticeDoc['category'],
    priority: 'Normal' as CloudNoticeDoc['priority'],
    audience: 'ALL' as CloudNoticeDoc['audience'],
    pinned: false,
  });

  const [recordForm, setRecordForm] = useState({
    title: '',
    category: 'Note' as UserRecordDoc['category'],
    content: '',
    tagsRaw: 'campus, archive',
  });

  const [profileForm, setProfileForm] = useState({
    displayName: '',
    schoolId: '',
    phone: '',
    address: '',
  });

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  useEffect(() => {
    setProfileForm({
      displayName: userProfile?.displayName || firebaseUser?.displayName || '',
      schoolId: userProfile?.schoolId || '',
      phone: userPrivateInfo?.phone || '',
      address: userPrivateInfo?.address || '',
    });
  }, [userProfile, userPrivateInfo, firebaseUser]);

  // Attach real-time Firestore listeners ONLY when auth is ready & user is signed in
  useEffect(() => {
    if (!authReady || !firebaseUser) {
      setCloudStudents([]);
      setCloudFees([]);
      setCloudNotices([]);
      setUserRecords([]);
      setSnapshotsLoaded({ uid: null, stu: false, fee: false, notice: false, rec: false });
      return;
    }

    const uid = firebaseUser.uid;
    setSnapshotsLoaded({ uid, stu: false, fee: false, notice: false, rec: false });
    const stuQ = isBootstrappedAdmin
      ? query(collection(db, 'cloudStudents'), orderBy('createdAt', 'desc'), limit(queryWindow))
      : query(collection(db, 'cloudStudents'), where('ownerId', '==', uid), limit(queryWindow));

    const unsubStu = onSnapshot(
      stuQ,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CloudStudentDoc, 'id'>) }));
        setCloudStudents(list);
        setSnapshotsLoaded((prev) => ({ ...prev, uid, stu: true }));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'cloudStudents')
    );

    const feeQ = isBootstrappedAdmin
      ? query(collection(db, 'cloudFees'), orderBy('createdAt', 'desc'), limit(queryWindow))
      : query(collection(db, 'cloudFees'), where('ownerId', '==', uid), limit(queryWindow));

    const unsubFee = onSnapshot(
      feeQ,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CloudFeeDoc, 'id'>) }));
        setCloudFees(list);
        setSnapshotsLoaded((prev) => ({ ...prev, uid, fee: true }));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'cloudFees')
    );

    const noticeQ = isBootstrappedAdmin
      ? query(collection(db, 'cloudNotices'), orderBy('createdAt', 'desc'), limit(120))
      : query(
          collection(db, 'cloudNotices'),
          where('audience', 'in', ['ALL', 'PARENTS', 'STUDENTS', 'TEACHERS']),
          limit(120)
        );

    const unsubNotice = onSnapshot(
      noticeQ,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CloudNoticeDoc, 'id'>) }));
        setCloudNotices(list);
        setSnapshotsLoaded((prev) => ({ ...prev, uid, notice: true }));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'cloudNotices')
    );

    const recQ = isBootstrappedAdmin
      ? query(collection(db, 'userRecords'), orderBy('createdAt', 'desc'), limit(200))
      : query(collection(db, 'userRecords'), where('ownerId', '==', uid), limit(200));

    const unsubRec = onSnapshot(
      recQ,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<UserRecordDoc, 'id'>) }));
        setUserRecords(list);
        setSnapshotsLoaded((prev) => ({ ...prev, uid, rec: true }));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'userRecords')
    );

    return () => {
      unsubStu();
      unsubFee();
      unsubNotice();
      unsubRec();
    };
  }, [authReady, firebaseUser, isBootstrappedAdmin, queryWindow]);

  const seedDemoCloudWorkspace = async (manual = false) => {
    if (!firebaseUser) return;
    if (!firebaseUser.emailVerified) {
      if (manual) {
        setFeedback({
          kind: 'err',
          text: 'Please verify your Google email address before seeding Cloud Firestore.',
        });
      }
      return;
    }

    const uid = firebaseUser.uid;
    const uidPrefix = sanitizeId(uid, 'usr').slice(0, 12);
    const authorName = clampStr(
      userProfile?.displayName || firebaseUser.displayName || 'MVA Cloud Admin',
      BLUEPRINT_LIMITS.displayNameMax
    );

    setBusy(true);
    if (manual) setFeedback(null);

    try {
      const [stuSnap, feeSnap, notSnap, recSnap] = await Promise.all([
        getDocs(query(collection(db, 'cloudStudents'), where('ownerId', '==', uid), limit(100))),
        getDocs(query(collection(db, 'cloudFees'), where('ownerId', '==', uid), limit(100))),
        getDocs(query(collection(db, 'cloudNotices'), where('ownerId', '==', uid), limit(100))),
        getDocs(query(collection(db, 'userRecords'), where('ownerId', '==', uid), limit(100))),
      ]);

      const existingIds = new Set<string>([
        ...stuSnap.docs.map((d) => d.id),
        ...feeSnap.docs.map((d) => d.id),
        ...notSnap.docs.map((d) => d.id),
        ...recSnap.docs.map((d) => d.id),
      ]);

      const demoStudents: Array<Omit<CloudStudentDoc, 'id' | 'ownerId' | 'createdAt'> & { key: string }> = [
        {
          key: '01a_001',
          schoolId: 'STU-01A-001',
          admissionNumber: 'MVA-2026-0101',
          fullName: 'Aarav Patel',
          className: 'Class 1 - A',
          rollNumber: 1,
          gender: 'Male',
          fatherName: 'Ramesh Patel',
          motherName: 'Kavita Patel',
          guardianPhone: '+91 98261 10101',
          tcNumber: 'TC/2026/101',
          tcStatus: 'Verified',
          previousSchool: 'Mantra Foundation Montessori',
          city: 'Burhanpur',
          state: 'Madhya Pradesh',
          pinCode: '450331',
          address: 'Lalbagh Road, Burhanpur',
          studentMode: 'Day Scholar',
          apaarId: 'APAAR-1010-2026',
          penNumber: 'PEN-260101',
          samagraId: 'SMG-901011',
          status: 'ACTIVE',
        },
        {
          key: '02b_002',
          schoolId: 'STU-02B-002',
          admissionNumber: 'MVA-2026-0202',
          fullName: 'Ananya Deshmukh',
          className: 'Class 2 - B',
          rollNumber: 2,
          gender: 'Female',
          fatherName: 'Sandeep Deshmukh',
          motherName: 'Meera Deshmukh',
          guardianPhone: '+91 98261 10202',
          tcNumber: 'TC/2026/102',
          tcStatus: 'Verified',
          city: 'Burhanpur',
          state: 'Madhya Pradesh',
          pinCode: '450331',
          address: 'Renuka Mata Mandir Road, Burhanpur',
          studentMode: 'Day Scholar',
          status: 'ACTIVE',
        },
        {
          key: '03c_003',
          schoolId: 'STU-03C-003',
          admissionNumber: 'MVA-2026-0303',
          fullName: 'Vihaan Agrawal',
          className: 'Class 3 - C',
          rollNumber: 3,
          gender: 'Male',
          fatherName: 'Nitin Agrawal',
          motherName: 'Pooja Agrawal',
          guardianPhone: '+91 98261 10303',
          tcStatus: 'Not Applicable',
          city: 'Burhanpur',
          state: 'Madhya Pradesh',
          pinCode: '450331',
          address: 'Indira Colony, Burhanpur',
          studentMode: 'Day Scholar',
          status: 'ACTIVE',
        },
        {
          key: '04a_004',
          schoolId: 'STU-04A-004',
          admissionNumber: 'MVA-2026-0404',
          fullName: 'Myra Chouhan',
          className: 'Class 4 - A',
          rollNumber: 4,
          gender: 'Female',
          fatherName: 'Vikram Chouhan',
          motherName: 'Sunita Chouhan',
          guardianPhone: '+91 98261 10404',
          tcStatus: 'Submitted & Verified',
          city: 'Nepanagar',
          state: 'Madhya Pradesh',
          pinCode: '450221',
          address: 'Civil Lines, Nepanagar',
          studentMode: 'Day Scholar',
          status: 'ACTIVE',
        },
        {
          key: '05d_005',
          schoolId: 'STU-05D-005',
          admissionNumber: 'MVA-2026-0505',
          fullName: 'Kabir Verma',
          className: 'Class 5 - D',
          rollNumber: 5,
          gender: 'Male',
          fatherName: 'Harsh Verma',
          motherName: 'Neha Verma',
          guardianPhone: '+91 98261 10505',
          tcNumber: 'TC/2026/105',
          tcStatus: 'Verified',
          city: 'Khandwa',
          state: 'Madhya Pradesh',
          pinCode: '450001',
          address: 'Anand Nagar, Khandwa',
          studentMode: 'Hostel Boarder',
          status: 'ACTIVE',
        },
        {
          key: '06b_006',
          schoolId: 'STU-06B-006',
          admissionNumber: 'MVA-2026-0606',
          fullName: 'Ishita Mahajan',
          className: 'Class 6 - B',
          rollNumber: 6,
          gender: 'Female',
          fatherName: 'Prakash Mahajan',
          motherName: 'Rekha Mahajan',
          guardianPhone: '+91 98261 10606',
          tcStatus: 'Not Applicable',
          city: 'Burhanpur',
          state: 'Madhya Pradesh',
          pinCode: '450331',
          address: 'Sindhi Basti, Burhanpur',
          studentMode: 'Day Scholar',
          status: 'ACTIVE',
        },
        {
          key: '07e_007',
          schoolId: 'STU-07E-007',
          admissionNumber: 'MVA-2026-0707',
          fullName: 'Rohan Joshi',
          className: 'Class 7 - E',
          rollNumber: 7,
          gender: 'Male',
          fatherName: 'Mahesh Joshi',
          motherName: 'Shilpa Joshi',
          guardianPhone: '+91 98261 10707',
          tcNumber: 'TC/2026/107',
          tcStatus: 'Verified',
          city: 'Raver',
          state: 'Maharashtra',
          pinCode: '425508',
          address: 'Station Road, Raver',
          studentMode: 'Hostel Boarder',
          status: 'ACTIVE',
        },
        {
          key: '08a_008',
          schoolId: 'STU-08A-008',
          admissionNumber: 'MVA-2026-0808',
          fullName: 'Saanvi Solanki',
          className: 'Class 8 - A',
          rollNumber: 8,
          gender: 'Female',
          fatherName: 'Rajendra Solanki',
          motherName: 'Anjali Solanki',
          guardianPhone: '+91 98261 10808',
          tcStatus: 'Not Applicable',
          city: 'Burhanpur',
          state: 'Madhya Pradesh',
          pinCode: '450331',
          address: 'Shikarpura, Burhanpur',
          studentMode: 'Day Scholar',
          status: 'ACTIVE',
        },
        {
          key: '09c_009',
          schoolId: 'STU-09C-009',
          admissionNumber: 'MVA-2026-0909',
          fullName: 'Devansh Tiwari',
          className: 'Class 9 - C',
          rollNumber: 9,
          gender: 'Male',
          fatherName: 'Alok Tiwari',
          motherName: 'Seema Tiwari',
          guardianPhone: '+91 98261 10909',
          tcNumber: 'TC/2026/109',
          tcStatus: 'Submitted & Verified',
          city: 'Bhusawal',
          state: 'Maharashtra',
          pinCode: '425201',
          address: 'Jamner Road, Bhusawal',
          studentMode: 'Hostel Boarder',
          status: 'ACTIVE',
        },
        {
          key: '10a_001',
          schoolId: 'STU-10A-001',
          admissionNumber: 'MVA-2026-1001',
          fullName: 'Aditi Kulkarni',
          className: 'Class 10 - A',
          rollNumber: 1,
          gender: 'Female',
          fatherName: 'Milind Kulkarni',
          motherName: 'Pallavi Kulkarni',
          guardianPhone: '+91 98261 11001',
          tcStatus: 'Verified',
          city: 'Burhanpur',
          state: 'Madhya Pradesh',
          pinCode: '450331',
          address: 'Shanwara Gate, Burhanpur',
          studentMode: 'Day Scholar',
          apaarId: 'APAAR-1001-2026',
          penNumber: 'PEN-261001',
          samagraId: 'SMG-901001',
          status: 'ACTIVE',
        },
        {
          key: '11a_011',
          schoolId: 'STU-11A-011',
          admissionNumber: 'MVA-2026-1111',
          fullName: 'Arjun Rathore',
          className: 'Class 11 - A',
          rollNumber: 11,
          gender: 'Male',
          fatherName: 'Devendra Rathore',
          motherName: 'Kiran Rathore',
          guardianPhone: '+91 98261 11111',
          tcNumber: 'TC/2026/111',
          tcStatus: 'Submitted & Verified',
          city: 'Indore',
          state: 'Madhya Pradesh',
          pinCode: '452001',
          address: 'Vijay Nagar, Indore (Udaan Hostel)',
          studentMode: 'Hostel Boarder',
          status: 'ACTIVE',
        },
        {
          key: '12a_012',
          schoolId: 'STU-12A-012',
          admissionNumber: 'MVA-2026-1212',
          fullName: 'Prachi Sharma',
          className: 'Class 12 - A',
          rollNumber: 12,
          gender: 'Female',
          fatherName: 'Deepak Sharma',
          motherName: 'Vandana Sharma',
          guardianPhone: '+91 98261 11212',
          tcStatus: 'Verified',
          city: 'Burhanpur',
          state: 'Madhya Pradesh',
          pinCode: '450331',
          address: 'Post Office Chowk, Burhanpur',
          studentMode: 'Day Scholar',
          status: 'ACTIVE',
        },
      ];

      const demoFees: Array<Omit<CloudFeeDoc, 'id' | 'ownerId' | 'createdAt'> & { key: string }> = [
        {
          key: '10a_t1',
          studentSchoolId: 'STU-10A-001',
          studentName: 'Aditi Kulkarni',
          className: 'Class 10 - A',
          title: 'Term 1 Tuition & Chronosphere Lab Fee',
          category: 'Tuition',
          amount: 24500,
          dueDate: '2026-07-15',
          status: 'Paid',
          receiptNumber: 'MVA-CLD-260101',
          utrRef: 'UTR6084129011',
          paymentMethod: 'UPI / HDFC Portal',
        },
        {
          key: '10a_t2',
          studentSchoolId: 'STU-10A-001',
          studentName: 'Aditi Kulkarni',
          className: 'Class 10 - A',
          title: 'Term 2 Tuition & Board Practical Fee',
          category: 'Lab',
          amount: 19800,
          dueDate: '2026-12-20',
          status: 'Pending',
          receiptNumber: '',
          utrRef: '',
          paymentMethod: '',
        },
        {
          key: '05d_hostel',
          studentSchoolId: 'STU-05D-005',
          studentName: 'Kabir Verma',
          className: 'Class 5 - D',
          title: 'Term 2 Residential Hostel & Mess',
          category: 'Hostel',
          amount: 42000,
          dueDate: '2026-12-10',
          status: 'Pending Verification',
          receiptNumber: '',
          utrRef: 'UTR6119044288',
          paymentMethod: 'NEFT / Axis Bank',
        },
        {
          key: '11a_udaan',
          studentSchoolId: 'STU-11A-011',
          studentName: 'Arjun Rathore',
          className: 'Class 11 - A',
          title: 'Udaan Wing JEE/NEET Integrated Tuition',
          category: 'Tuition',
          amount: 38500,
          dueDate: '2026-11-30',
          status: 'Overdue',
          receiptNumber: '',
          utrRef: '',
          paymentMethod: '',
        },
        {
          key: '01a_annual',
          studentSchoolId: 'STU-01A-001',
          studentName: 'Aarav Patel',
          className: 'Class 1 - A',
          title: 'Mantra Wing Annual Activity & Kit',
          category: 'Annual',
          amount: 12500,
          dueDate: '2026-07-10',
          status: 'Paid',
          receiptNumber: 'MVA-CLD-260102',
          utrRef: 'UTR6073301984',
          paymentMethod: 'UPI / SBI Collect',
        },
        {
          key: '03c_bus',
          studentSchoolId: 'STU-03C-003',
          studentName: 'Vihaan Agrawal',
          className: 'Class 3 - C',
          title: 'Route 04 Campus Transport (Q3)',
          category: 'Transport',
          amount: 7200,
          dueDate: '2026-12-15',
          status: 'Pending',
          receiptNumber: '',
          utrRef: '',
          paymentMethod: '',
        },
        {
          key: '07e_hostel',
          studentSchoolId: 'STU-07E-007',
          studentName: 'Rohan Joshi',
          className: 'Class 7 - E',
          title: 'Paradise Wing Boarding & Robotics Lab',
          category: 'Hostel',
          amount: 36000,
          dueDate: '2026-11-15',
          status: 'Overdue',
          receiptNumber: '',
          utrRef: '',
          paymentMethod: '',
        },
        {
          key: '12a_board',
          studentSchoolId: 'STU-12A-012',
          studentName: 'Prachi Sharma',
          className: 'Class 12 - A',
          title: 'Class 12 CBSE Exam & Lab Clearance',
          category: 'Lab',
          amount: 15400,
          dueDate: '2026-10-05',
          status: 'Paid',
          receiptNumber: 'MVA-CLD-260108',
          utrRef: 'UTR6099114502',
          paymentMethod: 'Debit Card / ICICI',
        },
      ];

      const demoNotices: Array<Omit<CloudNoticeDoc, 'id' | 'ownerId' | 'authorName' | 'createdAt'> & { key: string }> = [
        {
          key: 'ptm_dec',
          title: 'Wing-Wise Parent Teacher Meet & Chronosphere Review',
          description:
            'PTM for Mantra, Petal, Paradise, Divine, and Udaan wings is scheduled for Saturday 10:00 AM–1:30 PM. Class teachers will share Term 1 marks and Chronosphere skill portfolios.',
          category: 'PTM',
          priority: 'Important',
          audience: 'PARENTS',
          pinned: true,
        },
        {
          key: 'preboard_schedule',
          title: 'Class 10 & 12 Pre-Board & Chronosphere Olympiad Dates',
          description:
            'Pre-Board I begins on 15 December across Divine & Udaan blocks. Practical lab clearance and hall tickets are available in the Student Portal.',
          category: 'Exam',
          priority: 'Urgent',
          audience: 'STUDENTS',
          pinned: true,
        },
        {
          key: 'faculty_workshop',
          title: 'Chronosphere Competency Evaluation Faculty Sync',
          description:
            'All 60 class teachers are requested to submit weekly Chronosphere observational rubrics and attendance registers before 4:00 PM every Friday.',
          category: 'Announcement',
          priority: 'Normal',
          audience: 'TEACHERS',
          pinned: false,
        },
        {
          key: 'joshclub_fest',
          title: 'Annual Josh Club Athletics & STEM Innovation Showcase',
          description:
            'Registrations are open for inter-house football, athletics, robotics, and Apple Distinguished Lab showcases on the Main Sports Complex.',
          category: 'Event',
          priority: 'Normal',
          audience: 'ALL',
          pinned: false,
        },
      ];

      const demoRecords: Array<Omit<UserRecordDoc, 'id' | 'ownerId' | 'createdAt'> & { key: string }> = [
        {
          key: 'campus_wing_audit',
          title: '5-Wing Campus Roster & Capacity Snapshot (2026-27)',
          category: 'Dataset',
          content:
            'Mantra (Classes 1-2: 10 sections, 600 students), Petal (Classes 3-5: 15 sections, 900 students), Paradise (Classes 6-8: 15 sections, 900 students), Divine (Classes 9-10: 10 sections, 600 students), Udaan (Classes 11-12: 10 sections, 600 students). Total: 60 classes, 3,600 active scholars.',
          tags: ['wings', 'capacity', '2026-27'],
        },
        {
          key: 'fee_reconciliation_log',
          title: 'December Fee Desk Reconciliation Checklist',
          category: 'Audit',
          content:
            'Verified UTR submissions are tagged Pending Verification until cleared by the Accounts Office. Overdue reminders trigger automated parent notifications.',
          tags: ['fees', 'accounts', 'audit'],
        },
        {
          key: 'chronosphere_guidelines',
          title: 'Chronosphere Holistic Rubric Reference',
          category: 'Note',
          content:
            'Student feedback covers Focus & Inquiry, Analytical Depth, Peer Collaboration, Lab Readiness, and Leadership milestones across all 5 wings.',
          tags: ['chronosphere', 'academics'],
        },
        {
          key: 'cbse_tc_archive',
          title: 'CBSE TC & APAAR Verification Archive',
          category: 'Archive',
          content:
            'All new transfers store verified TC numbers, PEN, and Samagra/APAAR identifiers under split PII Firestore collections.',
          tags: ['cbse', 'compliance'],
        },
      ];

      const batch = writeBatch(db);
      let pendingWrites = 0;

      demoStudents.forEach((s) => {
        const docId = sanitizeId(`demo_${uidPrefix}_stu_${s.key}`, 'stu');
        if (existingIds.has(docId)) return;
        const { key: _k, ...payload } = s;
        batch.set(doc(db, 'cloudStudents', docId), {
          ownerId: uid,
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        pendingWrites++;
      });

      demoFees.forEach((f) => {
        const docId = sanitizeId(`demo_${uidPrefix}_fee_${f.key}`, 'fee');
        if (existingIds.has(docId)) return;
        const { key: _k, ...payload } = f;
        batch.set(doc(db, 'cloudFees', docId), {
          ownerId: uid,
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        pendingWrites++;
      });

      demoNotices.forEach((n) => {
        const docId = sanitizeId(`demo_${uidPrefix}_not_${n.key}`, 'not');
        if (existingIds.has(docId)) return;
        const { key: _k, ...payload } = n;
        batch.set(doc(db, 'cloudNotices', docId), {
          ownerId: uid,
          authorName,
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        pendingWrites++;
      });

      demoRecords.forEach((r) => {
        const docId = sanitizeId(`demo_${uidPrefix}_rec_${r.key}`, 'rec');
        if (existingIds.has(docId)) return;
        const { key: _k, ...payload } = r;
        batch.set(doc(db, 'userRecords', docId), {
          ownerId: uid,
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        pendingWrites++;
      });

      if (pendingWrites > 0) {
        await batch.commit();
      }
      try {
        localStorage.setItem(`mva_cloud_demo_seeded_${uid}`, '1');
      } catch {
        // ignore storage quota errors
      }
      if (manual) {
        setFeedback({
          kind: 'ok',
          text:
            pendingWrites > 0
              ? `Loaded ${pendingWrites} campus demo records across Students, Fees, Notices, and Workspace Archive.`
              : 'Campus demo dataset is already loaded in Cloud Firestore.',
        });
      }
    } catch (err) {
      if (manual) {
        setFeedback({
          kind: 'err',
          text: err instanceof Error ? err.message : 'Failed to seed Cloud Firestore demo records.',
        });
      }
    } finally {
      setBusy(false);
    }
  };

  // Auto-seed once per verified user when all 4 snapshots settle and user workspace is empty
  useEffect(() => {
    if (!authReady || !firebaseUser || !firebaseUser.emailVerified) return;
    if (
      snapshotsLoaded.uid !== firebaseUser.uid ||
      !snapshotsLoaded.stu ||
      !snapshotsLoaded.fee ||
      !snapshotsLoaded.notice ||
      !snapshotsLoaded.rec
    ) {
      return;
    }
    const seedFlagKey = `mva_cloud_demo_seeded_${firebaseUser.uid}`;
    let alreadySeeded = false;
    try {
      alreadySeeded = localStorage.getItem(seedFlagKey) === '1';
    } catch {
      alreadySeeded = false;
    }
    if (alreadySeeded) return;
    if (cloudStudents.length === 0 && cloudFees.length === 0 && userRecords.length === 0) {
      void seedDemoCloudWorkspace(false);
    } else {
      try {
        localStorage.setItem(seedFlagKey, '1');
      } catch {
        // ignore
      }
    }
  }, [authReady, firebaseUser, snapshotsLoaded, cloudStudents.length, cloudFees.length, userRecords.length]);

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return cloudStudents;
    return cloudStudents.filter(
      (s) =>
        s.fullName.toLowerCase().includes(q) ||
        s.schoolId.toLowerCase().includes(q) ||
        s.className.toLowerCase().includes(q) ||
        (s.tcNumber || '').toLowerCase().includes(q) ||
        (s.city || '').toLowerCase().includes(q) ||
        (s.guardianPhone || '').toLowerCase().includes(q)
    );
  }, [cloudStudents, search]);

  const filteredFees = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return cloudFees;
    return cloudFees.filter(
      (f) =>
        f.studentName.toLowerCase().includes(q) ||
        f.studentSchoolId.toLowerCase().includes(q) ||
        f.title.toLowerCase().includes(q) ||
        f.status.toLowerCase().includes(q)
    );
  }, [cloudFees, search]);

  const handleAddStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setFeedback(null);
    const schoolId = clampStr(stuForm.schoolId, BLUEPRINT_LIMITS.schoolIdMax);
    const fullName = clampStr(stuForm.fullName, BLUEPRINT_LIMITS.fullNameMax);
    const className = clampStr(stuForm.className, BLUEPRINT_LIMITS.classNameMax);
    if (
      schoolId.length < BLUEPRINT_LIMITS.schoolIdMin ||
      !BLUEPRINT_LIMITS.schoolIdPattern.test(schoolId) ||
      !fullName ||
      !className
    ) {
      setFeedback({
        kind: 'err',
        text: 'School ID (3–40 letters, numbers, hyphens, underscores), Full Name, and Class are required.',
      });
      return;
    }

    const docId = sanitizeId(`stu_${schoolId}_${Date.now()}`, 'stu');
    const path = `cloudStudents/${docId}`;
    setBusy(true);
    try {
      await setDoc(doc(db, 'cloudStudents', docId), {
        ownerId: firebaseUser.uid,
        schoolId,
        admissionNumber: clampStr(stuForm.admissionNumber, BLUEPRINT_LIMITS.admissionNumberMax),
        fullName,
        className,
        rollNumber: Math.max(1, Math.min(100000, Math.floor(Number(stuForm.rollNumber) || 1))),
        gender: stuForm.gender,
        fatherName: clampStr(stuForm.fatherName, BLUEPRINT_LIMITS.parentNameMax),
        guardianPhone: clampStr(stuForm.guardianPhone, BLUEPRINT_LIMITS.guardianPhoneMax),
        tcNumber: clampStr(stuForm.tcNumber, BLUEPRINT_LIMITS.tcNumberMax),
        tcStatus: clampStr(stuForm.tcStatus || 'Not Applicable', BLUEPRINT_LIMITS.tcStatusMax),
        previousSchool: clampStr(stuForm.previousSchool, BLUEPRINT_LIMITS.previousSchoolMax),
        city: clampStr(stuForm.city, BLUEPRINT_LIMITS.cityMax),
        state: clampStr(stuForm.state, BLUEPRINT_LIMITS.stateMax),
        pinCode: clampStr(stuForm.pinCode, BLUEPRINT_LIMITS.pinCodeMax),
        address: clampStr(stuForm.address, BLUEPRINT_LIMITS.addressMax),
        studentMode: stuForm.studentMode,
        apaarId: clampStr(stuForm.apaarId, BLUEPRINT_LIMITS.govtIdMax),
        penNumber: clampStr(stuForm.penNumber, BLUEPRINT_LIMITS.govtIdMax),
        samagraId: clampStr(stuForm.samagraId, BLUEPRINT_LIMITS.govtIdMax),
        status: 'ACTIVE',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setStuForm((f) => ({
        ...f,
        schoolId: '',
        admissionNumber: '',
        fullName: '',
        rollNumber: f.rollNumber + 1,
        fatherName: '',
        guardianPhone: '',
        tcNumber: '',
        address: '',
      }));
      setFeedback({ kind: 'ok', text: `Saved ${fullName} (${schoolId}) to Cloud Firestore.` });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    } finally {
      setBusy(false);
    }
  };

  const handleBulkCsvImport = async () => {
    if (!firebaseUser || !csvText.trim()) return;
    setFeedback(null);
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) {
      setFeedback({ kind: 'err', text: 'Include a header row and at least one student row.' });
      return;
    }

    const headers = lines[0].split(',').map((h) => h.trim().toLowerCase().replace(/[^a-z0-9]/g, ''));
    const idx = (aliases: string[]) => headers.findIndex((h) => aliases.includes(h));
    const iId = idx(['schoolid', 'studentid', 'id']);
    const iName = idx(['fullname', 'name', 'studentname']);
    const iClass = idx(['class', 'classname']);
    const iRoll = idx(['roll', 'rollnumber', 'rollno']);
    const iFather = idx(['fathername', 'father']);
    const iPhone = idx(['guardianphone', 'phone', 'mobile']);
    const iTc = idx(['tcnumber', 'tcno', 'tc']);
    const iCity = idx(['city']);
    const iAddr = idx(['address', 'presentaddress']);

    if (iName < 0) {
      setFeedback({ kind: 'err', text: 'CSV must have a "Full Name" column.' });
      return;
    }

    setBusy(true);
    let saved = 0;
    try {
      const CHUNK_SIZE = 400; // Strictly under Firestore 500-write batch limit for massive imports
      const rows = lines.slice(1);
      for (let start = 0; start < rows.length; start += CHUNK_SIZE) {
        const chunk = rows.slice(start, start + CHUNK_SIZE);
        const batch = writeBatch(db);
        chunk.forEach((rawLine, offset) => {
          const cols = rawLine.split(',').map((c) => c.trim());
          const fullName = clampStr(cols[iName] || '', BLUEPRINT_LIMITS.fullNameMax);
          if (!fullName) return;
          const rowNum = start + offset + 1;
          const rawId = iId >= 0 ? cols[iId] : `STU-CLD-${String(rowNum).padStart(4, '0')}`;
          const schoolId = sanitizeId(rawId, 'STU').slice(0, BLUEPRINT_LIMITS.schoolIdMax);
          const docId = sanitizeId(`stu_${schoolId}_${Date.now()}_${rowNum}`, 'stu');
          const className = clampStr((iClass >= 0 && cols[iClass]) || 'Class 10 - A', BLUEPRINT_LIMITS.classNameMax);
          const rollNumber = Math.max(1, Math.min(100000, Math.floor(Number(iRoll >= 0 ? cols[iRoll] : rowNum) || rowNum)));
          batch.set(doc(db, 'cloudStudents', docId), {
            ownerId: firebaseUser.uid,
            schoolId: schoolId.length >= 3 ? schoolId : `STU_${rowNum}`,
            fullName,
            className,
            rollNumber,
            fatherName: clampStr(iFather >= 0 ? cols[iFather] : '', BLUEPRINT_LIMITS.parentNameMax),
            guardianPhone: clampStr(iPhone >= 0 ? cols[iPhone] : '', BLUEPRINT_LIMITS.guardianPhoneMax),
            tcNumber: clampStr(iTc >= 0 ? cols[iTc] : '', BLUEPRINT_LIMITS.tcNumberMax),
            tcStatus: iTc >= 0 && cols[iTc] ? 'Submitted & Verified' : 'Not Applicable',
            city: clampStr((iCity >= 0 && cols[iCity]) || 'Burhanpur', BLUEPRINT_LIMITS.cityMax),
            address: clampStr(iAddr >= 0 ? cols[iAddr] : '', BLUEPRINT_LIMITS.addressMax),
            status: 'ACTIVE',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          saved++;
        });
        await batch.commit();
      }
      setCsvImportOpen(false);
      setFeedback({
        kind: 'ok',
        text: `Batch-imported ${saved} student dossiers into Cloud Firestore in 400-record chunks.`,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'cloudStudents');
    } finally {
      setBusy(false);
    }
  };

  const handleAddFee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setFeedback(null);
    const studentSchoolId = clampStr(feeForm.studentSchoolId, BLUEPRINT_LIMITS.schoolIdMax);
    const studentName = clampStr(feeForm.studentName, BLUEPRINT_LIMITS.fullNameMax);
    const title = clampStr(feeForm.title, BLUEPRINT_LIMITS.feeTitleMax);
    if (
      studentSchoolId.length < BLUEPRINT_LIMITS.schoolIdMin ||
      !BLUEPRINT_LIMITS.schoolIdPattern.test(studentSchoolId) ||
      !studentName ||
      !title
    ) {
      setFeedback({ kind: 'err', text: 'Enter valid Student School ID, Name, and Fee Title.' });
      return;
    }

    const docId = sanitizeId(`fee_${studentSchoolId}_${Date.now()}`, 'fee');
    setBusy(true);
    try {
      await setDoc(doc(db, 'cloudFees', docId), {
        ownerId: firebaseUser.uid,
        studentSchoolId,
        studentName,
        className: clampStr(feeForm.className, BLUEPRINT_LIMITS.classNameMax),
        title,
        category: feeForm.category,
        amount: Math.max(0, Number(feeForm.amount) || 0),
        dueDate: clampStr(feeForm.dueDate, BLUEPRINT_LIMITS.dobMax),
        status: 'Pending',
        receiptNumber: '',
        utrRef: '',
        paymentMethod: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setFeeForm((f) => ({ ...f, studentSchoolId: '', studentName: '' }));
      setFeedback({ kind: 'ok', text: `Created cloud fee invoice for ${studentName}.` });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `cloudFees/${docId}`);
    } finally {
      setBusy(false);
    }
  };

  const handleMarkFeePaid = async (fee: CloudFeeDoc) => {
    const path = `cloudFees/${fee.id}`;
    setBusy(true);
    try {
      const receiptNumber = `MVA-CLD-${Date.now().toString().slice(-6)}`;
      await updateDoc(doc(db, 'cloudFees', fee.id), {
        status: 'Paid',
        receiptNumber,
        utrRef: `UTR${Date.now().toString().slice(-8)}`,
        paymentMethod: 'UPI / Cloud Desk',
        updatedAt: serverTimestamp(),
      });
      setFeedback({ kind: 'ok', text: `Marked ${fee.title} paid (${receiptNumber}).` });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    } finally {
      setBusy(false);
    }
  };

  const handleAddNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setFeedback(null);
    const title = clampStr(noticeForm.title, BLUEPRINT_LIMITS.noticeTitleMax);
    const description = clampStr(noticeForm.description, BLUEPRINT_LIMITS.noticeDescMax);
    if (!title || !description) {
      setFeedback({ kind: 'err', text: 'Title and description are required.' });
      return;
    }
    const docId = sanitizeId(`not_${Date.now()}`, 'not');
    setBusy(true);
    try {
      await setDoc(doc(db, 'cloudNotices', docId), {
        ownerId: firebaseUser.uid,
        authorName: clampStr(userProfile?.displayName || firebaseUser.displayName || 'School Portal', BLUEPRINT_LIMITS.displayNameMax),
        title,
        description,
        category: noticeForm.category,
        priority: noticeForm.priority,
        audience: noticeForm.audience,
        pinned: noticeForm.pinned,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setNoticeForm({
        title: '',
        description: '',
        category: 'Announcement',
        priority: 'Normal',
        audience: 'ALL',
        pinned: false,
      });
      setFeedback({ kind: 'ok', text: 'Published notice to Cloud Firestore.' });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `cloudNotices/${docId}`);
    } finally {
      setBusy(false);
    }
  };

  const handleAddUserRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setFeedback(null);
    const title = clampStr(recordForm.title, BLUEPRINT_LIMITS.recordTitleMax);
    const content = clampStr(recordForm.content, BLUEPRINT_LIMITS.recordContentMax);
    if (!title || !content) {
      setFeedback({ kind: 'err', text: 'Record title and content are required.' });
      return;
    }
    const tags = recordForm.tagsRaw
      .split(',')
      .map((t) => clampStr(t, BLUEPRINT_LIMITS.recordTagLenMax))
      .filter(Boolean)
      .slice(0, BLUEPRINT_LIMITS.recordTagsMax);

    const docId = sanitizeId(`rec_${Date.now()}`, 'rec');
    setBusy(true);
    try {
      await setDoc(doc(db, 'userRecords', docId), {
        ownerId: firebaseUser.uid,
        title,
        category: recordForm.category,
        content,
        tags,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setRecordForm((r) => ({ ...r, title: '', content: '' }));
      setFeedback({ kind: 'ok', text: 'Saved personal cloud record.' });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `userRecords/${docId}`);
    } finally {
      setBusy(false);
    }
  };

  const executeConfirmedDelete = async () => {
    if (!confirmDelete) return;
    setBusy(true);
    try {
      const { col, ids } = confirmDelete;
      if (ids.length === 1) {
        await deleteDoc(doc(db, col, ids[0]));
      } else {
        for (let i = 0; i < ids.length; i += 400) {
          const batch = writeBatch(db);
          ids.slice(i, i + 400).forEach((id) => batch.delete(doc(db, col, id)));
          await batch.commit();
        }
      }
      if (col === 'cloudStudents') setSelectedStudentIds([]);
      if (col === 'cloudFees') setSelectedFeeIds([]);
      if (col === 'cloudNotices') setSelectedNoticeIds([]);
      if (col === 'userRecords') setSelectedRecordIds([]);
      setFeedback({ kind: 'ok', text: `Deleted ${ids.length} record(s) from ${col}.` });
      setConfirmDelete(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, confirmDelete.col);
    } finally {
      setBusy(false);
    }
  };

  const handleExportStudentsCsv = () => {
    const headers = [
      'School ID',
      'Admission No',
      'Full Name',
      'Class',
      'Roll No',
      'Father Name',
      'Phone',
      'TC Number',
      'TC Status',
      'City',
      'Address',
      'Status',
    ];
    const escape = (v: unknown) => {
      let s = String(v ?? '');
      if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
      return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const rows = filteredStudents.map((s) =>
      [
        s.schoolId,
        s.admissionNumber || '',
        s.fullName,
        s.className,
        s.rollNumber,
        s.fatherName || '',
        s.guardianPhone || '',
        s.tcNumber || '',
        s.tcStatus || '',
        s.city || '',
        s.address || '',
        s.status,
      ]
        .map(escape)
        .join(',')
    );
    const blob = new Blob([[headers.join(','), ...rows].join('\r\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mva_cloud_students_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePrintCloudSummary = () => {
    printStructuredReport(settings, {
      title: 'Cloud Firestore Institutional Data Report',
      badge: 'CLOUD STORAGE SNAPSHOT',
      subtitle: `Authenticated Account: ${userPrivateInfo?.email || firebaseUser?.email || 'Verified User'}`,
      summaryFields: [
        ['Cloud Students Stored', String(cloudStudents.length)],
        ['Cloud Fee Invoices', String(cloudFees.length)],
        ['Published Cloud Notices', String(cloudNotices.length)],
        ['Personal Workspace Records', String(userRecords.length)],
      ],
      tables: [
        {
          heading: 'Cloud Student Registry',
          columns: [
            { label: 'School ID' },
            { label: 'Student Name' },
            { label: 'Class' },
            { label: 'Roll', align: 'right' },
            { label: 'TC No.' },
            { label: 'City' },
          ],
          rows: filteredStudents.slice(0, 150).map((s) => [
            s.schoolId,
            s.fullName,
            s.className,
            String(s.rollNumber),
            s.tcNumber || '—',
            s.city || '—',
          ]),
        },
      ],
      footerLeft: 'Macro Vision Academy Burhanpur · Cloud Firestore Persistence',
      footerRight: `Printed: ${new Date().toLocaleDateString()}`,
    });
  };

  if (!authReady) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-8 text-center text-xs text-slate-500">
        Connecting to Cloud Firestore...
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-6 sm:p-8 max-w-2xl mx-auto space-y-5 shadow-sm">
        <div className="flex items-start gap-4">
          <div className="w-11 h-11 rounded-xl bg-[#1E3A8A]/10 dark:bg-amber-400/15 text-[#1E3A8A] dark:text-amber-300 flex items-center justify-center shrink-0">
            <Cloud className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Cloud Firestore Big-Data Storage &amp; Google Sign-In
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
              Sign in with your Google account to unlock real-time Cloud Firestore storage designed for massive student directories, chunked 400-record batch CSV imports, fee ledgers, notices, and isolated private profile records.
            </p>
          </div>
        </div>

        {authError && (
          <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <span>{authError}</span>
              <button type="button" onClick={clearAuthError} className="underline font-semibold shrink-0">
                Dismiss
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {authErrorCode === 'auth/unauthorized-domain' && currentHostname && (
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(currentHostname).catch(() => {});
                    setCopiedDomain(true);
                    setTimeout(() => setCopiedDomain(false), 2000);
                  }}
                  className="px-2.5 py-1 rounded-md bg-white dark:bg-slate-900 border border-rose-300 dark:border-rose-800 text-[11px] font-semibold"
                >
                  {copiedDomain ? `Copied ${currentHostname}` : `Copy Domain (${currentHostname})`}
                </button>
              )}
              {isEmbeddedIframe &&
                (authErrorCode === 'auth/popup-blocked' ||
                  authErrorCode === 'auth/popup-closed-by-user' ||
                  authErrorCode === 'auth/operation-not-supported-in-this-environment') &&
                typeof window !== 'undefined' && (
                  <a
                    href={window.location.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2.5 py-1 rounded-md bg-[#1E3A8A] text-white dark:bg-amber-400 dark:text-slate-950 text-[11px] font-semibold"
                  >
                    Open in New Tab to Sign In
                  </a>
                )}
              {!isEmbeddedIframe &&
                (authErrorCode === 'auth/popup-blocked' ||
                  authErrorCode === 'auth/popup-closed-by-user' ||
                  authErrorCode === 'auth/operation-not-supported-in-this-environment') && (
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={() => void signInWithGoogleRedirect()}
                    className="px-2.5 py-1 rounded-md bg-[#1E3A8A] text-white dark:bg-amber-400 dark:text-slate-950 text-[11px] font-semibold"
                  >
                    Try Redirect Sign-In
                  </button>
                )}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-3.5">
            <div className="font-bold text-slate-900 dark:text-white">Document-Scale Storage</div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              Each student, fee invoice, and notice is indexed independently for fast queries at scale.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-3.5">
            <div className="font-bold text-slate-900 dark:text-white">Strict Rule Isolation</div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              Verified Google Auth + split PII subcollections protect contact and family details.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-3.5">
            <div className="font-bold text-slate-900 dark:text-white">Chunked Batch Writes</div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              Imports and bulk actions commit in atomic 400-document batches with zero lockups.
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={authBusy}
          onClick={() => void signInWithGoogle()}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-5 py-2.5 rounded-xl bg-[#1E3A8A] hover:bg-[#172E6E] dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-slate-950 text-xs font-bold transition-colors disabled:opacity-60"
        >
          <ShieldCheck className="w-4 h-4" />
          <span>{authBusy ? 'Signing in...' : 'Connect Google Account (Firebase Auth)'}</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Cloud Identity & Capacity Summary */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          {firebaseUser.photoURL ? (
            <img
              src={firebaseUser.photoURL}
              alt={firebaseUser.displayName || 'User'}
              referrerPolicy="no-referrer"
              className="w-11 h-11 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
            />
          ) : (
            <div className="w-11 h-11 rounded-xl bg-[#1E3A8A] text-white flex items-center justify-center font-bold text-sm shrink-0">
              {(firebaseUser.displayName || firebaseUser.email || 'U').slice(0, 1).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-white truncate">
                {userProfile?.displayName || firebaseUser.displayName || 'Cloud Workspace'}
              </h2>
              <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-[#1E3A8A]/10 text-[#1E3A8A] dark:bg-amber-400/15 dark:text-amber-300">
                {isAdmin ? 'ADMIN CLOUD ACCESS' : 'MEMBER CLOUD ACCESS'}
              </span>
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
              {userPrivateInfo?.email || firebaseUser.email} · Cloud Firestore Enterprise Persistence
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void seedDemoCloudWorkspace(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#1E3A8A]/10 text-[#1E3A8A] dark:bg-amber-400/15 dark:text-amber-300 border border-[#1E3A8A]/20 dark:border-amber-400/30 text-xs font-semibold hover:bg-[#1E3A8A]/15 dark:hover:bg-amber-400/25 disabled:opacity-60"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{busy ? 'Loading...' : 'Load Campus Demo Data'}</span>
          </button>
          <button
            type="button"
            onClick={() => setQueryWindow((w) => w + 250)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Window: {queryWindow} docs</span>
          </button>
          <button
            type="button"
            onClick={handlePrintCloudSummary}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Report</span>
          </button>
          <button
            type="button"
            onClick={() => void signOutGoogle()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs font-semibold hover:bg-rose-50 dark:hover:bg-rose-950/30"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out Google</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4">
          <div className="text-[11px] font-semibold text-slate-500 flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-[#1E3A8A] dark:text-amber-400" />
            <span>Cloud Students</span>
          </div>
          <div className="text-2xl font-bold font-mono mt-1">{cloudStudents.length}</div>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4">
          <div className="text-[11px] font-semibold text-slate-500 flex items-center gap-1.5">
            <Wallet className="w-3.5 h-3.5 text-[#1E3A8A] dark:text-amber-400" />
            <span>Cloud Fee Invoices</span>
          </div>
          <div className="text-2xl font-bold font-mono mt-1">{cloudFees.length}</div>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4">
          <div className="text-[11px] font-semibold text-slate-500 flex items-center gap-1.5">
            <Megaphone className="w-3.5 h-3.5 text-[#1E3A8A] dark:text-amber-400" />
            <span>Cloud Notices</span>
          </div>
          <div className="text-2xl font-bold font-mono mt-1">{cloudNotices.length}</div>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4">
          <div className="text-[11px] font-semibold text-slate-500 flex items-center gap-1.5">
            <FileText className="w-3.5 h-3.5 text-[#1E3A8A] dark:text-amber-400" />
            <span>Personal Cloud Records</span>
          </div>
          <div className="text-2xl font-bold font-mono mt-1">{userRecords.length}</div>
        </div>
      </div>

      {/* Section Switcher + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap gap-1.5 p-1 rounded-xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800">
          {(
            [
              { id: 'students', label: 'Cloud Students', icon: <Users className="w-3.5 h-3.5" /> },
              { id: 'fees', label: 'Cloud Fees', icon: <Wallet className="w-3.5 h-3.5" /> },
              { id: 'notices', label: 'Cloud Notices', icon: <Megaphone className="w-3.5 h-3.5" /> },
              { id: 'records', label: 'My Profile & Records', icon: <Lock className="w-3.5 h-3.5" /> },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSection(t.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                section === t.id
                  ? 'bg-[#1E3A8A] text-white dark:bg-amber-400 dark:text-slate-950'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter cloud records..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F172A] pl-9 pr-3 py-2 text-xs"
          />
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs flex items-center justify-between gap-2 ${
            feedback.kind === 'ok'
              ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200'
              : 'border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="font-semibold underline">
            Close
          </button>
        </div>
      )}

      {/* SECTION 1: CLOUD STUDENTS */}
      {section === 'students' && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold flex items-center gap-2">
                  <Database className="w-4 h-4 text-[#1E3A8A] dark:text-amber-400" />
                  <span>Add Student to Cloud Firestore</span>
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Stores each student dossier as an indexed Firestore document for unlimited scalable storage.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setCsvImportOpen((o) => !o)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>{csvImportOpen ? 'Hide Batch CSV Import' : 'Batch CSV Import'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportStudentsCsv}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export CSV ({filteredStudents.length})</span>
                </button>
              </div>
            </div>

            {csvImportOpen && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold">High-Volume Chunked CSV Import (400 docs/batch)</span>
                  <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-semibold cursor-pointer">
                    <Upload className="w-3 h-3" />
                    <span>Load .CSV File</span>
                    <input
                      type="file"
                      accept=".csv,text/csv"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (file) setCsvText(await file.text());
                      }}
                    />
                  </label>
                </div>
                <textarea
                  rows={5}
                  value={csvText}
                  onChange={(e) => setCsvText(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 text-xs font-mono"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleBulkCsvImport}
                  className="px-4 py-2 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold disabled:opacity-60"
                >
                  {busy ? 'Committing Batches...' : 'Import All Rows to Cloud Firestore'}
                </button>
              </div>
            )}

            <form onSubmit={handleAddStudent} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <input
                type="text"
                required
                placeholder="School ID (e.g. STU-10A-001) *"
                value={stuForm.schoolId}
                onChange={(e) => setStuForm({ ...stuForm, schoolId: e.target.value })}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
              />
              <input
                type="text"
                required
                placeholder="Student Full Name *"
                value={stuForm.fullName}
                onChange={(e) => setStuForm({ ...stuForm, fullName: e.target.value })}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              />
              <input
                type="text"
                required
                placeholder="Class (e.g. Class 10 - A) *"
                value={stuForm.className}
                onChange={(e) => setStuForm({ ...stuForm, className: e.target.value })}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              />
              <input
                type="number"
                min={1}
                required
                placeholder="Roll Number *"
                value={stuForm.rollNumber}
                onChange={(e) => setStuForm({ ...stuForm, rollNumber: Number(e.target.value) })}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
              />
              <input
                type="text"
                placeholder="Father Name"
                value={stuForm.fatherName}
                onChange={(e) => setStuForm({ ...stuForm, fatherName: e.target.value })}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              />
              <input
                type="text"
                placeholder="Guardian Phone"
                value={stuForm.guardianPhone}
                onChange={(e) => setStuForm({ ...stuForm, guardianPhone: e.target.value })}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              />
              <input
                type="text"
                placeholder="TC Number"
                value={stuForm.tcNumber}
                onChange={(e) => setStuForm({ ...stuForm, tcNumber: e.target.value })}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              />
              <input
                type="text"
                placeholder="Full Residential Address"
                value={stuForm.address}
                onChange={(e) => setStuForm({ ...stuForm, address: e.target.value })}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              />
              <div className="sm:col-span-2 lg:col-span-4 flex justify-end">
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold disabled:opacity-60"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{busy ? 'Saving...' : 'Save Student to Cloud'}</span>
                </button>
              </div>
            </form>
          </div>

          <BulkActionBar
            selectedCount={selectedStudentIds.length}
            totalCount={filteredStudents.length}
            allSelected={
              filteredStudents.length > 0 &&
              filteredStudents.every((s) => selectedStudentIds.includes(s.id))
            }
            itemLabel="cloud students"
            onToggleSelectAll={() =>
              setSelectedStudentIds(
                filteredStudents.every((s) => selectedStudentIds.includes(s.id))
                  ? []
                  : filteredStudents.map((s) => s.id)
              )
            }
            onClearSelection={() => setSelectedStudentIds([])}
            onBulkDelete={() =>
              setConfirmDelete({
                col: 'cloudStudents',
                ids: selectedStudentIds,
                label: `${selectedStudentIds.length} cloud student dossiers`,
              })
            }
          />

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500">
                <tr>
                  <th className="p-3 w-8">
                    <input
                      type="checkbox"
                      checked={
                        filteredStudents.length > 0 &&
                        filteredStudents.every((s) => selectedStudentIds.includes(s.id))
                      }
                      onChange={(e) =>
                        setSelectedStudentIds(e.target.checked ? filteredStudents.map((s) => s.id) : [])
                      }
                    />
                  </th>
                  <th className="p-3">School ID</th>
                  <th className="p-3">Student &amp; Guardian</th>
                  <th className="p-3">Class &amp; Roll</th>
                  <th className="p-3">TC &amp; Address</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredStudents.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-500">
                      No students in Cloud Firestore yet. Add one above or run a Batch CSV Import.
                    </td>
                  </tr>
                ) : (
                  filteredStudents.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50 dark:hover:bg-slate-900/40">
                      <td className="p-3">
                        <input
                          type="checkbox"
                          checked={selectedStudentIds.includes(s.id)}
                          onChange={() =>
                            setSelectedStudentIds((prev) =>
                              prev.includes(s.id) ? prev.filter((x) => x !== s.id) : [...prev, s.id]
                            )
                          }
                        />
                      </td>
                      <td className="p-3 font-mono font-semibold text-[#1E3A8A] dark:text-amber-300">
                        {s.schoolId}
                      </td>
                      <td className="p-3">
                        <div className="font-semibold text-slate-900 dark:text-white">{s.fullName}</div>
                        <div className="text-[11px] text-slate-500">
                          {s.fatherName || '—'} {s.guardianPhone ? `· ${s.guardianPhone}` : ''}
                        </div>
                      </td>
                      <td className="p-3">
                        {s.className} · Roll {s.rollNumber}
                      </td>
                      <td className="p-3">
                        <div className="text-[11px]">{s.tcNumber ? `TC: ${s.tcNumber}` : s.tcStatus || '—'}</div>
                        <div className="text-[11px] text-slate-500 truncate max-w-[220px]">
                          {s.address || s.city || '—'}
                        </div>
                      </td>
                      <td className="p-3 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmDelete({
                              col: 'cloudStudents',
                              ids: [s.id],
                              label: `${s.fullName} (${s.schoolId})`,
                            })
                          }
                          className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                          aria-label={`Delete ${s.fullName}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SECTION 2: CLOUD FEES */}
      {section === 'fees' && (
        <div className="space-y-5">
          <form
            onSubmit={handleAddFee}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3"
          >
            <input
              type="text"
              required
              placeholder="Student School ID *"
              value={feeForm.studentSchoolId}
              onChange={(e) => setFeeForm({ ...feeForm, studentSchoolId: e.target.value })}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
            />
            <input
              type="text"
              required
              placeholder="Student Name *"
              value={feeForm.studentName}
              onChange={(e) => setFeeForm({ ...feeForm, studentName: e.target.value })}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            />
            <input
              type="text"
              required
              placeholder="Invoice Title *"
              value={feeForm.title}
              onChange={(e) => setFeeForm({ ...feeForm, title: e.target.value })}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            />
            <select
              value={feeForm.category}
              onChange={(e) => setFeeForm({ ...feeForm, category: e.target.value as CloudFeeDoc['category'] })}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            >
              <option value="Tuition">Tuition</option>
              <option value="Lab">Lab</option>
              <option value="Transport">Transport</option>
              <option value="Annual">Annual</option>
              <option value="Hostel">Hostel</option>
            </select>
            <input
              type="number"
              min={0}
              required
              value={feeForm.amount}
              onChange={(e) => setFeeForm({ ...feeForm, amount: Number(e.target.value) })}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
            />
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold disabled:opacity-60"
            >
              Create Fee Invoice
            </button>
          </form>

          <BulkActionBar
            selectedCount={selectedFeeIds.length}
            totalCount={filteredFees.length}
            allSelected={
              filteredFees.length > 0 &&
              filteredFees.every((f) => selectedFeeIds.includes(f.id))
            }
            itemLabel="fee invoices"
            onToggleSelectAll={() =>
              setSelectedFeeIds(
                filteredFees.every((f) => selectedFeeIds.includes(f.id))
                  ? []
                  : filteredFees.map((f) => f.id)
              )
            }
            onClearSelection={() => setSelectedFeeIds([])}
            onBulkDelete={() =>
              setConfirmDelete({
                col: 'cloudFees',
                ids: selectedFeeIds,
                label: `${selectedFeeIds.length} cloud fee invoices`,
              })
            }
          />

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500">
                <tr>
                  <th className="p-3 w-8" />
                  <th className="p-3">Student</th>
                  <th className="p-3">Invoice</th>
                  <th className="p-3">Amount</th>
                  <th className="p-3">Status / Receipt</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredFees.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-500">
                      No cloud fee invoices yet.
                    </td>
                  </tr>
                ) : (
                  filteredFees.map((f) => (
                    <tr key={f.id}>
                      <td className="p-3">
                        <input
                          type="checkbox"
                          checked={selectedFeeIds.includes(f.id)}
                          onChange={() =>
                            setSelectedFeeIds((prev) =>
                              prev.includes(f.id) ? prev.filter((x) => x !== f.id) : [...prev, f.id]
                            )
                          }
                        />
                      </td>
                      <td className="p-3">
                        <div className="font-semibold">{f.studentName}</div>
                        <div className="font-mono text-[11px] text-slate-500">{f.studentSchoolId}</div>
                      </td>
                      <td className="p-3">
                        {f.title} <span className="text-[11px] text-slate-500">({f.category})</span>
                      </td>
                      <td className="p-3 font-mono font-bold">₹{Number(f.amount).toLocaleString()}</td>
                      <td className="p-3">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                            f.status === 'Paid'
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                              : 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                          }`}
                        >
                          {f.status}
                        </span>
                        {f.receiptNumber && (
                          <div className="font-mono text-[10px] text-slate-500 mt-0.5">{f.receiptNumber}</div>
                        )}
                      </td>
                      <td className="p-3 text-right space-x-1.5">
                        {f.status !== 'Paid' && (
                          <button
                            type="button"
                            onClick={() => void handleMarkFeePaid(f)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-semibold"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Mark Paid</span>
                          </button>
                        )}
                        {(f.status !== 'Paid' || isAdmin) && (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmDelete({
                                col: 'cloudFees',
                                ids: [f.id],
                                label: `${f.title} (${f.studentName})`,
                              })
                            }
                            className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SECTION 3: CLOUD NOTICES */}
      {section === 'notices' && (
        <div className="space-y-5">
          <form
            onSubmit={handleAddNotice}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <input
                type="text"
                required
                placeholder="Notice Headline *"
                value={noticeForm.title}
                onChange={(e) => setNoticeForm({ ...noticeForm, title: e.target.value })}
                className="sm:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              />
              <select
                value={noticeForm.category}
                onChange={(e) =>
                  setNoticeForm({ ...noticeForm, category: e.target.value as CloudNoticeDoc['category'] })
                }
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              >
                <option value="Announcement">Announcement</option>
                <option value="PTM">PTM</option>
                <option value="Exam">Exam</option>
                <option value="Event">Event</option>
                <option value="Emergency">Emergency</option>
              </select>
              <select
                value={noticeForm.audience}
                onChange={(e) =>
                  setNoticeForm({ ...noticeForm, audience: e.target.value as CloudNoticeDoc['audience'] })
                }
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              >
                <option value="ALL">All Users</option>
                <option value="PARENTS">Parents</option>
                <option value="STUDENTS">Students</option>
                <option value="TEACHERS">Teachers</option>
              </select>
            </div>
            <textarea
              rows={2}
              required
              placeholder="Notice circular text *"
              value={noticeForm.description}
              onChange={(e) => setNoticeForm({ ...noticeForm, description: e.target.value })}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            />
            <div className="flex items-center justify-between">
              <label className="inline-flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={noticeForm.pinned}
                  onChange={(e) => setNoticeForm({ ...noticeForm, pinned: e.target.checked })}
                />
                <span>Pin Notice</span>
              </label>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold disabled:opacity-60"
              >
                Publish Cloud Notice
              </button>
            </div>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {cloudNotices.map((n) => (
              <div
                key={n.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-semibold text-[#1E3A8A] dark:text-amber-300">
                      {n.category} · {n.audience} {n.pinned ? '· Pinned' : ''}
                    </div>
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">{n.title}</h4>
                  </div>
                  {(n.ownerId === firebaseUser.uid || isAdmin) && (
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmDelete({ col: 'cloudNotices', ids: [n.id], label: n.title })
                      }
                      className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{n.description}</p>
                <div className="text-[11px] text-slate-400">By {n.authorName}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SECTION 4: PROFILE (SPLIT PII) & PERSONAL CLOUD RECORDS */}
      {section === 'records' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                await updateMyCloudProfile(profileForm);
                setFeedback({ kind: 'ok', text: 'Updated split public/private Cloud Firestore profile.' });
              } finally {
                setBusy(false);
              }
            }}
            className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-3 h-fit"
          >
            <h3 className="text-sm font-bold flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-[#1E3A8A] dark:text-amber-400" />
              <span>Isolated Private Profile &amp; Contact Info</span>
            </h3>
            <p className="text-[11px] text-slate-500">
              PII (email, phone, address) is stored in a restricted subcollection readable only by you or verified admins.
            </p>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">Display Name</label>
              <input
                type="text"
                required
                value={profileForm.displayName}
                onChange={(e) => setProfileForm({ ...profileForm, displayName: e.target.value })}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">Linked School ID (Optional)</label>
              <input
                type="text"
                value={profileForm.schoolId}
                onChange={(e) => setProfileForm({ ...profileForm, schoolId: e.target.value })}
                placeholder="e.g. Adminmva or STU-10A-001"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">Phone</label>
              <input
                type="text"
                value={profileForm.phone}
                onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">Address</label>
              <input
                type="text"
                value={profileForm.address}
                onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold"
            >
              Save Private Profile
            </button>
          </form>

          <div className="lg:col-span-7 space-y-4">
            <form
              onSubmit={handleAddUserRecord}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-3"
            >
              <h3 className="text-sm font-bold">Save Persistent Workspace Record</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  placeholder="Record Title *"
                  value={recordForm.title}
                  onChange={(e) => setRecordForm({ ...recordForm, title: e.target.value })}
                  className="sm:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                />
                <select
                  value={recordForm.category}
                  onChange={(e) =>
                    setRecordForm({ ...recordForm, category: e.target.value as UserRecordDoc['category'] })
                  }
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                >
                  <option value="Note">Note</option>
                  <option value="Archive">Archive</option>
                  <option value="Dataset">Dataset</option>
                  <option value="Audit">Audit</option>
                </select>
              </div>
              <textarea
                rows={3}
                required
                placeholder="Write notes, dataset logs, or institutional archive details..."
                value={recordForm.content}
                onChange={(e) => setRecordForm({ ...recordForm, content: e.target.value })}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <input
                  type="text"
                  placeholder="Tags (comma-separated, max 10)"
                  value={recordForm.tagsRaw}
                  onChange={(e) => setRecordForm({ ...recordForm, tagsRaw: e.target.value })}
                  className="flex-1 min-w-[200px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold"
                >
                  Save to Cloud
                </button>
              </div>
            </form>

            <BulkActionBar
              selectedCount={selectedRecordIds.length}
              totalCount={userRecords.length}
              allSelected={
                userRecords.length > 0 &&
                userRecords.every((r) => selectedRecordIds.includes(r.id))
              }
              itemLabel="cloud records"
              onToggleSelectAll={() =>
                setSelectedRecordIds(
                  userRecords.every((r) => selectedRecordIds.includes(r.id))
                    ? []
                    : userRecords.map((r) => r.id)
                )
              }
              onClearSelection={() => setSelectedRecordIds([])}
              onBulkDelete={() =>
                setConfirmDelete({
                  col: 'userRecords',
                  ids: selectedRecordIds,
                  label: `${selectedRecordIds.length} cloud records`,
                })
              }
            />

            <div className="space-y-3">
              {userRecords.map((r) => (
                <div
                  key={r.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4 flex items-start justify-between gap-3"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <input
                      type="checkbox"
                      checked={selectedRecordIds.includes(r.id)}
                      onChange={() =>
                        setSelectedRecordIds((prev) =>
                          prev.includes(r.id) ? prev.filter((x) => x !== r.id) : [...prev, r.id]
                        )
                      }
                      className="mt-1"
                    />
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold text-[#1E3A8A] dark:text-amber-300">
                        {r.category}
                      </div>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white">{r.title}</h4>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 whitespace-pre-wrap break-words">
                        {r.content}
                      </p>
                      {r.tags && r.tags.length > 0 && (
                        <div className="text-[11px] text-slate-400 mt-1.5 font-mono">
                          Tags: {r.tags.join(', ')}
                        </div>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmDelete({ col: 'userRecords', ids: [r.id], label: r.title })
                    }
                    className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title="Delete Cloud Firestore Record(s)"
        description={
          confirmDelete
            ? `Permanently delete ${confirmDelete.label} from Cloud Firestore?`
            : ''
        }
        confirmLabel="Delete Permanently"
        busy={busy}
        onCancel={() => setConfirmDelete(null)}
        onConfirm={executeConfirmedDelete}
      />
    </div>
  );
};
