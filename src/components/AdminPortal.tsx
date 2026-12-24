import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  Activity,
  AlertTriangle,
  ArrowRightLeft,
  BookOpen,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Cloud,
  Copy,
  CreditCard,
  Database,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  Landmark,
  Megaphone,
  MessageSquare,
  Palette,
  Printer,
  RefreshCw,
  Search,
  Shield,
  Trash2,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import {
  printCredentialSlip,
  printFeeReceipt,
  printStructuredReport,
  printStudentDossier,
  printStudentIdCard,
} from '../lib/printDocuments';
import { StudentDossierCards } from './StudentDossierCards';
import {
  AuditLogItem,
  AuthUser,
  ClassItem,
  ClassSubjectAllocation,
  FeeInvoice,
  PortalAccountRecord,
  SchoolSettings,
  StudentClassHistoryItem,
  StudentRecord,
  SubjectItem,
  WingItem,
} from '../types';
import { AccountEditModal } from './AccountEditModal';
import { BulkActionBar } from './BulkActionBar';
import { ConfirmDialog } from './ConfirmDialog';
import { PortalLayout, NavTab } from './PortalLayout';
import { CloudDatabaseHub } from './CloudDatabaseHub';
import { MvaCampusGuideView } from './MvaCampusGuideView';
import { MVA_OFFICIAL_FEE_PRESETS_2027_28 } from '../lib/mvaOfficialData';
import { StudentEditModal, ShiftClassModal } from './StudentEditAndShiftModals';
import {
  GalleryView,
  HomeworkAndNotesView,
  MessagesView,
  NoticeBoardView,
  SchoolCalendarView,
  TimetableView,
} from './SharedCampusViews';

type AdminDeleteTarget =
  | { kind: 'student'; item: StudentRecord }
  | { kind: 'students-bulk'; ids: number[] }
  | { kind: 'students-delete-all' }
  | { kind: 'user'; item: any }
  | { kind: 'users-bulk'; ids: number[]; label: string }
  | { kind: 'class'; item: ClassItem }
  | { kind: 'classes-bulk'; ids: number[] }
  | { kind: 'subject'; item: SubjectItem }
  | { kind: 'subjects-bulk'; ids: number[] }
  | { kind: 'allocation'; item: ClassSubjectAllocation }
  | { kind: 'allocations-bulk'; ids: number[] }
  | { kind: 'fee'; item: FeeInvoice }
  | { kind: 'fees-bulk'; ids: number[] }
  | { kind: 'wing'; item: WingItem };

interface AdminPortalProps {
  user: AuthUser;
  settings: SchoolSettings | null;
  onSettingsUpdated: (s: SchoolSettings) => void;
  onLogout: () => void;
  darkMode: boolean;
  onToggleDark: () => void;
  externalTabRequest?: { tab: string; searchTerm?: string; nonce: number } | null;
  initialTab?: string;
}

export const AdminPortal: React.FC<AdminPortalProps> = ({
  user,
  settings,
  onSettingsUpdated,
  onLogout,
  darkMode,
  onToggleDark,
  externalTabRequest,
  initialTab,
}) => {
  const [activeTab, setActiveTab] = useState(initialTab || 'overview');
  const [overview, setOverview] = useState<any>(null);
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [allocations, setAllocations] = useState<ClassSubjectAllocation[]>([]);

  // Student inspection & editing state
  const [inspectStudent, setInspectStudent] = useState<StudentRecord | null>(null);
  const [inspectHistory, setInspectHistory] = useState<StudentClassHistoryItem[]>([]);
  const [editStudentModal, setEditStudentModal] = useState<StudentRecord | null>(null);
  const [shiftStudentTargets, setShiftStudentTargets] = useState<StudentRecord[]>([]);
  const [editAccountModal, setEditAccountModal] = useState<PortalAccountRecord | null>(null);

  // Student Portal Logins & Directory State (read + login issuance; enrollment is in EnrollmentStaffPortal)
  const [dirStudents, setDirStudents] = useState<StudentRecord[]>([]);
  const [dirTotal, setDirTotal] = useState(0);
  const [dirPage, setDirPage] = useState(1);
  const [dirTotalPages, setDirTotalPages] = useState(1);
  const [dirLimit, setDirLimit] = useState(25);
  const [dirSearch, setDirSearch] = useState('');
  const [dirClassFilter, setDirClassFilter] = useState('');
  const [dirLoginFilter, setDirLoginFilter] = useState('');
  const [dirSort, setDirSort] = useState<'newest' | 'asc'>('newest');
  const [dirLoading, setDirLoading] = useState(false);
  const [loginStats, setLoginStats] = useState({
    totalStudents: 0,
    activeLogins: 0,
    pendingPasswords: 0,
    disabledLogins: 0,
  });

  const [exportingCsv, setExportingCsv] = useState(false);
  const [backingUp, setBackingUp] = useState(false);
  const [reconcilingFeeId, setReconcilingFeeId] = useState<number | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<AdminDeleteTarget | null>(null);
  const [deletingItem, setDeletingItem] = useState(false);
  const [actionError, setActionError] = useState('');

  // Multi-select bulk delete state per admin table
  const [selectedDirIds, setSelectedDirIds] = useState<number[]>([]);
  const [selectedEnrIds, setSelectedEnrIds] = useState<number[]>([]);
  const [selectedFeeStaffIds, setSelectedFeeStaffIds] = useState<number[]>([]);
  const [selectedClassIds, setSelectedClassIds] = useState<number[]>([]);
  const [selectedSubjectIds, setSelectedSubjectIds] = useState<number[]>([]);
  const [selectedAllocIds, setSelectedAllocIds] = useState<number[]>([]);
  const [selectedUserIds, setSelectedUserIds] = useState<number[]>([]);
  const [selectedAdminFeeIds, setSelectedAdminFeeIds] = useState<number[]>([]);

  const toggleId = (id: number, setter: React.Dispatch<React.SetStateAction<number[]>>) => {
    setter((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  // Dedicated Enrollment Staff Logins State (Admin-only issuance)
  const [enrStaffList, setEnrStaffList] = useState<any[]>([]);
  const [enrLoading, setEnrLoading] = useState(false);
  const [enrForm, setEnrForm] = useState({
    username: '',
    fullName: '',
    phone: '+91 ',
    password: '',
  });
  const [enrShowPass, setEnrShowPass] = useState(false);
  const [enrSubmitting, setEnrSubmitting] = useState(false);
  const [enrFormErr, setEnrFormErr] = useState('');
  const [issuedEnrCard, setIssuedEnrCard] = useState<{
    username: string;
    fullName: string;
    password: string;
  } | null>(null);
  const [copiedEnrId, setCopiedEnrId] = useState(false);

  // Dedicated Fees Management Staff Logins State (Admin-only issuance)
  const [feeStaffList, setFeeStaffList] = useState<any[]>([]);
  const [feeStaffLoading, setFeeStaffLoading] = useState(false);
  const [feeStaffForm, setFeeStaffForm] = useState({
    username: '',
    fullName: '',
    phone: '+91 ',
    password: '',
  });
  const [feeStaffShowPass, setFeeStaffShowPass] = useState(false);
  const [feeStaffSubmitting, setFeeStaffSubmitting] = useState(false);
  const [feeStaffFormErr, setFeeStaffFormErr] = useState('');
  const [issuedFeeStaffCard, setIssuedFeeStaffCard] = useState<{
    username: string;
    fullName: string;
    password: string;
  } | null>(null);
  const [copiedFeeStaffId, setCopiedFeeStaffId] = useState(false);

  // Campus Wings & Dedicated Wing Heads State
  const [wingsList, setWingsList] = useState<WingItem[]>([]);
  const [wingsLoading, setWingsLoading] = useState(false);
  const [wingHeadsList, setWingHeadsList] = useState<any[]>([]);
  const [selectedWingHeadIds, setSelectedWingHeadIds] = useState<number[]>([]);
  const [wingForm, setWingForm] = useState({
    name: '',
    gradeRangeLabel: '',
    minGrade: '1',
    maxGrade: '12',
    genderScope: 'Both',
    headDesignation: 'Deputy Principal',
  });
  const [wingSubmitting, setWingSubmitting] = useState(false);
  const [wingFormErr, setWingFormErr] = useState('');
  const [wingHeadForm, setWingHeadForm] = useState({
    username: '',
    fullName: '',
    designation: 'Deputy Principal',
    phone: '+91 ',
    password: '',
    wingId: '',
  });
  const [wingHeadShowPass, setWingHeadShowPass] = useState(false);
  const [wingHeadSubmitting, setWingHeadSubmitting] = useState(false);
  const [wingHeadFormErr, setWingHeadFormErr] = useState('');
  const [issuedWingHeadCard, setIssuedWingHeadCard] = useState<{
    username: string;
    fullName: string;
    designation: string;
    wingName: string;
    password: string;
  } | null>(null);
  const [copiedWingHeadId, setCopiedWingHeadId] = useState(false);
  const [editWingModal, setEditWingModal] = useState<WingItem | null>(null);
  const [editWingForm, setEditWingForm] = useState({
    name: '',
    gradeRangeLabel: '',
    minGrade: '1',
    maxGrade: '12',
    genderScope: 'Both',
    headDesignation: 'Deputy Principal',
    headUserId: '',
  });
  const [editWingErr, setEditWingErr] = useState('');
  const [editWingSaving, setEditWingSaving] = useState(false);

  // Classes & Subjects forms
  const [classForm, setClassForm] = useState({ name: '', section: '', roomNumber: '', classTeacherId: '', wingId: '' });
  const [classWingFilter, setClassWingFilter] = useState('');
  const [classFormErr, setClassFormErr] = useState('');
  const [subjectForm, setSubjectForm] = useState({ name: '', code: '', department: 'Sciences' });
  const [subjectFormErr, setSubjectFormErr] = useState('');
  const [allocForm, setAllocForm] = useState({ classId: '', subjectId: '', teacherId: '' });
  const [teachersList, setTeachersList] = useState<any[]>([]);

  // Users / Faculty / Accounts
  const [usersList, setUsersList] = useState<any[]>([]);
  const [userTotal, setUserTotal] = useState(0);
  const [userPage, setUserPage] = useState(1);
  const [userRoleFilter, setUserRoleFilter] = useState('TEACHER');
  const [userSearch, setUserSearch] = useState('');
  const [newUserForm, setNewUserForm] = useState({
    username: '',
    role: 'TEACHER',
    fullName: '',
    phone: '',
    password: '',
    assignedClassId: '',
  });
  const [userFormErr, setUserFormErr] = useState('');
  const [passwordModal, setPasswordModal] = useState<{
    kind: 'user' | 'student';
    id: number;
    username: string;
    fullName: string;
    hasExistingPassword?: boolean;
  } | null>(null);
  const [modalUsername, setModalUsername] = useState('');
  const [modalPassword, setModalPassword] = useState('');
  const [modalRequireChange, setModalRequireChange] = useState(false);
  const [modalError, setModalError] = useState('');
  const [passwordToast, setPasswordToast] = useState('');

  // Fees
  const [feesList, setFeesList] = useState<FeeInvoice[]>([]);
  const [feeSummary, setFeeSummary] = useState({ collected: 0, pending: 0 });
  const [feeTotal, setFeeTotal] = useState(0);
  const [feePage, setFeePage] = useState(1);
  const [feeStatusFilter, setFeeStatusFilter] = useState('All Statuses');
  const [feeSearch, setFeeSearch] = useState('');
  const [newFeeForm, setNewFeeForm] = useState({
    classId: '',
    title: 'Annual Tech & STEM Lab Fee',
    category: 'Lab',
    amount: '3500',
    dueDate: '2026-12-25',
  });

  // Audit Logs & Branding
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [auditQuery, setAuditQuery] = useState('');
  const [brandForm, setBrandForm] = useState<SchoolSettings | null>(settings);
  const [brandSaved, setBrandSaved] = useState(false);

  useEffect(() => {
    if (settings) setBrandForm(settings);
  }, [settings]);

  useEffect(() => {
    if (externalTabRequest) {
      const targetTab =
        externalTabRequest.tab === 'students' ||
        externalTabRequest.tab === 'parents' ||
        externalTabRequest.tab === 'parent-links'
          ? 'student-directory'
          : externalTabRequest.tab;
      setActiveTab(targetTab);
      if (externalTabRequest.searchTerm) {
        setDirSearch(externalTabRequest.searchTerm);
        setDirPage(1);
      }
    }
  }, [externalTabRequest]);

  const loadCore = async () => {
    const [ovR, clR, subR, alR, tR, wR] = await Promise.all([
      apiFetch('/api/admin/overview'),
      apiFetch('/api/admin/classes'),
      apiFetch('/api/admin/subjects'),
      apiFetch('/api/admin/class-subjects'),
      apiFetch('/api/admin/users?role=TEACHER&limit=100'),
      apiFetch('/api/admin/wings'),
    ]);
    if (ovR.ok) setOverview(await ovR.json());
    if (clR.ok) {
      const cls = await clR.json();
      setClasses(cls);
      setSelectedClassIds([]);
      if (cls.length && !newFeeForm.classId) {
        const firstId = String(cls[0].id);
        setNewFeeForm((f) => ({ ...f, classId: firstId }));
      }
    }
    if (subR.ok) {
      setSubjects(await subR.json());
      setSelectedSubjectIds([]);
    }
    if (alR.ok) {
      setAllocations(await alR.json());
      setSelectedAllocIds([]);
    }
    if (tR.ok) {
      const td = await tR.json();
      setTeachersList(td.users || []);
    }
    if (wR.ok) {
      const wl: WingItem[] = await wR.json();
      setWingsList(wl);
      if (wl.length && !wingHeadForm.wingId) {
        setWingHeadForm((f) => ({ ...f, wingId: String(wl[0].id) }));
      }
    }
  };

  useEffect(() => {
    loadCore();
  }, []);

  const loadDirStudents = async () => {
    setDirLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(dirPage),
        limit: String(dirLimit),
        search: dirSearch,
        classId: dirClassFilter,
        loginStatus: dirLoginFilter,
        sort: dirSort,
      });
      const res = await apiFetch(`/api/admin/students?${qs.toString()}`);
      if (res.ok) {
        const d = await res.json();
        setDirStudents(d.students || []);
        setSelectedDirIds([]);
        setDirTotal(d.total || 0);
        setDirTotalPages(d.totalPages || 1);
        if (d.loginStats) setLoginStats(d.loginStats);
      }
    } finally {
      setDirLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'student-directory') {
      loadDirStudents();
    }
  }, [activeTab, dirPage, dirLimit, dirSearch, dirClassFilter, dirLoginFilter, dirSort]);

  const fetchNextEnrollmentStaffId = async () => {
    try {
      const res = await apiFetch('/api/admin/enrollment-staff/next-id');
      if (res.ok) {
        const d = await res.json();
        if (d.staffId) {
          setEnrForm((f) => ({ ...f, username: d.staffId }));
        }
      }
    } catch {
      // ignore
    }
  };

  const loadEnrollmentStaff = async () => {
    setEnrLoading(true);
    try {
      const res = await apiFetch('/api/admin/users?role=ENROLLMENT_STAFF&limit=100');
      if (res.ok) {
        const d = await res.json();
        setEnrStaffList(d.users || []);
        setSelectedEnrIds([]);
      }
    } finally {
      setEnrLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'enrollment-staff') {
      loadEnrollmentStaff();
      fetchNextEnrollmentStaffId();
    }
  }, [activeTab]);

  const fetchNextFeeStaffId = async () => {
    try {
      const res = await apiFetch('/api/admin/fee-staff/next-id');
      if (res.ok) {
        const d = await res.json();
        if (d.staffId) {
          setFeeStaffForm((f) => ({ ...f, username: d.staffId }));
        }
      }
    } catch {
      // ignore
    }
  };

  const loadFeeStaff = async () => {
    setFeeStaffLoading(true);
    try {
      const res = await apiFetch('/api/admin/users?role=FEE_STAFF&limit=100');
      if (res.ok) {
        const d = await res.json();
        setFeeStaffList(d.users || []);
        setSelectedFeeStaffIds([]);
      }
    } finally {
      setFeeStaffLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'fee-staff') {
      loadFeeStaff();
      fetchNextFeeStaffId();
    }
  }, [activeTab]);

  const fetchNextWingHeadId = async () => {
    try {
      const res = await apiFetch('/api/admin/wing-heads/next-id');
      if (res.ok) {
        const d = await res.json();
        if (d.staffId) {
          setWingHeadForm((f) => ({ ...f, username: d.staffId }));
        }
      }
    } catch {
      // ignore
    }
  };

  const loadWingsData = async () => {
    setWingsLoading(true);
    try {
      const [wRes, uRes] = await Promise.all([
        apiFetch('/api/admin/wings'),
        apiFetch('/api/admin/users?role=WING_HEAD&limit=100'),
      ]);
      if (wRes.ok) {
        const wl: WingItem[] = await wRes.json();
        setWingsList(wl);
        if (wl.length && !wingHeadForm.wingId) {
          setWingHeadForm((f) => ({ ...f, wingId: String(wl[0].id) }));
        }
      }
      if (uRes.ok) {
        const ud = await uRes.json();
        setWingHeadsList(ud.users || []);
        setSelectedWingHeadIds([]);
      }
    } finally {
      setWingsLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'wings') {
      loadWingsData();
      fetchNextWingHeadId();
    }
  }, [activeTab]);

  const loadUsers = async () => {
    const qs = new URLSearchParams({
      role: userRoleFilter,
      search: userSearch,
      page: String(userPage),
      limit: '25',
    });
    const res = await apiFetch(`/api/admin/users?${qs.toString()}`);
    if (res.ok) {
      const d = await res.json();
      setUsersList(d.users || []);
      setSelectedUserIds([]);
      setUserTotal(d.total || 0);
    }
  };

  useEffect(() => {
    if (activeTab === 'users') loadUsers();
  }, [activeTab, userRoleFilter, userSearch, userPage]);

  const loadFees = async () => {
    const qs = new URLSearchParams({
      status: feeStatusFilter,
      search: feeSearch,
      page: String(feePage),
      limit: '25',
    });
    const res = await apiFetch(`/api/admin/fees?${qs.toString()}`);
    if (res.ok) {
      const d = await res.json();
      setFeesList(d.fees || []);
      setSelectedAdminFeeIds([]);
      setFeeTotal(d.total || 0);
      setFeeSummary(d.summary || { collected: 0, pending: 0 });
    }
  };

  useEffect(() => {
    if (activeTab === 'fees') loadFees();
  }, [activeTab, feeStatusFilter, feeSearch, feePage]);

  const loadLogs = async () => {
    const res = await apiFetch(`/api/admin/audit-logs?q=${encodeURIComponent(auditQuery)}`);
    if (res.ok) setAuditLogs(await res.json());
  };

  useEffect(() => {
    if (activeTab === 'activity') loadLogs();
  }, [activeTab, auditQuery]);

  const tabs: NavTab[] = [
    { id: 'overview', label: 'Overview', icon: <Activity className="w-4 h-4" /> },
    { id: 'student-directory', label: 'Student Logins', icon: <Users className="w-4 h-4" /> },
    { id: 'enrollment-staff', label: 'Enrollment Staff', icon: <KeyRound className="w-4 h-4" /> },
    { id: 'fee-staff', label: 'Fees Staff', icon: <Wallet className="w-4 h-4" /> },
    { id: 'wings', label: 'Wing Heads & Buildings', icon: <Landmark className="w-4 h-4" /> },
    { id: 'classes', label: 'Classes & Teachers', icon: <Building2 className="w-4 h-4" /> },
    { id: 'users', label: 'Faculty & Accounts', icon: <Shield className="w-4 h-4" /> },
    { id: 'fees', label: 'Fee Management', icon: <CreditCard className="w-4 h-4" /> },
    { id: 'homework', label: 'Homework & Tasks', icon: <BookOpen className="w-4 h-4" /> },
    { id: 'notes', label: 'Notes Library', icon: <FileText className="w-4 h-4" /> },
    { id: 'messages', label: 'Messages', icon: <MessageSquare className="w-4 h-4" /> },
    { id: 'notices', label: 'Notice Board', icon: <Megaphone className="w-4 h-4" /> },
    { id: 'timetable', label: 'Class Timetable', icon: <Clock className="w-4 h-4" /> },
    { id: 'gallery', label: 'Campus Gallery', icon: <Users className="w-4 h-4" /> },
    { id: 'calendar', label: 'School Calendar', icon: <Calendar className="w-4 h-4" /> },
    { id: 'activity', label: 'Activity Logs', icon: <BookOpen className="w-4 h-4" /> },
    { id: 'mva-campus', label: 'MVA Campus Guide', icon: <Landmark className="w-4 h-4" /> },
    { id: 'cloud-db', label: 'Cloud Database', icon: <Cloud className="w-4 h-4" /> },
    { id: 'branding', label: 'School Branding', icon: <Palette className="w-4 h-4" /> },
  ];

  const handleDownloadBackup = async () => {
    setBackingUp(true);
    setActionError('');
    try {
      const res = await apiFetch('/api/admin/backup');
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setActionError(d.error || 'Could not export database backup.');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `mva_campus_backup_${new Date().toISOString().slice(0, 10)}.db`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } finally {
      setBackingUp(false);
    }
  };

  const handleExportCsv = async () => {
    setExportingCsv(true);
    try {
      const qs = new URLSearchParams({
        search: dirSearch,
        classId: dirClassFilter,
        loginStatus: dirLoginFilter,
      });
      const res = await apiFetch(`/api/admin/students/export?${qs.toString()}`);
      if (!res.ok) return;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'mva_students_export.csv';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } finally {
      setExportingCsv(false);
    }
  };

  const openInspectDrawer = async (st: StudentRecord) => {
    setInspectStudent(st);
    setInspectHistory([]);
    try {
      const res = await apiFetch(`/api/admin/students/${st.id}/class-history`);
      if (res.ok) {
        const d = await res.json();
        setInspectHistory(Array.isArray(d) ? d : d?.history || []);
      }
    } catch {
      // ignore
    }
  };

  const handleToggleStudentLoginStatus = async (st: StudentRecord) => {
    const nextStatus = st.portalAccountStatus === 'DISABLED' ? 'ACTIVE' : 'DISABLED';
    const res = await apiFetch(`/api/admin/students/${st.id}/login-status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      setPasswordToast(
        nextStatus === 'ACTIVE'
          ? `Student login enabled for ${st.schoolId}.`
          : `Student login disabled for ${st.schoolId}.`
      );
      setTimeout(() => setPasswordToast(''), 4000);
      loadDirStudents();
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete) return;
    setDeletingItem(true);
    setActionError('');
    try {
      const showToast = (msg: string) => {
        setPasswordToast(msg);
        setTimeout(() => setPasswordToast(''), 4000);
      };

      if (confirmDelete.kind === 'student') {
        const st = confirmDelete.item;
        const res = await apiFetch(`/api/admin/students/${st.id}`, { method: 'DELETE' });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) {
          setActionError(d.error || 'Could not remove student.');
          setConfirmDelete(null);
          return;
        }
        showToast(`Removed student ${st.schoolId} (${st.fullName}).`);
        setConfirmDelete(null);
        await Promise.all([loadDirStudents(), loadCore()]);
      } else if (confirmDelete.kind === 'students-bulk') {
        const res = await apiFetch('/api/admin/students/bulk-delete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ids: confirmDelete.ids }),
        });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) {
          setActionError(d.error || 'Could not bulk delete students.');
          setConfirmDelete(null);
          return;
        }
        showToast(`Removed ${d.deletedCount ?? confirmDelete.ids.length} student record(s).`);
        setSelectedDirIds([]);
        setConfirmDelete(null);
        await Promise.all([loadDirStudents(), loadCore()]);
      } else if (confirmDelete.kind === 'students-delete-all') {
        const res = await apiFetch('/api/admin/students/delete-all', { method: 'POST' });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) {
          setActionError(d.error || 'Could not delete all students.');
          setConfirmDelete(null);
          return;
        }
        showToast(`Purged ${d.deletedStudents ?? 0} students and all linked student records.`);
        setSelectedDirIds([]);
        setConfirmDelete(null);
        await Promise.all([loadDirStudents(), loadCore()]);
      } else if (confirmDelete.kind === 'user') {
        const u = confirmDelete.item;
        const res = await apiFetch(`/api/admin/users/${u.id}`, { method: 'DELETE' });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) {
          setActionError(d.error || 'Could not remove account.');
          setConfirmDelete(null);
          return;
        }
        showToast(`Removed account ${u.username}.`);
        setConfirmDelete(null);
        await Promise.all([
          loadEnrollmentStaff(),
          loadFeeStaff(),
          loadWingsData(),
          loadCore(),
          activeTab === 'users' ? loadUsers() : Promise.resolve(),
        ]);
      } else if (confirmDelete.kind === 'users-bulk') {
        const res = await apiFetch('/api/admin/users/bulk-delete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ids: confirmDelete.ids }),
        });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) {
          setActionError(d.error || 'Could not bulk delete accounts.');
          setConfirmDelete(null);
          return;
        }
        showToast(`Removed ${d.deletedCount ?? confirmDelete.ids.length} account(s).`);
        setSelectedEnrIds([]);
        setSelectedFeeStaffIds([]);
        setSelectedWingHeadIds([]);
        setSelectedUserIds([]);
        setConfirmDelete(null);
        await Promise.all([
          loadEnrollmentStaff(),
          loadFeeStaff(),
          loadWingsData(),
          loadCore(),
          activeTab === 'users' ? loadUsers() : Promise.resolve(),
        ]);
      } else if (confirmDelete.kind === 'wing') {
        const w = confirmDelete.item;
        const res = await apiFetch(`/api/admin/wings/${w.id}`, { method: 'DELETE' });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) {
          setActionError(d.error || 'Could not delete wing.');
          setConfirmDelete(null);
          return;
        }
        showToast(`Deleted campus wing ${w.name}.`);
        setConfirmDelete(null);
        await Promise.all([loadWingsData(), loadCore()]);
      } else if (confirmDelete.kind === 'class') {
        const c = confirmDelete.item;
        const res = await apiFetch(`/api/admin/classes/${c.id}`, { method: 'DELETE' });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) {
          setActionError(d.error || 'Could not delete class section.');
          setConfirmDelete(null);
          return;
        }
        showToast(`Deleted class ${c.name} - ${c.section}.`);
        setConfirmDelete(null);
        await loadCore();
      } else if (confirmDelete.kind === 'classes-bulk') {
        const res = await apiFetch('/api/admin/classes/bulk-delete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ids: confirmDelete.ids }),
        });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) {
          setActionError(d.error || 'Could not bulk delete classes.');
          setConfirmDelete(null);
          return;
        }
        const skippedNote = d.skippedWithStudents ? ` (${d.skippedWithStudents} skipped with enrolled students)` : '';
        showToast(`Deleted ${d.deletedCount ?? 0} empty class section(s)${skippedNote}.`);
        setSelectedClassIds([]);
        setConfirmDelete(null);
        await loadCore();
      } else if (confirmDelete.kind === 'subject') {
        const s = confirmDelete.item;
        const res = await apiFetch(`/api/admin/subjects/${s.id}`, { method: 'DELETE' });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) {
          setActionError(d.error || 'Could not delete subject.');
          setConfirmDelete(null);
          return;
        }
        showToast(`Deleted subject ${s.name} (${s.code}).`);
        setConfirmDelete(null);
        await loadCore();
      } else if (confirmDelete.kind === 'subjects-bulk') {
        const res = await apiFetch('/api/admin/subjects/bulk-delete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ids: confirmDelete.ids }),
        });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) {
          setActionError(d.error || 'Could not bulk delete subjects.');
          setConfirmDelete(null);
          return;
        }
        showToast(`Deleted ${d.deletedCount ?? confirmDelete.ids.length} subject(s).`);
        setSelectedSubjectIds([]);
        setConfirmDelete(null);
        await loadCore();
      } else if (confirmDelete.kind === 'allocation') {
        const a = confirmDelete.item;
        const res = await apiFetch(`/api/admin/class-subjects/${a.id}`, { method: 'DELETE' });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) {
          setActionError(d.error || 'Could not remove subject allocation.');
          setConfirmDelete(null);
          return;
        }
        showToast(`Removed allocation ${a.className} · ${a.subjectName}.`);
        setConfirmDelete(null);
        await loadCore();
      } else if (confirmDelete.kind === 'allocations-bulk') {
        const res = await apiFetch('/api/admin/class-subjects/bulk-delete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ids: confirmDelete.ids }),
        });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) {
          setActionError(d.error || 'Could not bulk delete subject allocations.');
          setConfirmDelete(null);
          return;
        }
        showToast(`Removed ${d.deletedCount ?? confirmDelete.ids.length} subject allocation(s).`);
        setSelectedAllocIds([]);
        setConfirmDelete(null);
        await loadCore();
      } else if (confirmDelete.kind === 'fee') {
        const f = confirmDelete.item;
        const res = await apiFetch(`/api/admin/fees/${f.id}`, { method: 'DELETE' });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) {
          setActionError(d.error || 'Could not delete fee invoice.');
          setConfirmDelete(null);
          return;
        }
        showToast(`Deleted fee invoice "${f.title}" (${f.studentSchoolId || 'Student'}).`);
        setConfirmDelete(null);
        await Promise.all([loadFees(), loadCore()]);
      } else if (confirmDelete.kind === 'fees-bulk') {
        const res = await apiFetch('/api/admin/fees/bulk-delete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ids: confirmDelete.ids }),
        });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) {
          setActionError(d.error || 'Could not bulk delete fee invoices.');
          setConfirmDelete(null);
          return;
        }
        showToast(`Deleted ${d.deletedCount ?? confirmDelete.ids.length} fee invoice(s).`);
        setSelectedAdminFeeIds([]);
        setConfirmDelete(null);
        await Promise.all([loadFees(), loadCore()]);
      }
    } finally {
      setDeletingItem(false);
    }
  };

  const handleCreateClass = async (e: React.FormEvent) => {
    e.preventDefault();
    setClassFormErr('');
    const res = await apiFetch('/api/admin/classes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...classForm,
        wingId: classForm.wingId ? Number(classForm.wingId) : null,
      }),
    });
    const d = await res.json().catch(() => ({}));
    if (res.ok) {
      setPasswordToast(`Saved class ${classForm.name.trim()} - ${classForm.section.trim()}.`);
      setTimeout(() => setPasswordToast(''), 4000);
      setClassForm({ name: '', section: '', roomNumber: '', classTeacherId: '', wingId: classForm.wingId });
      loadCore();
    } else {
      setClassFormErr(d.error || 'Could not create class.');
    }
  };

  const handleCreateSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubjectFormErr('');
    const res = await apiFetch('/api/admin/subjects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(subjectForm),
    });
    const d = await res.json().catch(() => ({}));
    if (res.ok) {
      setPasswordToast(`Added subject ${subjectForm.name.trim()} (${subjectForm.code.trim()}).`);
      setTimeout(() => setPasswordToast(''), 4000);
      setSubjectForm({ name: '', code: '', department: 'Sciences' });
      loadCore();
    } else {
      setSubjectFormErr(d.error || 'Could not add subject.');
    }
  };

  const handleSaveAllocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!allocForm.classId || !allocForm.subjectId || !allocForm.teacherId) return;
    await apiFetch('/api/admin/class-subjects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(allocForm),
    });
    loadCore();
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setUserFormErr('');
    const res = await apiFetch('/api/admin/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newUserForm),
    });
    const d = await res.json().catch(() => ({}));
    if (res.ok) {
      setPasswordToast(`Account created and password assigned for ${newUserForm.username}.`);
      setTimeout(() => setPasswordToast(''), 4000);
      setNewUserForm({ ...newUserForm, username: '', fullName: '', phone: '', password: '' });
      loadUsers();
      loadCore();
    } else {
      setUserFormErr(d.error || 'Could not create account.');
    }
  };

  const handleAssignPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordModal) return;
    setModalError('');
    const clean = modalPassword.trim();
    const cleanUser = modalUsername.trim();
    if (passwordModal.kind === 'student') {
      if (!/^[A-Za-z0-9][A-Za-z0-9 _/-]{2,39}$/.test(cleanUser)) {
        setModalError('Student login username must be 3–40 characters (letters, numbers, spaces, slashes, hyphens, or underscores).');
        return;
      }
      if (clean.length > 0 && clean.length < 2) {
        setModalError('Password must be at least 2 characters long.');
        return;
      }
      if (clean.length === 0 && !passwordModal.hasExistingPassword) {
        setModalError('Password must be at least 2 characters long.');
        return;
      }
    } else if (clean.length < 4) {
      setModalError('Password must be at least 4 characters long.');
      return;
    }
    const url =
      passwordModal.kind === 'student'
        ? `/api/admin/students/${passwordModal.id}/password`
        : `/api/admin/users/${passwordModal.id}/reset-password`;
    const body =
      passwordModal.kind === 'student'
        ? { username: cleanUser, password: clean, requirePasswordChange: modalRequireChange }
        : { newPassword: clean, requirePasswordChange: modalRequireChange };
    const res = await apiFetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      setModalError(d.error || 'Unable to assign password.');
      return;
    }
    const targetLabel = passwordModal.kind === 'student' ? (d.schoolId || cleanUser) : passwordModal.username;
    const targetKind = passwordModal.kind;
    setPasswordModal(null);
    setModalUsername('');
    setModalPassword('');
    setModalRequireChange(false);
    setPasswordToast(
      targetKind === 'student'
        ? `Student login credentials updated for ${targetLabel}.`
        : `Password assigned for ${targetLabel}.`
    );
    setTimeout(() => setPasswordToast(''), 4000);
    if (targetKind === 'student') {
      loadDirStudents();
    } else {
      loadUsers();
      loadEnrollmentStaff();
      loadFeeStaff();
      loadWingsData();
    }
  };

  const generateEnrPassword = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
    const bytes = new Uint8Array(8);
    window.crypto.getRandomValues(bytes);
    let pass = 'ENR@';
    for (let i = 0; i < 6; i++) {
      pass += chars[bytes[i] % chars.length];
    }
    setEnrForm((f) => ({ ...f, password: pass }));
    setEnrShowPass(true);
  };

  const handleCreateEnrollmentStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setEnrFormErr('');
    setIssuedEnrCard(null);
    const cleanPass = enrForm.password.trim();
    if (cleanPass.length < 4) {
      setEnrFormErr('Please assign a password of at least 4 characters.');
      return;
    }
    setEnrSubmitting(true);
    try {
      const res = await apiFetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: enrForm.username.trim(),
          role: 'ENROLLMENT_STAFF',
          fullName: enrForm.fullName.trim(),
          phone: enrForm.phone.trim(),
          password: cleanPass,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setEnrFormErr(d.error || 'Could not create Enrollment Staff login.');
        return;
      }
      setIssuedEnrCard({
        username: enrForm.username.trim(),
        fullName: enrForm.fullName.trim(),
        password: cleanPass,
      });
      setCopiedEnrId(false);
      setEnrForm({ username: '', fullName: '', phone: '+91 ', password: '' });
      await Promise.all([loadEnrollmentStaff(), fetchNextEnrollmentStaffId(), loadCore()]);
    } finally {
      setEnrSubmitting(false);
    }
  };

  const generateFeeStaffPassword = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
    const bytes = new Uint8Array(8);
    window.crypto.getRandomValues(bytes);
    let pass = 'FEE@';
    for (let i = 0; i < 6; i++) {
      pass += chars[bytes[i] % chars.length];
    }
    setFeeStaffForm((f) => ({ ...f, password: pass }));
    setFeeStaffShowPass(true);
  };

  const handleCreateFeeStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeeStaffFormErr('');
    setIssuedFeeStaffCard(null);
    const cleanPass = feeStaffForm.password.trim();
    if (cleanPass.length < 4) {
      setFeeStaffFormErr('Please assign a password of at least 4 characters.');
      return;
    }
    setFeeStaffSubmitting(true);
    try {
      const res = await apiFetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: feeStaffForm.username.trim(),
          role: 'FEE_STAFF',
          fullName: feeStaffForm.fullName.trim(),
          phone: feeStaffForm.phone.trim(),
          password: cleanPass,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeeStaffFormErr(d.error || 'Could not create Fees Management Staff login.');
        return;
      }
      setIssuedFeeStaffCard({
        username: feeStaffForm.username.trim(),
        fullName: feeStaffForm.fullName.trim(),
        password: cleanPass,
      });
      setCopiedFeeStaffId(false);
      setFeeStaffForm({ username: '', fullName: '', phone: '+91 ', password: '' });
      await Promise.all([loadFeeStaff(), fetchNextFeeStaffId(), loadCore()]);
    } finally {
      setFeeStaffSubmitting(false);
    }
  };

  const generateWingHeadPassword = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
    const bytes = new Uint8Array(8);
    window.crypto.getRandomValues(bytes);
    let pass = 'WH@';
    for (let i = 0; i < 6; i++) {
      pass += chars[bytes[i] % chars.length];
    }
    setWingHeadForm((f) => ({ ...f, password: pass }));
    setWingHeadShowPass(true);
  };

  const handleCreateWingHead = async (e: React.FormEvent) => {
    e.preventDefault();
    setWingHeadFormErr('');
    setIssuedWingHeadCard(null);
    const cleanPass = wingHeadForm.password.trim();
    if (!wingHeadForm.wingId) {
      setWingHeadFormErr('Please select the Campus Wing / Building to assign.');
      return;
    }
    if (cleanPass.length < 4) {
      setWingHeadFormErr('Please assign a password of at least 4 characters.');
      return;
    }
    setWingHeadSubmitting(true);
    try {
      const res = await apiFetch('/api/admin/wing-heads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: wingHeadForm.username.trim(),
          fullName: wingHeadForm.fullName.trim(),
          designation: wingHeadForm.designation.trim() || 'Deputy Principal',
          phone: wingHeadForm.phone.trim(),
          password: cleanPass,
          wingId: Number(wingHeadForm.wingId),
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setWingHeadFormErr(d.error || 'Could not create Wing Head login.');
        return;
      }
      const targetWing = wingsList.find((w) => String(w.id) === String(wingHeadForm.wingId));
      setIssuedWingHeadCard({
        username: wingHeadForm.username.trim(),
        fullName: wingHeadForm.fullName.trim(),
        designation: wingHeadForm.designation.trim() || 'Deputy Principal',
        wingName: d.wingName || targetWing?.name || 'Assigned Wing',
        password: cleanPass,
      });
      setCopiedWingHeadId(false);
      setWingHeadForm((prev) => ({
        ...prev,
        username: '',
        fullName: '',
        phone: '+91 ',
        password: '',
      }));
      await Promise.all([loadWingsData(), fetchNextWingHeadId(), loadCore()]);
    } finally {
      setWingHeadSubmitting(false);
    }
  };

  const handleCreateWing = async (e: React.FormEvent) => {
    e.preventDefault();
    setWingFormErr('');
    setWingSubmitting(true);
    try {
      const res = await apiFetch('/api/admin/wings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: wingForm.name.trim(),
          gradeRangeLabel: wingForm.gradeRangeLabel.trim(),
          minGrade: Number(wingForm.minGrade),
          maxGrade: Number(wingForm.maxGrade),
          genderScope: wingForm.genderScope,
          headDesignation: wingForm.headDesignation.trim() || 'Deputy Principal',
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setWingFormErr(d.error || 'Could not create campus building / wing.');
        return;
      }
      setPasswordToast(`Added campus building ${wingForm.name.trim()}.`);
      setTimeout(() => setPasswordToast(''), 4000);
      setWingForm({
        name: '',
        gradeRangeLabel: '',
        minGrade: '1',
        maxGrade: '12',
        genderScope: 'Both',
        headDesignation: 'Deputy Principal',
      });
      await Promise.all([loadWingsData(), loadCore()]);
    } finally {
      setWingSubmitting(false);
    }
  };

  const openEditWingModal = (w: WingItem) => {
    setEditWingModal(w);
    setEditWingForm({
      name: w.name,
      gradeRangeLabel: w.gradeRangeLabel,
      minGrade: String(w.minGrade),
      maxGrade: String(w.maxGrade),
      genderScope: w.genderScope || 'Both',
      headDesignation: w.headDesignation || 'Deputy Principal',
      headUserId: w.headUserId ? String(w.headUserId) : '',
    });
    setEditWingErr('');
  };

  const handleUpdateWing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editWingModal) return;
    setEditWingErr('');
    setEditWingSaving(true);
    try {
      const res = await apiFetch(`/api/admin/wings/${editWingModal.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: editWingForm.name.trim(),
          gradeRangeLabel: editWingForm.gradeRangeLabel.trim(),
          minGrade: Number(editWingForm.minGrade),
          maxGrade: Number(editWingForm.maxGrade),
          genderScope: editWingForm.genderScope,
          headDesignation: editWingForm.headDesignation.trim(),
          headUserId: editWingForm.headUserId ? Number(editWingForm.headUserId) : null,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setEditWingErr(d.error || 'Could not update wing.');
        return;
      }
      setEditWingModal(null);
      setPasswordToast(`Updated building configuration for ${editWingForm.name.trim()}.`);
      setTimeout(() => setPasswordToast(''), 4000);
      await Promise.all([loadWingsData(), loadCore()]);
    } finally {
      setEditWingSaving(false);
    }
  };

  const handleToggleUserStatus = async (u: any) => {
    const nextStatus = u.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE';
    await apiFetch(`/api/admin/users/${u.id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: nextStatus }),
    });
    loadUsers();
    loadEnrollmentStaff();
    loadFeeStaff();
    loadWingsData();
  };

  const handleIssueFee = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/admin/fees', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newFeeForm),
    });
    loadFees();
  };

  const handleMarkPaid = async (f: FeeInvoice) => {
    await apiFetch(`/api/students/${f.studentId}/fees/${f.id}/pay`, { method: 'POST' });
    await Promise.all([loadFees(), loadCore()]);
  };

  const handleReconcileFee = async (f: FeeInvoice, action: 'approve' | 'reject') => {
    setReconcilingFeeId(f.id);
    try {
      const res = await apiFetch(`/api/admin/fees/${f.id}/reconcile`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      if (res.ok) {
        setPasswordToast(
          action === 'approve'
            ? `Approved UTR ${f.utrRef || ''} and marked Paid for ${f.studentSchoolId}.`
            : `Rejected UTR submission for ${f.studentSchoolId}; invoice returned to Pending.`
        );
        setTimeout(() => setPasswordToast(''), 4000);
        await Promise.all([loadFees(), loadCore()]);
      }
    } finally {
      setReconcilingFeeId(null);
    }
  };

  const handleSaveBrand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!brandForm) return;
    const res = await apiFetch('/api/admin/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(brandForm),
    });
    if (res.ok) {
      const updated = await res.json();
      onSettingsUpdated(updated);
      setBrandSaved(true);
      setTimeout(() => setBrandSaved(false), 3000);
    }
  };

  return (
    <PortalLayout
      user={user}
      settings={settings}
      tabs={tabs}
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      onLogout={onLogout}
      darkMode={darkMode}
      onToggleDark={onToggleDark}
      onGlobalSearchPick={(type, payload) => {
        if (type === 'student') {
          setActiveTab('student-directory');
          setDirSearch(payload.schoolId);
          setDirPage(1);
        } else if (type === 'teacher') {
          setActiveTab('users');
          setUserRoleFilter('TEACHER');
          setUserSearch(payload.username);
        } else if (type === 'notice') {
          setActiveTab('notices');
        }
      }}
    >
      {actionError && (
        <div className="mb-4 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-2.5 text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2">
          <span>{actionError}</span>
          <button type="button" onClick={() => setActionError('')} className="p-0.5 rounded hover:bg-rose-100 dark:hover:bg-rose-900/40">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight">School Administration</h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                Systematic enrollment for classes, students, teacher assignments, and activity logs
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() =>
                  printStructuredReport(settings, {
                    title: 'School Administration Executive Summary',
                    badge: 'EXECUTIVE REPORT',
                    subtitle: `Generated by Admin: ${user.username}`,
                    summaryFields: [
                      ['Enrolled Students', (overview?.totalStudents ?? 0).toLocaleString()],
                      ['Faculty Teachers', String(overview?.totalTeachers ?? 10)],
                      ['Active Classes', String(overview?.totalClasses ?? 60)],
                      ['Pending UTR Verifications', String(overview?.pendingVerifications ?? 0)],
                      ['Unassigned Portal Logins', String(overview?.unassignedLogins ?? 0)],
                    ],
                    tables: [
                      {
                        heading: 'Class Directory Snapshot',
                        columns: [
                          { label: 'Class & Section' },
                          { label: 'Room' },
                          { label: 'Homeroom Teacher' },
                          { label: 'Students', align: 'right' },
                        ],
                        rows: (overview?.classes || []).slice(0, 20).map((c: ClassItem) => [
                          `${c.name} - ${c.section}`,
                          c.roomNumber,
                          c.classTeacherName || 'Unassigned',
                          String(c.studentCount || 0),
                        ]),
                      },
                    ],
                  })
                }
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F172A] text-xs font-semibold hover:border-[#1E3A8A]"
              >
                <Printer className="w-4 h-4 text-[#1E3A8A] dark:text-amber-400" />
                <span>Print Summary</span>
              </button>
              <button
                type="button"
                disabled={backingUp}
                onClick={handleDownloadBackup}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F172A] text-xs font-semibold hover:border-[#1E3A8A] disabled:opacity-60"
              >
                <Database className="w-4 h-4 text-[#1E3A8A] dark:text-amber-400" />
                <span>{backingUp ? 'Preparing Snapshot...' : 'Download DB Backup (.db)'}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <motion.div whileHover={{ y: -2 }} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5">
              <div className="text-xs text-slate-500">Enrolled Students</div>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#1E3A8A] dark:text-amber-400">
                {(overview?.totalStudents ?? 0).toLocaleString()}
              </div>
              <div className="text-[11px] text-slate-400 mt-1">Student &amp; family portal logins</div>
            </motion.div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5">
              <div className="text-xs text-slate-500">Faculty Teachers</div>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums">
                {overview?.totalTeachers ?? 10}
              </div>
              <div className="text-[11px] text-slate-400 mt-1">Active homeroom &amp; subject faculty</div>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5">
              <div className="text-xs text-slate-500">Active Classes (1A–12E)</div>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                {overview?.totalClasses ?? 60}
              </div>
              <div className="text-[11px] text-slate-400 mt-1">Classes · Attendance / Avg</div>
            </div>
          </div>

          {/* Actionable Alerts Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <button
              type="button"
              onClick={() => {
                setFeeStatusFilter('Pending Verification');
                setFeePage(1);
                setActiveTab('fees');
              }}
              className="text-left rounded-2xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/70 dark:bg-blue-950/20 p-4 hover:border-[#1E3A8A] transition-colors"
            >
              <div className="flex items-center justify-between text-xs font-semibold text-blue-800 dark:text-blue-300">
                <span>Pending UTR Verifications</span>
                <CreditCard className="w-3.5 h-3.5" />
              </div>
              <div className="mt-1 text-xl font-bold font-mono tabular-nums text-[#1E3A8A] dark:text-blue-200">
                {(overview?.pendingVerifications ?? 0).toLocaleString()}
              </div>
              <div className="text-[11px] text-blue-700/80 dark:text-blue-300/80 mt-0.5">Review &amp; approve student/family payments</div>
            </button>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>Absent Today</span>
                <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
              </div>
              <div className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {(overview?.absentToday ?? 0).toLocaleString()}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">Recorded across today's attendance</div>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>Students &lt;75% Attendance</span>
                <AlertTriangle className="w-3.5 h-3.5 text-rose-500" />
              </div>
              <div className="mt-1 text-xl font-bold font-mono tabular-nums text-rose-600 dark:text-rose-400">
                {(overview?.lowAttendanceCount ?? 0).toLocaleString()}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">Below CBSE minimum threshold</div>
            </div>

            <button
              type="button"
              onClick={() => {
                setDirLoginFilter('unassigned');
                setDirPage(1);
                setActiveTab('student-directory');
              }}
              className="text-left rounded-2xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/20 p-4 hover:border-amber-500 transition-colors"
            >
              <div className="flex items-center justify-between text-xs font-semibold text-amber-800 dark:text-amber-300">
                <span>Unassigned Portal Logins</span>
                <KeyRound className="w-3.5 h-3.5" />
              </div>
              <div className="mt-1 text-xl font-bold font-mono tabular-nums text-amber-700 dark:text-amber-300">
                {(overview?.unassignedLogins ?? 0).toLocaleString()}
              </div>
              <div className="text-[11px] text-amber-700/80 dark:text-amber-400/80 mt-0.5">Assign passwords in Student Directory</div>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
            <button
              type="button"
              onClick={() => setActiveTab('student-directory')}
              className="text-left rounded-2xl border border-[#1E3A8A]/30 dark:border-amber-400/40 bg-blue-50/70 dark:bg-amber-400/10 p-4 hover:border-[#1E3A8A] dark:hover:border-amber-400 transition-colors"
            >
              <div className="text-sm font-bold text-[#1E3A8A] dark:text-amber-300">Student Logins</div>
              <div className="text-xs text-slate-600 dark:text-slate-300 mt-1">Assign &amp; manage student passwords</div>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('enrollment-staff')}
              className="text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4 hover:border-[#1E3A8A] transition-colors"
            >
              <div className="text-sm font-bold">Enrollment Staff ({overview?.totalEnrollmentStaff ?? 1})</div>
              <div className="text-xs text-slate-500 mt-1">Issue IDs &amp; passwords for enrollment</div>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('fee-staff')}
              className="text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4 hover:border-[#1E3A8A] transition-colors"
            >
              <div className="text-sm font-bold">Fees Staff ({overview?.totalFeeStaff ?? 1})</div>
              <div className="text-xs text-slate-500 mt-1">Issue IDs &amp; passwords for fee desk</div>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('wings')}
              className="text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4 hover:border-[#1E3A8A] transition-colors"
            >
              <div className="text-sm font-bold">Campus Wings ({overview?.totalWings ?? wingsList.length})</div>
              <div className="text-xs text-slate-500 mt-1">Wing Head logins &amp; building class setup</div>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('classes')}
              className="text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4 hover:border-[#1E3A8A] transition-colors"
            >
              <div className="text-sm font-bold">Classes &amp; Teachers</div>
              <div className="text-xs text-slate-500 mt-1">Assign 1 class per teacher</div>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-bold">Class Directory Snapshot (Classes 1A – 12E)</h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('classes')}
                  className="text-xs font-semibold text-[#1E3A8A] dark:text-amber-400 hover:underline"
                >
                  Manage
                </button>
              </div>
              <div className="overflow-x-auto max-h-80 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500 sticky top-0 bg-white dark:bg-[#0F172A]">
                    <tr>
                      <th className="py-2 pr-3 font-semibold">Class &amp; Section</th>
                      <th className="py-2 pr-3 font-semibold">Room</th>
                      <th className="py-2 pr-3 font-semibold">Assigned Class Teacher</th>
                      <th className="py-2 text-right font-semibold">Students</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {(overview?.classes || []).slice(0, 15).map((c: ClassItem) => (
                      <tr key={c.id}>
                        <td className="py-2.5 pr-3 font-semibold">{c.name} - {c.section}</td>
                        <td className="py-2.5 pr-3 font-mono tabular-nums">{c.roomNumber}</td>
                        <td className="py-2.5 pr-3 text-slate-600 dark:text-slate-300">
                          {c.classTeacherName || <span className="text-slate-400">Unassigned</span>}
                        </td>
                        <td className="py-2.5 text-right font-mono tabular-nums">{c.studentCount}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-bold">Recent Portal Activity</h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('activity')}
                  className="text-xs font-semibold text-[#1E3A8A] dark:text-amber-400 hover:underline"
                >
                  View All
                </button>
              </div>
              <div className="space-y-3">
                {(overview?.recentLogs || []).slice(0, 6).map((log: AuditLogItem) => (
                  <div key={log.id} className="pb-2.5 border-b border-slate-100 dark:border-slate-800 last:border-0 text-xs">
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span className="font-mono font-semibold text-[#1E3A8A] dark:text-amber-400">{log.actorUsername}</span>
                      <span>{new Date(log.createdAt).toLocaleTimeString()}</span>
                    </div>
                    <div className="font-semibold mt-0.5">{log.action} · {log.target}</div>
                    <div className="text-slate-500 dark:text-slate-400">{log.details}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* STUDENT PORTAL LOGINS & DIRECTORY (ENROLLMENT IS HANDLED BY ENROLLMENT STAFF PORTAL) */}
      {activeTab === 'student-directory' && (
        <div className="space-y-6">
          {passwordToast && (
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
              {passwordToast}
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
                Student Portal Logins &amp; Directory
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                Browse the school student roster and assign or reset student portal passwords. Student admissions &amp; enrollment are handled via the Enrollment Staff Portal.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setActiveTab('enrollment-staff')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F172A] text-xs font-semibold hover:border-[#1E3A8A]"
              >
                <KeyRound className="w-3.5 h-3.5 text-[#1E3A8A] dark:text-amber-400" />
                <span>Manage Enrollment Staff</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  printStructuredReport(settings, {
                    title: 'Student Directory & Login Status Report',
                    badge: 'STUDENT DIRECTORY',
                    subtitle: `Showing ${dirStudents.length} of ${dirTotal.toLocaleString()} matching students`,
                    summaryFields: [
                      ['Total Students', (loginStats.totalStudents || dirTotal).toLocaleString()],
                      ['Active Logins', loginStats.activeLogins.toLocaleString()],
                      ['Pending Password', loginStats.pendingPasswords.toLocaleString()],
                      ['Disabled Logins', loginStats.disabledLogins.toLocaleString()],
                    ],
                    tables: [
                      {
                        columns: [
                          { label: 'School ID' },
                          { label: 'Student Name' },
                          { label: 'Class & Roll' },
                          { label: 'Guardian & Phone' },
                          { label: 'Login Status' },
                        ],
                        rows: dirStudents.map((st) => [
                          st.schoolId,
                          st.fullName,
                          `${st.className} · Roll ${st.rollNumber}`,
                          `${st.fatherName} (${st.guardianPhone})`,
                          st.portalAccountStatus === 'DISABLED'
                            ? 'Disabled'
                            : st.hasPortalPassword
                            ? 'Active · Password Set'
                            : 'Password Pending',
                        ]),
                      },
                    ],
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F172A] text-xs font-semibold hover:border-[#1E3A8A]"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Directory</span>
              </button>
              <button
                type="button"
                disabled={exportingCsv}
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F172A] text-xs font-semibold hover:border-[#1E3A8A] disabled:opacity-60"
              >
                <Download className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                <span>{exportingCsv ? 'Exporting...' : 'Export Filtered CSV'}</span>
              </button>
              <button
                type="button"
                disabled={(loginStats.totalStudents || dirTotal) === 0 || deletingItem}
                onClick={() => setConfirmDelete({ kind: 'students-delete-all' })}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete All Students</span>
              </button>
            </div>
          </div>

          {/* Login Provisioning Summary Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4">
              <div className="text-xs text-slate-500">Total School Students</div>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#1E3A8A] dark:text-amber-400">
                {(loginStats.totalStudents || dirTotal).toLocaleString()}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4">
              <div className="text-xs text-slate-500">Logins Ready (Password Set)</div>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                {loginStats.activeLogins.toLocaleString()}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4">
              <div className="text-xs text-slate-500">Pending Login Password</div>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400">
                {loginStats.pendingPasswords.toLocaleString()}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4">
              <div className="text-xs text-slate-500">Disabled Logins</div>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-rose-600 dark:text-rose-400">
                {loginStats.disabledLogins.toLocaleString()}
              </div>
            </div>
          </div>

          {/* Student List Search & Filter Toolbar */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4 grid grid-cols-1 md:grid-cols-6 gap-3">
            <div className="md:col-span-2 relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={dirSearch}
                onChange={(e) => {
                  setDirSearch(e.target.value);
                  setDirPage(1);
                }}
                placeholder="Search student ID, name, guardian, or phone..."
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-xs"
              />
            </div>
            <select
              value={dirClassFilter}
              onChange={(e) => {
                setDirClassFilter(e.target.value);
                setDirPage(1);
              }}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            >
              <option value="">All {classes.length || 96} Classes</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} - {c.section}
                </option>
              ))}
            </select>
            <select
              value={dirLoginFilter}
              onChange={(e) => {
                setDirLoginFilter(e.target.value);
                setDirPage(1);
              }}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            >
              <option value="">All Login States</option>
              <option value="assigned">Login Ready (Password Set)</option>
              <option value="unassigned">Pending Password</option>
              <option value="disabled">Login Disabled</option>
            </select>
            <select
              value={dirSort}
              onChange={(e) => {
                setDirSort(e.target.value as 'newest' | 'asc');
                setDirPage(1);
              }}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            >
              <option value="newest">Newest Added First</option>
              <option value="asc">School Roster Order</option>
            </select>
            <select
              value={dirLimit}
              onChange={(e) => {
                setDirLimit(Number(e.target.value));
                setDirPage(1);
              }}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            >
              <option value={25}>25 rows / page</option>
              <option value={50}>50 rows / page</option>
              <option value={100}>100 rows / page</option>
            </select>
          </div>

          <BulkActionBar
            totalCount={dirStudents.length}
            selectedCount={selectedDirIds.length}
            allSelected={dirStudents.length > 0 && dirStudents.every((s) => selectedDirIds.includes(s.id))}
            onToggleSelectAll={() =>
              setSelectedDirIds(
                dirStudents.every((s) => selectedDirIds.includes(s.id)) ? [] : dirStudents.map((s) => s.id)
              )
            }
            onClearSelection={() => setSelectedDirIds([])}
            onBulkDelete={() => setConfirmDelete({ kind: 'students-bulk', ids: selectedDirIds })}
            extraActions={
              <button
                type="button"
                onClick={() =>
                  setShiftStudentTargets(dirStudents.filter((s) => selectedDirIds.includes(s.id)))
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 font-semibold whitespace-nowrap shrink-0"
              >
                <ArrowRightLeft className="w-3.5 h-3.5" />
                <span>Shift Class ({selectedDirIds.length})</span>
              </button>
            }
            itemLabel="students"
            disabled={deletingItem}
          />

          {/* Student List & Login Credentials Table */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-slate-500">
                <tr>
                  <th className="w-10 px-4 py-3">
                    <input
                      type="checkbox"
                      aria-label="Select all visible students"
                      checked={dirStudents.length > 0 && dirStudents.every((s) => selectedDirIds.includes(s.id))}
                      onChange={() =>
                        setSelectedDirIds(
                          dirStudents.every((s) => selectedDirIds.includes(s.id)) ? [] : dirStudents.map((s) => s.id)
                        )
                      }
                      className="rounded border-slate-300 dark:border-slate-600 accent-[#1E3A8A]"
                    />
                  </th>
                  <th className="px-4 py-3 font-semibold">Student Login ID</th>
                  <th className="px-4 py-3 font-semibold">Student Name</th>
                  <th className="px-4 py-3 font-semibold">Class &amp; Roll</th>
                  <th className="px-4 py-3 font-semibold">Guardian &amp; Phone</th>
                  <th className="px-4 py-3 font-semibold">Login Credentials</th>
                  <th className="px-4 py-3 text-right font-semibold">Admin Login Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {dirLoading ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                      Loading school student directory...
                    </td>
                  </tr>
                ) : dirStudents.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                      No students match the selected filters.
                    </td>
                  </tr>
                ) : (
                  dirStudents.map((st) => {
                    const isDisabled = st.portalAccountStatus === 'DISABLED';
                    const hasPass = Boolean(st.hasPortalPassword);
                    const isSelected = selectedDirIds.includes(st.id);
                    return (
                      <tr key={st.id} className={`hover:bg-slate-50 dark:hover:bg-slate-900/40 ${isSelected ? 'bg-blue-50/40 dark:bg-blue-950/20' : ''}`}>
                        <td className="px-4 py-3">
                          <input
                            type="checkbox"
                            aria-label={`Select student ${st.schoolId}`}
                            checked={isSelected}
                            onChange={() => toggleId(st.id, setSelectedDirIds)}
                            className="rounded border-slate-300 dark:border-slate-600 accent-[#1E3A8A]"
                          />
                        </td>
                        <td className="px-4 py-3 font-mono font-semibold text-[#1E3A8A] dark:text-amber-400">
                          {st.schoolId}
                        </td>
                        <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">
                          {st.fullName}
                          <span className="block text-[11px] font-normal text-slate-500">
                            {st.gender} · {st.studentMode || 'Day Scholar'}{st.tcNumber ? ` · TC ${st.tcNumber}` : ''}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono tabular-nums">
                          {st.className} · Roll {st.rollNumber}
                        </td>
                        <td className="px-4 py-3">
                          <span>{st.fatherName}</span>
                          <span className="block font-mono text-[11px] text-slate-500">{st.guardianPhone}</span>
                        </td>
                        <td className="px-4 py-3 font-semibold">
                          {isDisabled ? (
                            <span className="text-rose-600 dark:text-rose-400">Login Disabled</span>
                          ) : hasPass ? (
                            <span className="text-emerald-700 dark:text-emerald-400">Active · Password Set</span>
                          ) : (
                            <span className="text-amber-600 dark:text-amber-400">Password Pending</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap space-x-3">
                          <button
                            type="button"
                            onClick={() => setEditStudentModal(st)}
                            className="inline-flex items-center gap-1 font-semibold text-[#1E3A8A] dark:text-amber-400 hover:underline"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setShiftStudentTargets([st])}
                            className="inline-flex items-center gap-1 font-semibold text-indigo-700 dark:text-indigo-300 hover:underline"
                          >
                            <ArrowRightLeft className="w-3.5 h-3.5" />
                            <span>Shift Class</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setPasswordModal({
                                kind: 'student',
                                id: st.id,
                                username: st.schoolId,
                                fullName: st.fullName,
                                hasExistingPassword: Boolean(hasPass),
                              });
                              setModalUsername(st.schoolId);
                              setModalPassword('');
                              setModalRequireChange(false);
                              setModalError('');
                            }}
                            className="inline-flex items-center gap-1 font-semibold text-[#1E3A8A] dark:text-amber-400 hover:underline"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                            <span>{hasPass ? 'Set / Reset Login' : 'Set Login'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleStudentLoginStatus(st)}
                            className="font-semibold text-slate-600 dark:text-slate-300 hover:underline"
                          >
                            {isDisabled ? 'Enable Login' : 'Disable Login'}
                          </button>
                          <button
                            type="button"
                            onClick={() => printStudentDossier(settings, st)}
                            className="inline-flex items-center gap-1 font-semibold text-slate-600 dark:text-slate-300 hover:text-[#1E3A8A] dark:hover:text-amber-400"
                            title="Print Student Dossier"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>Print</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openInspectDrawer(st)}
                            className="font-semibold text-slate-600 dark:text-slate-300 hover:underline"
                          >
                            Profile
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDelete({ kind: 'student', item: st })}
                            className="p-1 text-rose-500 hover:text-rose-700"
                            title="Delete Student"
                          >
                            <Trash2 className="w-3.5 h-3.5 inline" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-400">
            <div className="font-mono tabular-nums">
              Showing {dirStudents.length} of {dirTotal.toLocaleString()} students · Page {dirPage} of {dirTotalPages}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={dirPage <= 1}
                onClick={() => setDirPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 disabled:opacity-40"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Previous</span>
              </button>
              <button
                type="button"
                disabled={dirPage >= dirTotalPages}
                onClick={() => setDirPage((p) => Math.min(dirTotalPages, p + 1))}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 disabled:opacity-40"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ENROLLMENT STAFF LOGINS (ADMIN-ISSUED) */}
      {activeTab === 'enrollment-staff' && (
        <div className="space-y-6">
          {passwordToast && (
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
              {passwordToast}
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
                Student Enrollment Staff · Admin-Issued Logins
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                Create dedicated staff IDs and assign passwords so admission &amp; enrollment staff can sign in to add and list students.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                printStructuredReport(settings, {
                  title: 'Student Enrollment Staff Accounts Directory',
                  badge: 'ENROLLMENT STAFF',
                  subtitle: `Active Accounts: ${enrStaffList.length}`,
                  tables: [
                    {
                      columns: [
                        { label: 'Staff ID' },
                        { label: 'Full Name' },
                        { label: 'Phone / Email' },
                        { label: 'Status' },
                      ],
                      rows: enrStaffList.map((u) => [
                        u.username,
                        u.fullName,
                        u.phone || u.email || '—',
                        u.status,
                      ]),
                    },
                  ],
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F172A] text-xs font-semibold hover:border-[#1E3A8A] shrink-0 self-start sm:self-auto"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Staff List</span>
            </button>
          </div>

          <form
            onSubmit={handleCreateEnrollmentStaff}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2 text-sm font-bold">
                <KeyRound className="w-4 h-4 text-[#1E3A8A] dark:text-amber-400" />
                <span>Create Enrollment Staff Login &amp; Password</span>
              </div>
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Enrollment Staff can add &amp; list students; only Admin manages passwords
              </span>
            </div>

            {enrFormErr && (
              <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300">
                {enrFormErr}
              </div>
            )}

            {issuedEnrCard && (
              <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/90 dark:bg-emerald-950/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1 text-xs">
                  <div className="font-bold text-emerald-900 dark:text-emerald-200">
                    Enrollment Staff Login Created
                  </div>
                  <div className="text-emerald-800 dark:text-emerald-300">
                    <strong>{issuedEnrCard.fullName}</strong> · Staff Login ID:{' '}
                    <code className="font-mono font-bold px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800">
                      {issuedEnrCard.username}
                    </code>{' '}
                    · Password:{' '}
                    <code className="font-mono font-bold px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800">
                      {issuedEnrCard.password}
                    </code>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      printCredentialSlip(settings, {
                        roleLabel: 'Student Enrollment Staff',
                        fullName: issuedEnrCard.fullName,
                        username: issuedEnrCard.username,
                        password: issuedEnrCard.password,
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-700 bg-white dark:bg-slate-900 text-emerald-800 dark:text-emerald-300 text-xs font-semibold"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print Slip</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const text = `Macro Vision Academy Enrollment Staff Login\nName: ${issuedEnrCard.fullName}\nStaff Login ID: ${issuedEnrCard.username}\nPassword: ${issuedEnrCard.password}`;
                      navigator.clipboard?.writeText(text);
                      setCopiedEnrId(true);
                      setTimeout(() => setCopiedEnrId(false), 2500);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold"
                  >
                    {copiedEnrId ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedEnrId ? 'Copied' : 'Copy Login'}</span>
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-[11px] font-medium text-slate-500">Staff Login ID *</label>
                  <button
                    type="button"
                    onClick={fetchNextEnrollmentStaffId}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1E3A8A] dark:text-amber-400 hover:underline"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Auto-ID</span>
                  </button>
                </div>
                <input
                  type="text"
                  required
                  value={enrForm.username}
                  onChange={(e) => setEnrForm({ ...enrForm, username: e.target.value })}
                  placeholder="e.g. ENR-02"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Staff Full Name *</label>
                <input
                  type="text"
                  required
                  value={enrForm.fullName}
                  onChange={(e) => setEnrForm({ ...enrForm, fullName: e.target.value })}
                  placeholder="e.g. Ms. Priya Deshmukh"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Contact Phone</label>
                <input
                  type="text"
                  value={enrForm.phone}
                  onChange={(e) => setEnrForm({ ...enrForm, phone: e.target.value })}
                  placeholder="+91 98265 11111"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-[11px] font-medium text-slate-500">Assign Login Password *</label>
                  <button
                    type="button"
                    onClick={generateEnrPassword}
                    className="text-[11px] font-semibold text-[#1E3A8A] dark:text-amber-400 hover:underline"
                  >
                    Generate
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={enrShowPass ? 'text' : 'password'}
                    required
                    minLength={4}
                    value={enrForm.password}
                    onChange={(e) => setEnrForm({ ...enrForm, password: e.target.value })}
                    placeholder="Min 4 chars (Admin sets)"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-3 pr-9 py-2 text-xs font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setEnrShowPass((s) => !s)}
                    aria-label={enrShowPass ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600"
                  >
                    {enrShowPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={enrSubmitting}
                className="px-5 py-2.5 rounded-lg bg-[#1E3A8A] hover:bg-[#172E6E] dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-slate-950 text-xs font-semibold disabled:opacity-60 inline-flex items-center gap-2"
              >
                <UserPlus className="w-4 h-4" />
                <span>{enrSubmitting ? 'Creating...' : 'Create Enrollment Staff Login'}</span>
              </button>
            </div>
          </form>

          <BulkActionBar
            totalCount={enrStaffList.length}
            selectedCount={selectedEnrIds.length}
            allSelected={enrStaffList.length > 0 && enrStaffList.every((u) => selectedEnrIds.includes(u.id))}
            onToggleSelectAll={() =>
              setSelectedEnrIds(
                enrStaffList.every((u) => selectedEnrIds.includes(u.id)) ? [] : enrStaffList.map((u) => u.id)
              )
            }
            onClearSelection={() => setSelectedEnrIds([])}
            onBulkDelete={() =>
              setConfirmDelete({ kind: 'users-bulk', ids: selectedEnrIds, label: 'enrollment staff account(s)' })
            }
            itemLabel="enrollment staff"
            disabled={deletingItem}
          />

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-slate-500">
                <tr>
                  <th className="w-10 px-4 py-3">
                    <input
                      type="checkbox"
                      aria-label="Select all enrollment staff"
                      checked={enrStaffList.length > 0 && enrStaffList.every((u) => selectedEnrIds.includes(u.id))}
                      onChange={() =>
                        setSelectedEnrIds(
                          enrStaffList.every((u) => selectedEnrIds.includes(u.id)) ? [] : enrStaffList.map((u) => u.id)
                        )
                      }
                      className="rounded border-slate-300 dark:border-slate-600 accent-[#1E3A8A]"
                    />
                  </th>
                  <th className="px-4 py-3 font-semibold">Staff Login ID</th>
                  <th className="px-4 py-3 font-semibold">Staff Name</th>
                  <th className="px-4 py-3 font-semibold">Phone</th>
                  <th className="px-4 py-3 font-semibold">Password Status</th>
                  <th className="px-4 py-3 font-semibold">Account Status</th>
                  <th className="px-4 py-3 text-right font-semibold">Admin Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {enrLoading ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                      Loading enrollment staff accounts...
                    </td>
                  </tr>
                ) : enrStaffList.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                      No enrollment staff accounts created yet.
                    </td>
                  </tr>
                ) : (
                  enrStaffList.map((u) => {
                    const isSelected = selectedEnrIds.includes(u.id);
                    return (
                    <tr key={u.id} className={`hover:bg-slate-50 dark:hover:bg-slate-900/40 ${isSelected ? 'bg-blue-50/40 dark:bg-blue-950/20' : ''}`}>
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          aria-label={`Select staff ${u.username}`}
                          checked={isSelected}
                          onChange={() => toggleId(u.id, setSelectedEnrIds)}
                          className="rounded border-slate-300 dark:border-slate-600 accent-[#1E3A8A]"
                        />
                      </td>
                      <td className="px-4 py-3 font-mono font-semibold text-[#1E3A8A] dark:text-amber-400">
                        {u.username}
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">{u.fullName}</td>
                      <td className="px-4 py-3 font-mono text-[11px] text-slate-500">{u.phone || '—'}</td>
                      <td className="px-4 py-3 font-semibold">
                        {u.hasPassword ? (
                          <span className="text-emerald-700 dark:text-emerald-400">Password Assigned</span>
                        ) : (
                          <span className="text-amber-600 dark:text-amber-400">Not Assigned (Set Password)</span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-semibold">
                        {u.status === 'ACTIVE' ? (
                          <span className="text-emerald-700 dark:text-emerald-400">ACTIVE</span>
                        ) : (
                          <span className="text-rose-600 dark:text-rose-400">DISABLED</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap space-x-3">
                        <button
                          type="button"
                          onClick={() => setEditAccountModal(u)}
                          className="inline-flex items-center gap-1 font-semibold text-[#1E3A8A] dark:text-amber-400 hover:underline"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Edit Details</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPasswordModal({
                              kind: 'user',
                              id: u.id,
                              username: u.username,
                              fullName: u.fullName,
                            });
                            setModalPassword('');
                            setModalRequireChange(false);
                            setModalError('');
                          }}
                          className="inline-flex items-center gap-1 font-semibold text-[#1E3A8A] dark:text-amber-400 hover:underline"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          <span>{u.hasPassword ? 'Reset Password' : 'Assign Password'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleUserStatus(u)}
                          className="font-semibold text-slate-600 dark:text-slate-300 hover:underline"
                        >
                          {u.status === 'ACTIVE' ? 'Disable' : 'Activate'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDelete({ kind: 'user', item: u })}
                          className="p-1 text-rose-500 hover:text-rose-700"
                          title="Delete Account"
                        >
                          <Trash2 className="w-3.5 h-3.5 inline" />
                        </button>
                      </td>
                    </tr>
                  );
                })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* FEES MANAGEMENT STAFF LOGINS (ADMIN-ISSUED) */}
      {activeTab === 'fee-staff' && (
        <div className="space-y-6">
          {passwordToast && (
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
              {passwordToast}
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
                Fees Management Staff · Admin-Issued Logins
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                Create dedicated staff IDs and assign passwords so accounts &amp; fee desk staff can sign in to verify UTR payments, issue fee invoices, and print receipts.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                printStructuredReport(settings, {
                  title: 'Fees Management Staff Accounts Directory',
                  badge: 'FEE DESK STAFF',
                  subtitle: `Active Accounts: ${feeStaffList.length}`,
                  tables: [
                    {
                      columns: [
                        { label: 'Staff ID' },
                        { label: 'Full Name' },
                        { label: 'Phone / Email' },
                        { label: 'Status' },
                      ],
                      rows: feeStaffList.map((u) => [
                        u.username,
                        u.fullName,
                        u.phone || u.email || '—',
                        u.status,
                      ]),
                    },
                  ],
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F172A] text-xs font-semibold hover:border-[#1E3A8A] shrink-0 self-start sm:self-auto"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Staff List</span>
            </button>
          </div>

          <form
            onSubmit={handleCreateFeeStaff}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2 text-sm font-bold">
                <Wallet className="w-4 h-4 text-[#1E3A8A] dark:text-amber-400" />
                <span>Create Fees Management Staff Login &amp; Password</span>
              </div>
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Fee Staff manage fee ledger &amp; UTR reconciliation; only Admin issues &amp; resets logins
              </span>
            </div>

            {feeStaffFormErr && (
              <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300">
                {feeStaffFormErr}
              </div>
            )}

            {issuedFeeStaffCard && (
              <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/90 dark:bg-emerald-950/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1 text-xs">
                  <div className="font-bold text-emerald-900 dark:text-emerald-200">
                    Fees Management Staff Login Created
                  </div>
                  <div className="text-emerald-800 dark:text-emerald-300">
                    <strong>{issuedFeeStaffCard.fullName}</strong> · Staff Login ID:{' '}
                    <code className="font-mono font-bold px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800">
                      {issuedFeeStaffCard.username}
                    </code>{' '}
                    · Password:{' '}
                    <code className="font-mono font-bold px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800">
                      {issuedFeeStaffCard.password}
                    </code>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      printCredentialSlip(settings, {
                        roleLabel: 'Fees Management Staff',
                        fullName: issuedFeeStaffCard.fullName,
                        username: issuedFeeStaffCard.username,
                        password: issuedFeeStaffCard.password,
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-700 bg-white dark:bg-slate-900 text-emerald-800 dark:text-emerald-300 text-xs font-semibold"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print Slip</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const text = `Macro Vision Academy Fees Management Staff Login\nName: ${issuedFeeStaffCard.fullName}\nStaff Login ID: ${issuedFeeStaffCard.username}\nPassword: ${issuedFeeStaffCard.password}`;
                      navigator.clipboard?.writeText(text);
                      setCopiedFeeStaffId(true);
                      setTimeout(() => setCopiedFeeStaffId(false), 2500);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold"
                  >
                    {copiedFeeStaffId ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedFeeStaffId ? 'Copied' : 'Copy Login'}</span>
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-[11px] font-medium text-slate-500">Staff Login ID *</label>
                  <button
                    type="button"
                    onClick={fetchNextFeeStaffId}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1E3A8A] dark:text-amber-400 hover:underline"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Auto-ID</span>
                  </button>
                </div>
                <input
                  type="text"
                  required
                  value={feeStaffForm.username}
                  onChange={(e) => setFeeStaffForm({ ...feeStaffForm, username: e.target.value })}
                  placeholder="e.g. FEE-02"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Staff Full Name *</label>
                <input
                  type="text"
                  required
                  value={feeStaffForm.fullName}
                  onChange={(e) => setFeeStaffForm({ ...feeStaffForm, fullName: e.target.value })}
                  placeholder="e.g. Mrs. Sunita Patidar"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Contact Phone</label>
                <input
                  type="text"
                  value={feeStaffForm.phone}
                  onChange={(e) => setFeeStaffForm({ ...feeStaffForm, phone: e.target.value })}
                  placeholder="+91 98265 11111"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-[11px] font-medium text-slate-500">Assign Login Password *</label>
                  <button
                    type="button"
                    onClick={generateFeeStaffPassword}
                    className="text-[11px] font-semibold text-[#1E3A8A] dark:text-amber-400 hover:underline"
                  >
                    Generate
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={feeStaffShowPass ? 'text' : 'password'}
                    required
                    minLength={4}
                    value={feeStaffForm.password}
                    onChange={(e) => setFeeStaffForm({ ...feeStaffForm, password: e.target.value })}
                    placeholder="Min 4 chars (Admin sets)"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-3 pr-9 py-2 text-xs font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setFeeStaffShowPass((s) => !s)}
                    aria-label={feeStaffShowPass ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600"
                  >
                    {feeStaffShowPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={feeStaffSubmitting}
                className="px-5 py-2.5 rounded-lg bg-[#1E3A8A] hover:bg-[#172E6E] dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-slate-950 text-xs font-semibold disabled:opacity-60 inline-flex items-center gap-2"
              >
                <UserPlus className="w-4 h-4" />
                <span>{feeStaffSubmitting ? 'Creating...' : 'Create Fees Staff Login'}</span>
              </button>
            </div>
          </form>

          <BulkActionBar
            totalCount={feeStaffList.length}
            selectedCount={selectedFeeStaffIds.length}
            allSelected={feeStaffList.length > 0 && feeStaffList.every((u) => selectedFeeStaffIds.includes(u.id))}
            onToggleSelectAll={() =>
              setSelectedFeeStaffIds(
                feeStaffList.every((u) => selectedFeeStaffIds.includes(u.id)) ? [] : feeStaffList.map((u) => u.id)
              )
            }
            onClearSelection={() => setSelectedFeeStaffIds([])}
            onBulkDelete={() =>
              setConfirmDelete({ kind: 'users-bulk', ids: selectedFeeStaffIds, label: 'fee staff account(s)' })
            }
            itemLabel="fee staff"
            disabled={deletingItem}
          />

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-slate-500">
                <tr>
                  <th className="w-10 px-4 py-3">
                    <input
                      type="checkbox"
                      aria-label="Select all fees staff"
                      checked={feeStaffList.length > 0 && feeStaffList.every((u) => selectedFeeStaffIds.includes(u.id))}
                      onChange={() =>
                        setSelectedFeeStaffIds(
                          feeStaffList.every((u) => selectedFeeStaffIds.includes(u.id))
                            ? []
                            : feeStaffList.map((u) => u.id)
                        )
                      }
                      className="rounded border-slate-300 dark:border-slate-600 accent-[#1E3A8A]"
                    />
                  </th>
                  <th className="px-4 py-3 font-semibold">Staff Login ID</th>
                  <th className="px-4 py-3 font-semibold">Staff Name</th>
                  <th className="px-4 py-3 font-semibold">Phone</th>
                  <th className="px-4 py-3 font-semibold">Password Status</th>
                  <th className="px-4 py-3 font-semibold">Account Status</th>
                  <th className="px-4 py-3 text-right font-semibold">Admin Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {feeStaffLoading ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                      Loading fees management staff accounts...
                    </td>
                  </tr>
                ) : feeStaffList.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                      No fees management staff accounts created yet.
                    </td>
                  </tr>
                ) : (
                  feeStaffList.map((u) => {
                    const isSelected = selectedFeeStaffIds.includes(u.id);
                    return (
                    <tr key={u.id} className={`hover:bg-slate-50 dark:hover:bg-slate-900/40 ${isSelected ? 'bg-blue-50/40 dark:bg-blue-950/20' : ''}`}>
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          aria-label={`Select fee staff ${u.username}`}
                          checked={isSelected}
                          onChange={() => toggleId(u.id, setSelectedFeeStaffIds)}
                          className="rounded border-slate-300 dark:border-slate-600 accent-[#1E3A8A]"
                        />
                      </td>
                      <td className="px-4 py-3 font-mono font-semibold text-[#1E3A8A] dark:text-amber-400">
                        {u.username}
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">{u.fullName}</td>
                      <td className="px-4 py-3 font-mono text-[11px] text-slate-500">{u.phone || '—'}</td>
                      <td className="px-4 py-3 font-semibold">
                        {u.hasPassword ? (
                          <span className="text-emerald-700 dark:text-emerald-400">Password Assigned</span>
                        ) : (
                          <span className="text-amber-600 dark:text-amber-400">Not Assigned (Set Password)</span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-semibold">
                        {u.status === 'ACTIVE' ? (
                          <span className="text-emerald-700 dark:text-emerald-400">ACTIVE</span>
                        ) : (
                          <span className="text-rose-600 dark:text-rose-400">DISABLED</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap space-x-3">
                        <button
                          type="button"
                          onClick={() => setEditAccountModal(u)}
                          className="inline-flex items-center gap-1 font-semibold text-[#1E3A8A] dark:text-amber-400 hover:underline"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Edit Details</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPasswordModal({
                              kind: 'user',
                              id: u.id,
                              username: u.username,
                              fullName: u.fullName,
                            });
                            setModalPassword('');
                            setModalRequireChange(false);
                            setModalError('');
                          }}
                          className="inline-flex items-center gap-1 font-semibold text-[#1E3A8A] dark:text-amber-400 hover:underline"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          <span>{u.hasPassword ? 'Reset Password' : 'Assign Password'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleUserStatus(u)}
                          className="font-semibold text-slate-600 dark:text-slate-300 hover:underline"
                        >
                          {u.status === 'ACTIVE' ? 'Disable' : 'Activate'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDelete({ kind: 'user', item: u })}
                          className="p-1 text-rose-500 hover:text-rose-700"
                          title="Delete Account"
                        >
                          <Trash2 className="w-3.5 h-3.5 inline" />
                        </button>
                      </td>
                    </tr>
                  );
                })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* CAMPUS WINGS & WING HEADS */}
      {activeTab === 'wings' && (
        <div className="space-y-6">
          {passwordToast && (
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
              {passwordToast}
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
                Campus Buildings (Wings) &amp; Dedicated Wing Heads
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                Issue Wing Head login usernames &amp; passwords so each Principal / Vice Principal / Deputy Principal can enter class names and assign homeroom teachers for their building.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                printStructuredReport(settings, {
                  title: 'Campus Wings & Dedicated Wing Heads Directory',
                  badge: 'CAMPUS WINGS',
                  subtitle: `Campus Buildings: ${wingsList.length} · Wing Head Accounts: ${wingHeadsList.length}`,
                  tables: [
                    {
                      heading: 'Campus Buildings & Assigned Wing Heads',
                      columns: [
                        { label: 'Building / Wing' },
                        { label: 'Grades & Section' },
                        { label: 'Wing Head' },
                        { label: 'Designation' },
                        { label: 'Login ID' },
                        { label: 'Password' },
                        { label: 'Classes', align: 'right' },
                      ],
                      rows: wingsList.map((w) => [
                        w.name,
                        `${w.gradeRangeLabel} (${w.genderScope})`,
                        w.headName || 'Unassigned',
                        w.headDesignation,
                        w.headUsername || 'Not Issued',
                        w.hasHeadPassword ? 'Assigned' : 'Pending Admin Password',
                        String(w.classCount || 0),
                      ]),
                    },
                  ],
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F172A] text-xs font-semibold hover:border-[#1E3A8A] shrink-0 self-start sm:self-auto"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Wing Directory</span>
            </button>
          </div>

          {/* Campus Building Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {wingsList.map((w) => (
              <div
                key={w.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[11px] font-mono font-semibold text-[#1E3A8A] dark:text-amber-400">
                        {w.gradeRangeLabel} · {w.genderScope}
                      </div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">{w.name}</h3>
                    </div>
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[11px] font-mono font-semibold text-slate-700 dark:text-slate-300">
                      {w.classCount ?? 0} Classes
                    </span>
                  </div>

                  <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800 p-3 space-y-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {w.headName || 'No Wing Head Assigned'}
                      </span>
                      <span className="text-[11px] font-medium text-slate-500">{w.headDesignation}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="text-[11px] text-slate-500">Login ID:</span>
                      <code className="font-mono font-semibold text-[#1E3A8A] dark:text-amber-400">
                        {w.headUsername || 'Not Created'}
                      </code>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-500">Password:</span>
                      {w.hasHeadPassword ? (
                        <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                          Assigned &amp; Ready
                        </span>
                      ) : (
                        <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                          Not Assigned (Set Password)
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    {w.headUserId && w.headUsername ? (
                      <button
                        type="button"
                        onClick={() => {
                          setPasswordModal({
                            kind: 'user',
                            id: w.headUserId!,
                            username: w.headUsername!,
                            fullName: w.headName || w.name,
                          });
                          setModalPassword('');
                          setModalRequireChange(false);
                          setModalError('');
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-[11px] font-semibold"
                      >
                        <KeyRound className="w-3 h-3" />
                        <span>{w.hasHeadPassword ? 'Reset Password' : 'Set Password'}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setWingHeadForm((f) => ({
                            ...f,
                            wingId: String(w.id),
                            designation: w.headDesignation || 'Deputy Principal',
                          }));
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-[11px] font-semibold"
                      >
                        <UserPlus className="w-3 h-3" />
                        <span>Issue Login</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openEditWingModal(w)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px] font-semibold hover:border-[#1E3A8A]"
                    >
                      <Edit3 className="w-3 h-3" />
                      <span>Edit Wing</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete({ kind: 'wing', item: w })}
                    className="p-1.5 text-rose-500 hover:text-rose-700"
                    title="Delete Empty Wing"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Issue New Wing Head Login & Password */}
            <form
              onSubmit={handleCreateWingHead}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2 text-sm font-bold">
                  <KeyRound className="w-4 h-4 text-[#1E3A8A] dark:text-amber-400" />
                  <span>Issue Wing Head Login &amp; Password</span>
                </div>
                <span className="text-[11px] text-slate-500">Admin assigns ID &amp; password</span>
              </div>

              {wingHeadFormErr && (
                <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300">
                  {wingHeadFormErr}
                </div>
              )}

              {issuedWingHeadCard && (
                <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/90 dark:bg-emerald-950/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1 text-xs">
                    <div className="font-bold text-emerald-900 dark:text-emerald-200">
                      Wing Head Login Issued ({issuedWingHeadCard.wingName})
                    </div>
                    <div className="text-emerald-800 dark:text-emerald-300">
                      <strong>{issuedWingHeadCard.fullName}</strong> ({issuedWingHeadCard.designation}) · ID:{' '}
                      <code className="font-mono font-bold px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800">
                        {issuedWingHeadCard.username}
                      </code>{' '}
                      · Password:{' '}
                      <code className="font-mono font-bold px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800">
                        {issuedWingHeadCard.password}
                      </code>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        printCredentialSlip(settings, {
                          roleLabel: `Wing Head (${issuedWingHeadCard.wingName})`,
                          fullName: `${issuedWingHeadCard.fullName} (${issuedWingHeadCard.designation})`,
                          username: issuedWingHeadCard.username,
                          password: issuedWingHeadCard.password,
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-700 bg-white dark:bg-slate-900 text-emerald-800 dark:text-emerald-300 text-xs font-semibold"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Print Slip</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const text = `Macro Vision Academy Wing Head Login\nWing: ${issuedWingHeadCard.wingName}\nHead: ${issuedWingHeadCard.fullName} (${issuedWingHeadCard.designation})\nLogin ID: ${issuedWingHeadCard.username}\nPassword: ${issuedWingHeadCard.password}`;
                        navigator.clipboard?.writeText(text);
                        setCopiedWingHeadId(true);
                        setTimeout(() => setCopiedWingHeadId(false), 2500);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold"
                    >
                      {copiedWingHeadId ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedWingHeadId ? 'Copied' : 'Copy Login'}</span>
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Assign Campus Wing *</label>
                  <select
                    required
                    value={wingHeadForm.wingId}
                    onChange={(e) => setWingHeadForm({ ...wingHeadForm, wingId: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  >
                    <option value="">Select Wing / Building</option>
                    {wingsList.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} ({w.gradeRangeLabel} · {w.genderScope})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-[11px] font-medium text-slate-500">Wing Head Login ID *</label>
                    <button
                      type="button"
                      onClick={fetchNextWingHeadId}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1E3A8A] dark:text-amber-400 hover:underline"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Auto-ID</span>
                    </button>
                  </div>
                  <input
                    type="text"
                    required
                    value={wingHeadForm.username}
                    onChange={(e) => setWingHeadForm({ ...wingHeadForm, username: e.target.value })}
                    placeholder="e.g. WH-PETAL"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={wingHeadForm.fullName}
                    onChange={(e) => setWingHeadForm({ ...wingHeadForm, fullName: e.target.value })}
                    placeholder="e.g. Ms. Vibha Jetli"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Designation *</label>
                  <select
                    value={wingHeadForm.designation}
                    onChange={(e) => setWingHeadForm({ ...wingHeadForm, designation: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  >
                    <option value="Principal">Principal</option>
                    <option value="Vice Principal">Vice Principal</option>
                    <option value="Deputy Principal">Deputy Principal</option>
                    <option value="Wing Head">Wing Head</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Contact Phone</label>
                  <input
                    type="text"
                    value={wingHeadForm.phone}
                    onChange={(e) => setWingHeadForm({ ...wingHeadForm, phone: e.target.value })}
                    placeholder="+91 98265 22222"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-[11px] font-medium text-slate-500">Assign Login Password *</label>
                    <button
                      type="button"
                      onClick={generateWingHeadPassword}
                      className="text-[11px] font-semibold text-[#1E3A8A] dark:text-amber-400 hover:underline"
                    >
                      Generate
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      type={wingHeadShowPass ? 'text' : 'password'}
                      required
                      minLength={4}
                      value={wingHeadForm.password}
                      onChange={(e) => setWingHeadForm({ ...wingHeadForm, password: e.target.value })}
                      placeholder="Min 4 chars (Admin sets)"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-3 pr-9 py-2 text-xs font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setWingHeadShowPass((s) => !s)}
                      aria-label={wingHeadShowPass ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600"
                    >
                      {wingHeadShowPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  disabled={wingHeadSubmitting}
                  className="px-5 py-2.5 rounded-lg bg-[#1E3A8A] hover:bg-[#172E6E] dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-slate-950 text-xs font-semibold disabled:opacity-60 inline-flex items-center gap-2"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>{wingHeadSubmitting ? 'Issuing Login...' : 'Create & Link Wing Head Login'}</span>
                </button>
              </div>
            </form>

            {/* Add New Campus Wing / Building */}
            <form
              onSubmit={handleCreateWing}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-4"
            >
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2 text-sm font-bold">
                  <Landmark className="w-4 h-4 text-[#1E3A8A] dark:text-amber-400" />
                  <span>Add New Campus Building / Wing</span>
                </div>
                <span className="text-[11px] text-slate-500">Create additional campus blocks</span>
              </div>

              {wingFormErr && (
                <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300">
                  {wingFormErr}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Building / Wing Name *</label>
                  <input
                    type="text"
                    required
                    value={wingForm.name}
                    onChange={(e) => setWingForm({ ...wingForm, name: e.target.value })}
                    placeholder="e.g. Horizon Wing"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Grade Scope Label *</label>
                  <input
                    type="text"
                    required
                    value={wingForm.gradeRangeLabel}
                    onChange={(e) => setWingForm({ ...wingForm, gradeRangeLabel: e.target.value })}
                    placeholder="e.g. Classes 1–5"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Min Grade (1–12)</label>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    required
                    value={wingForm.minGrade}
                    onChange={(e) => setWingForm({ ...wingForm, minGrade: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Max Grade (1–12)</label>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    required
                    value={wingForm.maxGrade}
                    onChange={(e) => setWingForm({ ...wingForm, maxGrade: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Section Gender Scope</label>
                  <select
                    value={wingForm.genderScope}
                    onChange={(e) => setWingForm({ ...wingForm, genderScope: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  >
                    <option value="Both">Both (Boys &amp; Girls)</option>
                    <option value="Boys">Boys Wing</option>
                    <option value="Girls">Girls Wing</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Head Designation</label>
                  <input
                    type="text"
                    value={wingForm.headDesignation}
                    onChange={(e) => setWingForm({ ...wingForm, headDesignation: e.target.value })}
                    placeholder="e.g. Deputy Principal"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  disabled={wingSubmitting}
                  className="px-5 py-2.5 rounded-lg border border-[#1E3A8A] dark:border-amber-400 text-[#1E3A8A] dark:text-amber-400 hover:bg-blue-50 dark:hover:bg-amber-400/10 text-xs font-semibold disabled:opacity-60"
                >
                  {wingSubmitting ? 'Saving Wing...' : 'Add Campus Wing'}
                </button>
              </div>
            </form>
          </div>

          <BulkActionBar
            totalCount={wingHeadsList.length}
            selectedCount={selectedWingHeadIds.length}
            allSelected={wingHeadsList.length > 0 && wingHeadsList.every((u) => selectedWingHeadIds.includes(u.id))}
            onToggleSelectAll={() =>
              setSelectedWingHeadIds(
                wingHeadsList.every((u) => selectedWingHeadIds.includes(u.id)) ? [] : wingHeadsList.map((u) => u.id)
              )
            }
            onClearSelection={() => setSelectedWingHeadIds([])}
            onBulkDelete={() =>
              setConfirmDelete({ kind: 'users-bulk', ids: selectedWingHeadIds, label: 'wing head account(s)' })
            }
            itemLabel="wing heads"
            disabled={deletingItem}
          />

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-slate-500">
                <tr>
                  <th className="w-10 px-4 py-3">
                    <input
                      type="checkbox"
                      aria-label="Select all wing head accounts"
                      checked={wingHeadsList.length > 0 && wingHeadsList.every((u) => selectedWingHeadIds.includes(u.id))}
                      onChange={() =>
                        setSelectedWingHeadIds(
                          wingHeadsList.every((u) => selectedWingHeadIds.includes(u.id))
                            ? []
                            : wingHeadsList.map((u) => u.id)
                        )
                      }
                      className="rounded border-slate-300 dark:border-slate-600 accent-[#1E3A8A]"
                    />
                  </th>
                  <th className="px-4 py-3 font-semibold">Login ID</th>
                  <th className="px-4 py-3 font-semibold">Wing Head Name</th>
                  <th className="px-4 py-3 font-semibold">Designation</th>
                  <th className="px-4 py-3 font-semibold">Assigned Wing / Building</th>
                  <th className="px-4 py-3 font-semibold">Password Status</th>
                  <th className="px-4 py-3 font-semibold">Account Status</th>
                  <th className="px-4 py-3 text-right font-semibold">Admin Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {wingsLoading ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                      Loading Wing Head accounts...
                    </td>
                  </tr>
                ) : wingHeadsList.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                      No Wing Head accounts found.
                    </td>
                  </tr>
                ) : (
                  wingHeadsList.map((u) => {
                    const isSelected = selectedWingHeadIds.includes(u.id);
                    return (
                      <tr key={u.id} className={`hover:bg-slate-50 dark:hover:bg-slate-900/40 ${isSelected ? 'bg-blue-50/40 dark:bg-blue-950/20' : ''}`}>
                        <td className="px-4 py-3">
                          <input
                            type="checkbox"
                            aria-label={`Select wing head ${u.username}`}
                            checked={isSelected}
                            onChange={() => toggleId(u.id, setSelectedWingHeadIds)}
                            className="rounded border-slate-300 dark:border-slate-600 accent-[#1E3A8A]"
                          />
                        </td>
                        <td className="px-4 py-3 font-mono font-semibold text-[#1E3A8A] dark:text-amber-400">
                          {u.username}
                        </td>
                        <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">{u.fullName}</td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{u.designation || 'Wing Head'}</td>
                        <td className="px-4 py-3 font-medium">
                          {u.wingName ? (
                            <span>
                              {u.wingName}{' '}
                              <span className="text-[11px] text-slate-400">({u.wingGradeRange})</span>
                            </span>
                          ) : (
                            <span className="text-slate-400">Unassigned</span>
                          )}
                        </td>
                        <td className="px-4 py-3 font-semibold">
                          {u.hasPassword ? (
                            <span className="text-emerald-700 dark:text-emerald-400">Password Assigned</span>
                          ) : (
                            <span className="text-amber-600 dark:text-amber-400">Not Assigned (Set Password)</span>
                          )}
                        </td>
                        <td className="px-4 py-3 font-semibold">
                          {u.status === 'ACTIVE' ? (
                            <span className="text-emerald-700 dark:text-emerald-400">ACTIVE</span>
                          ) : (
                            <span className="text-rose-600 dark:text-rose-400">DISABLED</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap space-x-3">
                          <button
                            type="button"
                            onClick={() => setEditAccountModal(u)}
                            className="inline-flex items-center gap-1 font-semibold text-[#1E3A8A] dark:text-amber-400 hover:underline"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Edit Details</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setPasswordModal({
                                kind: 'user',
                                id: u.id,
                                username: u.username,
                                fullName: u.fullName,
                              });
                              setModalPassword('');
                              setModalRequireChange(false);
                              setModalError('');
                            }}
                            className="inline-flex items-center gap-1 font-semibold text-[#1E3A8A] dark:text-amber-400 hover:underline"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                            <span>{u.hasPassword ? 'Reset Password' : 'Assign Password'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleUserStatus(u)}
                            className="font-semibold text-slate-600 dark:text-slate-300 hover:underline"
                          >
                            {u.status === 'ACTIVE' ? 'Disable' : 'Activate'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDelete({ kind: 'user', item: u })}
                            className="p-1 text-rose-500 hover:text-rose-700"
                            title="Delete Account"
                          >
                            <Trash2 className="w-3.5 h-3.5 inline" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* CLASSES & TEACHERS */}
      {activeTab === 'classes' && (() => {
        const visibleClasses = classWingFilter
          ? classes.filter((c) => String(c.wingId || '') === classWingFilter)
          : classes;
        const allVisibleClassesSelected =
          visibleClasses.length > 0 && visibleClasses.every((c) => selectedClassIds.includes(c.id));

        return (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Classes, Subjects &amp; Faculty Allocations</h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                Each campus Wing Head manages class names &amp; homeroom teacher assignments for their assigned building; Admin oversees all wings
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                printStructuredReport(settings, {
                  title: 'Classes, Subjects & Faculty Allocations',
                  badge: 'ACADEMIC STRUCTURE',
                  subtitle: `${visibleClasses.length} Classes · ${subjects.length} Subjects · ${allocations.length} Subject Allocations`,
                  tables: [
                    {
                      heading: 'Class & Homeroom Teacher Directory',
                      columns: [
                        { label: 'Class & Section' },
                        { label: 'Wing / Building' },
                        { label: 'Room' },
                        { label: 'Homeroom Teacher' },
                        { label: 'Students', align: 'right' },
                      ],
                      rows: visibleClasses.map((c) => [
                        `${c.name} - ${c.section}`,
                        c.wingName || 'Unassigned',
                        c.roomNumber,
                        c.classTeacherName || 'Unassigned',
                        String(c.studentCount || 0),
                      ]),
                    },
                    {
                      heading: 'Subject Teacher Allocations',
                      columns: [
                        { label: 'Class' },
                        { label: 'Subject' },
                        { label: 'Assigned Teacher' },
                      ],
                      rows: allocations.map((a) => [
                        a.className,
                        a.subjectName,
                        `${a.teacherName} (${a.teacherSchoolId})`,
                      ]),
                    },
                  ],
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F172A] text-xs font-semibold hover:border-[#1E3A8A] shrink-0 self-start sm:self-auto"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Class Directory</span>
            </button>
          </div>

          {passwordToast && (
            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 px-4 py-3 text-xs text-emerald-700 dark:text-emerald-300 font-medium">
              {passwordToast}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form onSubmit={handleCreateClass} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-3">
              <div className="text-sm font-bold">Create Class &amp; Assign Homeroom Teacher</div>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={classForm.name}
                  onChange={(e) => {
                    setClassForm({ ...classForm, name: e.target.value });
                    if (classFormErr) setClassFormErr('');
                  }}
                  placeholder="Class Name (e.g. Class 10) *"
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  required
                  value={classForm.section}
                  onChange={(e) => {
                    setClassForm({ ...classForm, section: e.target.value });
                    if (classFormErr) setClassFormErr('');
                  }}
                  placeholder="Section (e.g. F) *"
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  value={classForm.roomNumber}
                  onChange={(e) => setClassForm({ ...classForm, roomNumber: e.target.value })}
                  placeholder="Room Number (e.g. 215)"
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                />
                <select
                  value={classForm.classTeacherId}
                  onChange={(e) => setClassForm({ ...classForm, classTeacherId: e.target.value })}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                >
                  <option value="">Assign Homeroom Teacher later</option>
                  {teachersList.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.username} · {t.fullName}
                    </option>
                  ))}
                </select>
                <select
                  value={classForm.wingId}
                  onChange={(e) => setClassForm({ ...classForm, wingId: e.target.value })}
                  className="col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                >
                  <option value="">Campus Building / Wing (Optional)</option>
                  {wingsList.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({w.gradeRangeLabel} · {w.genderScope})
                    </option>
                  ))}
                </select>
              </div>
              {classFormErr && (
                <div className="rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                  {classFormErr}
                </div>
              )}
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold"
              >
                Save Class &amp; Teacher
              </button>
            </form>

            <form onSubmit={handleCreateSubject} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-3">
              <div className="text-sm font-bold">Add Academic Subject</div>
              <div className="grid grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  value={subjectForm.name}
                  onChange={(e) => {
                    setSubjectForm({ ...subjectForm, name: e.target.value });
                    if (subjectFormErr) setSubjectFormErr('');
                  }}
                  placeholder="Subject Name *"
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  required
                  value={subjectForm.code}
                  onChange={(e) => {
                    setSubjectForm({ ...subjectForm, code: e.target.value });
                    if (subjectFormErr) setSubjectFormErr('');
                  }}
                  placeholder="Code (e.g. PHY-107)"
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  value={subjectForm.department}
                  onChange={(e) => setSubjectForm({ ...subjectForm, department: e.target.value })}
                  placeholder="Department"
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                />
              </div>
              {subjectFormErr && (
                <div className="rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                  {subjectFormErr}
                </div>
              )}
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold"
              >
                Add Subject
              </button>
            </form>
          </div>

          <form onSubmit={handleSaveAllocation} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-3">
            <div className="text-sm font-bold">Assign Subject Teacher to Class</div>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <select
                value={allocForm.classId}
                onChange={(e) => setAllocForm({ ...allocForm, classId: e.target.value })}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              >
                <option value="">Select Class</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>{c.name} - {c.section}</option>
                ))}
              </select>
              <select
                value={allocForm.subjectId}
                onChange={(e) => setAllocForm({ ...allocForm, subjectId: e.target.value })}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              >
                <option value="">Select Subject</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>{s.name} ({s.code})</option>
                ))}
              </select>
              <select
                value={allocForm.teacherId}
                onChange={(e) => setAllocForm({ ...allocForm, teacherId: e.target.value })}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              >
                <option value="">Select Teacher</option>
                {teachersList.map((t) => (
                  <option key={t.id} value={t.id}>{t.username} · {t.fullName}</option>
                ))}
              </select>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold"
              >
                Save Allocation
              </button>
            </div>
          </form>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold">Class &amp; Homeroom Teacher Directory ({visibleClasses.length})</h3>
                <select
                  value={classWingFilter}
                  onChange={(e) => {
                    setClassWingFilter(e.target.value);
                    setSelectedClassIds([]);
                  }}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                >
                  <option value="">All Campus Wings</option>
                  {wingsList.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
              </div>
              <BulkActionBar
                totalCount={visibleClasses.length}
                selectedCount={selectedClassIds.length}
                allSelected={allVisibleClassesSelected}
                onToggleSelectAll={() =>
                  setSelectedClassIds(allVisibleClassesSelected ? [] : visibleClasses.map((c) => c.id))
                }
                onClearSelection={() => setSelectedClassIds([])}
                onBulkDelete={() => setConfirmDelete({ kind: 'classes-bulk', ids: selectedClassIds })}
                itemLabel="classes"
                disabled={deletingItem}
              />
              <div className="max-h-80 overflow-y-auto overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500 sticky top-0 bg-white dark:bg-[#0F172A]">
                    <tr>
                      <th className="w-8 py-2 pr-2">
                        <input
                          type="checkbox"
                          aria-label="Select all classes"
                          checked={allVisibleClassesSelected}
                          onChange={() =>
                            setSelectedClassIds(allVisibleClassesSelected ? [] : visibleClasses.map((c) => c.id))
                          }
                          className="rounded border-slate-300 dark:border-slate-600 accent-[#1E3A8A]"
                        />
                      </th>
                      <th className="py-2 pr-2 font-semibold">Class &amp; Section</th>
                      <th className="py-2 pr-2 font-semibold">Wing</th>
                      <th className="py-2 pr-2 font-semibold">Room</th>
                      <th className="py-2 pr-2 font-semibold">Assigned Class Teacher</th>
                      <th className="py-2 pr-2 text-right font-semibold">Students</th>
                      <th className="py-2 text-right font-semibold">Delete</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {visibleClasses.map((c) => {
                      const isSelected = selectedClassIds.includes(c.id);
                      return (
                        <tr key={c.id} className={isSelected ? 'bg-blue-50/40 dark:bg-blue-950/20' : ''}>
                          <td className="py-2 pr-2">
                            <input
                              type="checkbox"
                              aria-label={`Select class ${c.name} - ${c.section}`}
                              checked={isSelected}
                              onChange={() => toggleId(c.id, setSelectedClassIds)}
                              className="rounded border-slate-300 dark:border-slate-600 accent-[#1E3A8A]"
                            />
                          </td>
                          <td className="py-2 pr-2 font-semibold">{c.name} - {c.section}</td>
                          <td className="py-2 pr-2 text-slate-500">{c.wingName || 'Unassigned'}</td>
                          <td className="py-2 pr-2 font-mono">{c.roomNumber}</td>
                          <td className="py-2 pr-2">{c.classTeacherName || <span className="text-slate-400">Unassigned</span>}</td>
                          <td className="py-2 pr-2 text-right font-mono tabular-nums">{c.studentCount}</td>
                          <td className="py-2 text-right">
                            <button
                              type="button"
                              onClick={() => setConfirmDelete({ kind: 'class', item: c })}
                              className="p-1 text-rose-500 hover:text-rose-700"
                              title="Delete Class Section"
                            >
                              <Trash2 className="w-3.5 h-3.5 inline" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-3">
              <h3 className="text-sm font-bold">Subject Teacher Allocations ({allocations.length})</h3>
              <BulkActionBar
                totalCount={allocations.length}
                selectedCount={selectedAllocIds.length}
                allSelected={allocations.length > 0 && allocations.every((a) => selectedAllocIds.includes(a.id))}
                onToggleSelectAll={() =>
                  setSelectedAllocIds(
                    allocations.every((a) => selectedAllocIds.includes(a.id)) ? [] : allocations.map((a) => a.id)
                  )
                }
                onClearSelection={() => setSelectedAllocIds([])}
                onBulkDelete={() => setConfirmDelete({ kind: 'allocations-bulk', ids: selectedAllocIds })}
                itemLabel="allocations"
                disabled={deletingItem}
              />
              <div className="max-h-80 overflow-y-auto overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500 sticky top-0 bg-white dark:bg-[#0F172A]">
                    <tr>
                      <th className="w-8 py-2 pr-2">
                        <input
                          type="checkbox"
                          aria-label="Select all subject allocations"
                          checked={allocations.length > 0 && allocations.every((a) => selectedAllocIds.includes(a.id))}
                          onChange={() =>
                            setSelectedAllocIds(
                              allocations.every((a) => selectedAllocIds.includes(a.id))
                                ? []
                                : allocations.map((a) => a.id)
                            )
                          }
                          className="rounded border-slate-300 dark:border-slate-600 accent-[#1E3A8A]"
                        />
                      </th>
                      <th className="py-2 pr-2 font-semibold">Class</th>
                      <th className="py-2 pr-2 font-semibold">Subject</th>
                      <th className="py-2 pr-2 font-semibold">Teacher</th>
                      <th className="py-2 text-right font-semibold">Delete</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {allocations.map((a) => {
                      const isSelected = selectedAllocIds.includes(a.id);
                      return (
                        <tr key={a.id} className={isSelected ? 'bg-blue-50/40 dark:bg-blue-950/20' : ''}>
                          <td className="py-2 pr-2">
                            <input
                              type="checkbox"
                              aria-label={`Select allocation ${a.className} ${a.subjectName}`}
                              checked={isSelected}
                              onChange={() => toggleId(a.id, setSelectedAllocIds)}
                              className="rounded border-slate-300 dark:border-slate-600 accent-[#1E3A8A]"
                            />
                          </td>
                          <td className="py-2 pr-2 font-semibold">{a.className}</td>
                          <td className="py-2 pr-2">{a.subjectName}</td>
                          <td className="py-2 pr-2">{a.teacherName} ({a.teacherSchoolId})</td>
                          <td className="py-2 text-right">
                            <button
                              type="button"
                              onClick={() => setConfirmDelete({ kind: 'allocation', item: a })}
                              className="p-1 text-rose-500 hover:text-rose-700"
                              title="Remove Subject Allocation"
                            >
                              <Trash2 className="w-3.5 h-3.5 inline" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-3">
            <h3 className="text-sm font-bold">Academic Subjects Catalog ({subjects.length})</h3>
            <BulkActionBar
              totalCount={subjects.length}
              selectedCount={selectedSubjectIds.length}
              allSelected={subjects.length > 0 && subjects.every((s) => selectedSubjectIds.includes(s.id))}
              onToggleSelectAll={() =>
                setSelectedSubjectIds(
                  subjects.every((s) => selectedSubjectIds.includes(s.id)) ? [] : subjects.map((s) => s.id)
                )
              }
              onClearSelection={() => setSelectedSubjectIds([])}
              onBulkDelete={() => setConfirmDelete({ kind: 'subjects-bulk', ids: selectedSubjectIds })}
              itemLabel="subjects"
              disabled={deletingItem}
            />
            <div className="max-h-72 overflow-y-auto overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500 sticky top-0 bg-white dark:bg-[#0F172A]">
                  <tr>
                    <th className="w-8 py-2 pr-2">
                      <input
                        type="checkbox"
                        aria-label="Select all subjects"
                        checked={subjects.length > 0 && subjects.every((s) => selectedSubjectIds.includes(s.id))}
                        onChange={() =>
                          setSelectedSubjectIds(
                            subjects.every((s) => selectedSubjectIds.includes(s.id)) ? [] : subjects.map((s) => s.id)
                          )
                        }
                        className="rounded border-slate-300 dark:border-slate-600 accent-[#1E3A8A]"
                      />
                    </th>
                    <th className="py-2 pr-3 font-semibold">Code</th>
                    <th className="py-2 pr-3 font-semibold">Subject Name</th>
                    <th className="py-2 pr-3 font-semibold">Department</th>
                    <th className="py-2 text-right font-semibold">Delete</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {subjects.map((s) => {
                    const isSelected = selectedSubjectIds.includes(s.id);
                    return (
                      <tr key={s.id} className={isSelected ? 'bg-blue-50/40 dark:bg-blue-950/20' : ''}>
                        <td className="py-2 pr-2">
                          <input
                            type="checkbox"
                            aria-label={`Select subject ${s.code}`}
                            checked={isSelected}
                            onChange={() => toggleId(s.id, setSelectedSubjectIds)}
                            className="rounded border-slate-300 dark:border-slate-600 accent-[#1E3A8A]"
                          />
                        </td>
                        <td className="py-2 pr-3 font-mono font-semibold text-[#1E3A8A] dark:text-amber-400">{s.code}</td>
                        <td className="py-2 pr-3 font-semibold">{s.name}</td>
                        <td className="py-2 pr-3 text-slate-500">{s.department || 'General'}</td>
                        <td className="py-2 text-right">
                          <button
                            type="button"
                            onClick={() => setConfirmDelete({ kind: 'subject', item: s })}
                            className="p-1 text-rose-500 hover:text-rose-700"
                            title="Delete Subject"
                          >
                            <Trash2 className="w-3.5 h-3.5 inline" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
        );
      })()}

      {/* FACULTY & ACCOUNTS */}
      {activeTab === 'users' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Faculty &amp; Portal Accounts</h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                Manage Teacher, Wing Head, Staff, Student, and Admin login credentials ({userTotal.toLocaleString()} matching accounts)
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                printStructuredReport(settings, {
                  title: `Portal Accounts Directory (${userRoleFilter})`,
                  badge: 'PORTAL ACCOUNTS',
                  subtitle: `Showing ${usersList.length} of ${userTotal.toLocaleString()} matching accounts`,
                  tables: [
                    {
                      columns: [
                        { label: 'School ID' },
                        { label: 'Full Name' },
                        { label: 'Role' },
                        { label: 'Assigned Class' },
                        { label: 'Password' },
                        { label: 'Status' },
                      ],
                      rows: usersList.map((u) => [
                        u.username,
                        u.fullName,
                        u.role,
                        u.assignedClassName || '—',
                        u.hasPassword ? 'Assigned' : 'Not Assigned',
                        u.status,
                      ]),
                    },
                  ],
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F172A] text-xs font-semibold hover:border-[#1E3A8A] shrink-0 self-start sm:self-auto"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Accounts List</span>
            </button>
          </div>

          {passwordToast && (
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
              {passwordToast}
            </div>
          )}

          <form onSubmit={handleCreateUser} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-7 gap-3 items-end">
              <input
                type="text"
                required
                value={newUserForm.username}
                onChange={(e) => setNewUserForm({ ...newUserForm, username: e.target.value })}
                placeholder="School ID (e.g. TCH-11)"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              />
              <select
                value={newUserForm.role}
                onChange={(e) => setNewUserForm({ ...newUserForm, role: e.target.value })}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              >
                <option>TEACHER</option>
                <option>WING_HEAD</option>
                <option>ENROLLMENT_STAFF</option>
                <option>FEE_STAFF</option>
                <option>STUDENT</option>
                <option>ADMIN</option>
              </select>
              <input
                type="text"
                required
                value={newUserForm.fullName}
                onChange={(e) => setNewUserForm({ ...newUserForm, fullName: e.target.value })}
                placeholder="Full Name *"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={newUserForm.phone}
                onChange={(e) => setNewUserForm({ ...newUserForm, phone: e.target.value })}
                placeholder="Phone Number"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              />
              <input
                type="text"
                required
                value={newUserForm.password}
                onChange={(e) => setNewUserForm({ ...newUserForm, password: e.target.value })}
                placeholder="Assign Password *"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
              />
              <select
                value={newUserForm.assignedClassId}
                onChange={(e) => setNewUserForm({ ...newUserForm, assignedClassId: e.target.value })}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              >
                <option value="">Assigned Class (Optional)</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>{c.name} - {c.section}</option>
                ))}
              </select>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold"
              >
                Create Account
              </button>
            </div>
            {userFormErr && (
              <div className="text-xs text-rose-600 dark:text-rose-400">{userFormErr}</div>
            )}
          </form>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800">
              {['TEACHER', 'WING_HEAD', 'ENROLLMENT_STAFF', 'FEE_STAFF', 'STUDENT', 'ADMIN', 'ALL'].map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => {
                    setUserRoleFilter(r);
                    setUserPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    userRoleFilter === r ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={userSearch}
              onChange={(e) => {
                setUserSearch(e.target.value);
                setUserPage(1);
              }}
              placeholder="Search School ID or Name..."
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs w-64"
            />
          </div>

          {(() => {
            const selectableUsers = usersList.filter((u) => u.id !== user.id);
            const allUsersSelected =
              selectableUsers.length > 0 && selectableUsers.every((u) => selectedUserIds.includes(u.id));
            return (
              <>
                <BulkActionBar
                  totalCount={selectableUsers.length}
                  selectedCount={selectedUserIds.length}
                  allSelected={allUsersSelected}
                  onToggleSelectAll={() =>
                    setSelectedUserIds(allUsersSelected ? [] : selectableUsers.map((u) => u.id))
                  }
                  onClearSelection={() => setSelectedUserIds([])}
                  onBulkDelete={() =>
                    setConfirmDelete({ kind: 'users-bulk', ids: selectedUserIds, label: 'portal account(s)' })
                  }
                  itemLabel="accounts"
                  disabled={deletingItem}
                />

                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-slate-500">
                      <tr>
                        <th className="w-10 px-4 py-3">
                          <input
                            type="checkbox"
                            aria-label="Select all visible accounts"
                            checked={allUsersSelected}
                            onChange={() =>
                              setSelectedUserIds(allUsersSelected ? [] : selectableUsers.map((u) => u.id))
                            }
                            className="rounded border-slate-300 dark:border-slate-600 accent-[#1E3A8A]"
                          />
                        </th>
                        <th className="px-4 py-3 font-semibold">School ID</th>
                        <th className="px-4 py-3 font-semibold">Name</th>
                        <th className="px-4 py-3 font-semibold">Role</th>
                        <th className="px-4 py-3 font-semibold">Assigned Class</th>
                        <th className="px-4 py-3 font-semibold">Password</th>
                        <th className="px-4 py-3 font-semibold">Status</th>
                        <th className="px-4 py-3 text-right font-semibold">Account Controls</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {usersList.map((u) => {
                        const isSelf = u.id === user.id;
                        const isSelected = selectedUserIds.includes(u.id);
                        return (
                          <tr key={u.id} className={isSelected ? 'bg-blue-50/40 dark:bg-blue-950/20' : ''}>
                            <td className="px-4 py-3">
                              <input
                                type="checkbox"
                                disabled={isSelf}
                                aria-label={`Select account ${u.username}`}
                                checked={isSelected}
                                onChange={() => toggleId(u.id, setSelectedUserIds)}
                                className="rounded border-slate-300 dark:border-slate-600 accent-[#1E3A8A] disabled:opacity-30"
                              />
                            </td>
                            <td className="px-4 py-3 font-mono font-semibold text-[#1E3A8A] dark:text-amber-400">{u.username}</td>
                            <td className="px-4 py-3 font-semibold">{u.fullName}</td>
                            <td className="px-4 py-3">{u.role}</td>
                            <td className="px-4 py-3">{u.assignedClassName || '—'}</td>
                            <td className="px-4 py-3 font-semibold">
                              {u.hasPassword ? (
                                <span className="text-emerald-700 dark:text-emerald-400">Assigned</span>
                              ) : (
                                <span className="text-amber-600 dark:text-amber-400">Not Assigned</span>
                              )}
                            </td>
                            <td className="px-4 py-3 font-semibold text-emerald-700 dark:text-emerald-400">{u.status}</td>
                            <td className="px-4 py-3 text-right whitespace-nowrap space-x-3">
                              <button
                                type="button"
                                onClick={() => setEditAccountModal(u)}
                                className="inline-flex items-center gap-1 text-xs font-semibold text-[#1E3A8A] dark:text-amber-400 hover:underline"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                <span>Edit Details</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleUserStatus(u)}
                                className="text-xs font-semibold text-slate-600 dark:text-slate-300 hover:underline"
                              >
                                {u.status === 'ACTIVE' ? 'Disable' : 'Activate'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setPasswordModal({
                                    kind: 'user',
                                    id: u.id,
                                    username: u.username,
                                    fullName: u.fullName,
                                  });
                                  setModalPassword('');
                                  setModalRequireChange(false);
                                  setModalError('');
                                }}
                                className="text-xs font-semibold text-[#1E3A8A] dark:text-amber-400 hover:underline"
                              >
                                {u.hasPassword ? 'Change Password' : 'Assign Password'}
                              </button>
                              {!isSelf && (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDelete({ kind: 'user', item: u })}
                                  className="p-1 text-rose-500 hover:text-rose-700"
                                  title="Delete Account"
                                >
                                  <Trash2 className="w-3.5 h-3.5 inline" />
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            );
          })()}
        </div>
      )}

      {/* FEE MANAGEMENT */}
      {activeTab === 'fees' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight">School Fee Management &amp; Invoicing</h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                Issue class-wide fee invoices and track student fee payments across all enrolled students
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                printStructuredReport(settings, {
                  title: `School Fee Ledger (${feeStatusFilter})`,
                  badge: 'FEE LEDGER',
                  subtitle: `Matching Invoices: ${feeTotal.toLocaleString()}`,
                  summaryFields: [
                    ['Collected (Matching)', `INR ${Number(feeSummary.collected || 0).toLocaleString('en-IN')}`],
                    ['Pending / Overdue Due', `INR ${Number(feeSummary.pending || 0).toLocaleString('en-IN')}`],
                    ['Invoices Shown', `${feesList.length} of ${feeTotal.toLocaleString()}`],
                  ],
                  tables: [
                    {
                      columns: [
                        { label: 'Student ID' },
                        { label: 'Student Name' },
                        { label: 'Class' },
                        { label: 'Fee Title' },
                        { label: 'Amount', align: 'right' },
                        { label: 'Due Date' },
                        { label: 'Status' },
                        { label: 'Receipt / UTR' },
                      ],
                      rows: feesList.map((f) => [
                        f.studentSchoolId || '—',
                        f.studentName || '—',
                        f.className || '—',
                        f.title,
                        `INR ${Number(f.amount).toLocaleString('en-IN')}`,
                        f.dueDate,
                        f.status,
                        f.receiptNumber || f.utrRef || '—',
                      ]),
                    },
                  ],
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F172A] text-xs font-semibold hover:border-[#1E3A8A] shrink-0 self-start sm:self-auto"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Fee Ledger</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5">
              <div className="text-xs text-slate-500">Collected (Matching Ledger)</div>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                ₹{Number(feeSummary.collected || 0).toLocaleString('en-IN')}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5">
              <div className="text-xs text-slate-500">Pending / Overdue Due</div>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400">
                ₹{Number(feeSummary.pending || 0).toLocaleString('en-IN')}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5">
              <div className="text-xs text-slate-500">Matching Invoices</div>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums">
                {feeTotal.toLocaleString()}
              </div>
            </div>
          </div>

          <form onSubmit={handleIssueFee} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-4">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mr-1">
                2027–28 Official Presets:
              </span>
              {MVA_OFFICIAL_FEE_PRESETS_2027_28.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() =>
                    setNewFeeForm((prev) => ({
                      ...prev,
                      title: p.invoiceTitle,
                      category: p.category,
                      amount: String(p.amount),
                    }))
                  }
                  className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:border-[#1E3A8A] dark:hover:border-amber-400 text-[11px] font-medium transition-colors"
                  title={p.notes}
                >
                  {p.label} (₹{p.amount.toLocaleString('en-IN')})
                </button>
              ))}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-6 gap-3 items-end">
              <select
                value={newFeeForm.classId}
                onChange={(e) => setNewFeeForm({ ...newFeeForm, classId: e.target.value })}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>{c.name} - {c.section}</option>
                ))}
              </select>
              <input
                type="text"
                required
                value={newFeeForm.title}
                onChange={(e) => setNewFeeForm({ ...newFeeForm, title: e.target.value })}
                placeholder="Fee Title"
                className="md:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              />
              <select
                value={newFeeForm.category}
                onChange={(e) => setNewFeeForm({ ...newFeeForm, category: e.target.value })}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              >
                <option>Tuition</option>
                <option>Hostel</option>
                <option>Annual</option>
                <option>Lab</option>
                <option>Transport</option>
              </select>
              <input
                type="number"
                required
                value={newFeeForm.amount}
                onChange={(e) => setNewFeeForm({ ...newFeeForm, amount: e.target.value })}
                placeholder="Amount ₹"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold"
              >
                Issue Fee Invoice
              </button>
            </div>
          </form>

          {passwordToast && (
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
              {passwordToast}
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800">
              {['All Statuses', 'Pending Verification', 'Pending', 'Overdue', 'Paid'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => {
                    setFeeStatusFilter(st);
                    setFeePage(1);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                    feeStatusFilter === st ? 'bg-white dark:bg-slate-900 shadow-sm' : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={feeSearch}
              onChange={(e) => {
                setFeeSearch(e.target.value);
                setFeePage(1);
              }}
              placeholder="Search student ID, name, or UTR..."
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs w-64"
            />
          </div>

          <BulkActionBar
            totalCount={feesList.length}
            selectedCount={selectedAdminFeeIds.length}
            allSelected={feesList.length > 0 && feesList.every((f) => selectedAdminFeeIds.includes(f.id))}
            onToggleSelectAll={() =>
              setSelectedAdminFeeIds(
                feesList.every((f) => selectedAdminFeeIds.includes(f.id)) ? [] : feesList.map((f) => f.id)
              )
            }
            onClearSelection={() => setSelectedAdminFeeIds([])}
            onBulkDelete={() => setConfirmDelete({ kind: 'fees-bulk', ids: selectedAdminFeeIds })}
            itemLabel="invoices"
            disabled={deletingItem}
          />

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-slate-500">
                <tr>
                  <th className="w-10 px-4 py-3">
                    <input
                      type="checkbox"
                      aria-label="Select all visible fee invoices"
                      checked={feesList.length > 0 && feesList.every((f) => selectedAdminFeeIds.includes(f.id))}
                      onChange={() =>
                        setSelectedAdminFeeIds(
                          feesList.every((f) => selectedAdminFeeIds.includes(f.id)) ? [] : feesList.map((f) => f.id)
                        )
                      }
                      className="rounded border-slate-300 dark:border-slate-600 accent-[#1E3A8A]"
                    />
                  </th>
                  <th className="px-4 py-3 font-semibold">Student</th>
                  <th className="px-4 py-3 font-semibold">Fee Title</th>
                  <th className="px-4 py-3 text-right font-semibold">Amount</th>
                  <th className="px-4 py-3 font-semibold">Due Date</th>
                  <th className="px-4 py-3 font-semibold">Status &amp; Reference</th>
                  <th className="px-4 py-3 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {feesList.map((f) => {
                  const isSelected = selectedAdminFeeIds.includes(f.id);
                  return (
                  <tr key={f.id} className={isSelected ? 'bg-blue-50/40 dark:bg-blue-950/20' : ''}>
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        aria-label={`Select invoice ${f.title}`}
                        checked={isSelected}
                        onChange={() => toggleId(f.id, setSelectedAdminFeeIds)}
                        className="rounded border-slate-300 dark:border-slate-600 accent-[#1E3A8A]"
                      />
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-semibold">{f.studentName}</span>
                      <span className="block font-mono text-[11px] text-slate-500">{f.studentSchoolId} · {f.className}</span>
                    </td>
                    <td className="px-4 py-3">{f.title}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold">
                      ₹{Number(f.amount).toLocaleString('en-IN')}
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums">{f.dueDate}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`font-semibold ${
                          f.status === 'Paid'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : f.status === 'Pending Verification'
                            ? 'text-blue-700 dark:text-blue-400'
                            : f.status === 'Overdue'
                            ? 'text-rose-600'
                            : 'text-amber-600'
                        }`}
                      >
                        {f.status}
                      </span>
                      {f.utrRef && <span className="block font-mono text-[11px] text-slate-400">UTR: {f.utrRef}</span>}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2 justify-end">
                        {f.status === 'Pending Verification' ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={reconcilingFeeId === f.id}
                              onClick={() => handleReconcileFee(f, 'approve')}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-semibold disabled:opacity-60"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Approve UTR</span>
                            </button>
                            <button
                              type="button"
                              disabled={reconcilingFeeId === f.id}
                              onClick={() => handleReconcileFee(f, 'reject')}
                              className="px-2.5 py-1 rounded-lg border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 text-[11px] font-semibold disabled:opacity-60"
                            >
                              Reject
                            </button>
                          </div>
                        ) : f.status !== 'Paid' ? (
                          <button
                            type="button"
                            onClick={() => handleMarkPaid(f)}
                            className="px-3 py-1 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-[11px] font-semibold"
                          >
                            Admin Counter Pay
                          </button>
                        ) : (
                          <div className="inline-flex items-center gap-2">
                            <span className="font-mono text-[11px] text-slate-400">{f.receiptNumber}</span>
                            <button
                              type="button"
                              onClick={() => printFeeReceipt(settings, null, f)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px] font-semibold hover:border-[#1E3A8A]"
                            >
                              <Printer className="w-3 h-3" />
                              <span>Receipt</span>
                            </button>
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => setConfirmDelete({ kind: 'fee', item: f })}
                          className="p-1 text-rose-500 hover:text-rose-700"
                          title="Delete Fee Invoice"
                        >
                          <Trash2 className="w-3.5 h-3.5 inline" />
                        </button>
                      </div>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ACTIVITY LOGS */}
      {activeTab === 'activity' && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight">School Activity &amp; Audit Logs</h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                Cryptographically timestamped log of sign-ins, marks entries, enrollments, and fee settlements
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={auditQuery}
                onChange={(e) => setAuditQuery(e.target.value)}
                placeholder="Filter actor or action..."
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs w-64"
              />
              <button
                type="button"
                onClick={() =>
                  printStructuredReport(settings, {
                    title: 'School Activity & Audit Log Report',
                    badge: 'AUDIT LOGS',
                    subtitle: `Recorded Entries: ${auditLogs.length}`,
                    tables: [
                      {
                        columns: [
                          { label: 'Timestamp' },
                          { label: 'Actor' },
                          { label: 'Action & Target' },
                          { label: 'Details' },
                        ],
                        rows: auditLogs.map((l) => [
                          new Date(l.createdAt).toLocaleString(),
                          `${l.actorUsername} (${l.actorRole})`,
                          `${l.action} · ${l.target}`,
                          l.details,
                        ]),
                      },
                    ],
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F172A] text-xs font-semibold hover:border-[#1E3A8A]"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Audit Logs</span>
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Timestamp</th>
                  <th className="px-4 py-3 font-semibold">Actor</th>
                  <th className="px-4 py-3 font-semibold">Action</th>
                  <th className="px-4 py-3 font-semibold">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {auditLogs.map((l) => (
                  <tr key={l.id}>
                    <td className="px-4 py-3 font-mono text-[11px] tabular-nums">{new Date(l.createdAt).toLocaleString()}</td>
                    <td className="px-4 py-3 font-mono font-semibold text-[#1E3A8A] dark:text-amber-400">
                      {l.actorUsername} ({l.actorRole})
                    </td>
                    <td className="px-4 py-3 font-semibold">{l.action} · {l.target}</td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-400">{l.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* BRANDING & UPI SETTINGS */}
      {activeTab === 'branding' && brandForm && (
        <form onSubmit={handleSaveBrand} className="space-y-6 max-w-4xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight">School Branding &amp; Theme Configuration</h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                Manage institutional contact info, theme colors, and official merchant UPI payout ID
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                printStructuredReport(settings, {
                  title: 'Institution Branding & Merchant UPI Configuration',
                  badge: 'INSTITUTION PROFILE',
                  summaryFields: [
                    ['School Name', brandForm.schoolName],
                    ['Academic Year', brandForm.currentAcademicYear],
                    ['CBSE Affiliation No.', brandForm.cbseAffiliationNo || '1030178'],
                    ['CBSE School Code', brandForm.schoolCode || '50156'],
                    ['Established Year', brandForm.establishedYear || '2002'],
                    ['Principal', brandForm.principalName || 'Mr. Jasvir Singh Parmar (M.A., B.Ed.)'],
                    ['Motto', brandForm.motto || 'Beyond the Curriculum. Expanding Horizons. Outshine.'],
                    ['Tagline', brandForm.tagline],
                    ['Official Email', brandForm.schoolEmail],
                    ['Official Phone', brandForm.schoolPhone],
                    ['Address', brandForm.address],
                    ['Merchant UPI ID', brandForm.merchantUpiId],
                    ['Merchant Payee Name', brandForm.merchantPayeeName],
                    ['Bank Summary', brandForm.bankAccountSummary],
                  ],
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F172A] text-xs font-semibold hover:border-[#1E3A8A] shrink-0 self-start sm:self-auto"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Institution Sheet</span>
            </button>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">School Name</label>
              <input
                type="text"
                value={brandForm.schoolName}
                onChange={(e) => setBrandForm({ ...brandForm, schoolName: e.target.value })}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Academic Year</label>
              <input
                type="text"
                value={brandForm.currentAcademicYear}
                onChange={(e) => setBrandForm({ ...brandForm, currentAcademicYear: e.target.value })}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">CBSE Affiliation No.</label>
              <input
                type="text"
                value={brandForm.cbseAffiliationNo || ''}
                onChange={(e) => setBrandForm({ ...brandForm, cbseAffiliationNo: e.target.value })}
                placeholder="1030178"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">CBSE School Code</label>
              <input
                type="text"
                value={brandForm.schoolCode || ''}
                onChange={(e) => setBrandForm({ ...brandForm, schoolCode: e.target.value })}
                placeholder="50156"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Established Year</label>
              <input
                type="text"
                value={brandForm.establishedYear || ''}
                onChange={(e) => setBrandForm({ ...brandForm, establishedYear: e.target.value })}
                placeholder="2002"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Principal Name &amp; Credentials</label>
              <input
                type="text"
                value={brandForm.principalName || ''}
                onChange={(e) => setBrandForm({ ...brandForm, principalName: e.target.value })}
                placeholder="Mr. Jasvir Singh Parmar (M.A., B.Ed.)"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-500 mb-1">Institutional Motto</label>
              <input
                type="text"
                value={brandForm.motto || ''}
                onChange={(e) => setBrandForm({ ...brandForm, motto: e.target.value })}
                placeholder="Beyond the Curriculum. Expanding Horizons. Outshine."
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-500 mb-1">Tagline</label>
              <input
                type="text"
                value={brandForm.tagline}
                onChange={(e) => setBrandForm({ ...brandForm, tagline: e.target.value })}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">School Email</label>
              <input
                type="email"
                value={brandForm.schoolEmail}
                onChange={(e) => setBrandForm({ ...brandForm, schoolEmail: e.target.value })}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">School Phone</label>
              <input
                type="text"
                value={brandForm.schoolPhone}
                onChange={(e) => setBrandForm({ ...brandForm, schoolPhone: e.target.value })}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-500 mb-1">Address</label>
              <input
                type="text"
                value={brandForm.address}
                onChange={(e) => setBrandForm({ ...brandForm, address: e.target.value })}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">School Merchant UPI ID (for PhonePe / GPay / Paytm)</label>
              <input
                type="text"
                value={brandForm.merchantUpiId}
                onChange={(e) => setBrandForm({ ...brandForm, merchantUpiId: e.target.value })}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Merchant Payee Name</label>
              <input
                type="text"
                value={brandForm.merchantPayeeName}
                onChange={(e) => setBrandForm({ ...brandForm, merchantPayeeName: e.target.value })}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-500 mb-1">School Bank Account Summary (for NetBanking / Card / Receipt)</label>
              <input
                type="text"
                value={brandForm.bankAccountSummary}
                onChange={(e) => setBrandForm({ ...brandForm, bankAccountSummary: e.target.value })}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              />
            </div>
            <div className="md:col-span-2 flex items-center justify-between pt-2">
              {brandSaved ? <span className="text-xs font-semibold text-emerald-600">Settings saved successfully.</span> : <span />}
              <button
                type="submit"
                className="px-5 py-2.5 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold"
              >
                Save School Branding &amp; UPI Settings
              </button>
            </div>
          </div>
        </form>
      )}

      {activeTab === 'homework' && <HomeworkAndNotesView user={user} mode="homework" />}
      {activeTab === 'notes' && <HomeworkAndNotesView user={user} mode="notes" />}
      {activeTab === 'messages' && <MessagesView user={user} />}
      {activeTab === 'notices' && <NoticeBoardView user={user} />}
      {activeTab === 'timetable' && <TimetableView />}
      {activeTab === 'gallery' && <GalleryView user={user} />}
      {activeTab === 'calendar' && <SchoolCalendarView user={user} />}
      {activeTab === 'mva-campus' && <MvaCampusGuideView settings={settings} />}
      {activeTab === 'cloud-db' && <CloudDatabaseHub settings={settings} />}

      {/* ASSIGN PORTAL PASSWORD MODAL */}
      {passwordModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-6 shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#1E3A8A] dark:text-amber-400" />
                <h3 className="text-sm font-bold">Assign Portal Password</h3>
              </div>
              <button
                type="button"
                onClick={() => setPasswordModal(null)}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAssignPasswordSubmit} className="mt-4 space-y-4">
              <div className="text-xs text-slate-600 dark:text-slate-300">
                Assigning credentials for{' '}
                <span className="font-mono font-semibold text-[#1E3A8A] dark:text-amber-400">
                  {passwordModal.username}
                </span>{' '}
                ({passwordModal.fullName}).
              </div>
              {modalError && (
                <div className="rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                  {modalError}
                </div>
              )}
              {passwordModal.kind === 'student' && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                    Student Login Username / School ID *
                  </label>
                  <input
                    type="text"
                    required
                    value={modalUsername}
                    onChange={(e) => setModalUsername(e.target.value)}
                    placeholder="e.g. 14772 or MVA15613"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  {passwordModal.kind === 'student' && passwordModal.hasExistingPassword
                    ? 'New Portal Password (leave blank to keep current)'
                    : passwordModal.kind === 'student'
                    ? 'New Portal Password (min 2 characters)'
                    : 'New Portal Password (min 4 characters)'}
                </label>
                <input
                  type="text"
                  required={!(passwordModal.kind === 'student' && passwordModal.hasExistingPassword)}
                  autoFocus={passwordModal.kind !== 'student'}
                  value={modalPassword}
                  onChange={(e) => setModalPassword(e.target.value)}
                  placeholder="Enter password to assign..."
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={modalRequireChange}
                  onChange={(e) => setModalRequireChange(e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span>Require user to change password on next login</span>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPasswordModal(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold"
                >
                  Save Password
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT STUDENT DOSSIER & CLASS MODAL */}
      {editStudentModal && (
        <StudentEditModal
          student={editStudentModal}
          classes={classes}
          onClose={() => setEditStudentModal(null)}
          onSaved={async ({ shifted, studentName, toClass }) => {
            setEditStudentModal(null);
            setPasswordToast(
              shifted
                ? `Updated ${studentName} and shifted class to ${toClass || 'destination class'} (prior records preserved).`
                : `Saved complete profile for ${studentName}.`
            );
            setTimeout(() => setPasswordToast(''), 4500);
            await Promise.all([loadDirStudents(), loadCore()]);
          }}
        />
      )}

      {/* SHIFT / SEGREGATE STUDENT CLASS MODAL */}
      {shiftStudentTargets.length > 0 && (
        <ShiftClassModal
          students={shiftStudentTargets}
          classes={classes}
          onClose={() => setShiftStudentTargets([])}
          onShifted={async ({ count, targetClassName }) => {
            setShiftStudentTargets([]);
            setSelectedDirIds([]);
            setPasswordToast(
              `Shifted ${count} student${count === 1 ? '' : 's'} to ${targetClassName} with all previous academic records preserved.`
            );
            setTimeout(() => setPasswordToast(''), 5000);
            await Promise.all([loadDirStudents(), loadCore()]);
          }}
        />
      )}

      {/* EDIT FULL ACCOUNT DETAILS MODAL */}
      {editAccountModal && (
        <AccountEditModal
          account={editAccountModal}
          classes={classes}
          wings={wingsList}
          isSelf={editAccountModal.id === user.id}
          onClose={() => setEditAccountModal(null)}
          onSaved={async ({ username, fullName }) => {
            setEditAccountModal(null);
            setPasswordToast(`Updated all account details for ${fullName} (${username}).`);
            setTimeout(() => setPasswordToast(''), 4500);
            await Promise.all([
              loadUsers(),
              loadEnrollmentStaff(),
              loadFeeStaff(),
              loadWingsData(),
              loadCore(),
              activeTab === 'student-directory' ? loadDirStudents() : Promise.resolve(),
            ]);
          }}
        />
      )}

      {/* STUDENT DETAIL DRAWER */}
      {inspectStudent && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex justify-end">
          <div className="w-full max-w-2xl bg-white dark:bg-[#0F172A] h-full p-6 overflow-y-auto border-l border-slate-200 dark:border-slate-800 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <div className="font-mono text-xs text-[#1E3A8A] dark:text-amber-400">
                  {inspectStudent.schoolId} · {inspectStudent.admissionNumber || 'MVA Directory'}
                </div>
                <h3 className="text-lg font-bold">{inspectStudent.fullName}</h3>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const target = inspectStudent;
                    setInspectStudent(null);
                    setEditStudentModal(target);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:border-[#1E3A8A]"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Edit All</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = inspectStudent;
                    setInspectStudent(null);
                    setShiftStudentTargets([target]);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-300 dark:border-indigo-700 text-xs font-semibold text-indigo-700 dark:text-indigo-300"
                >
                  <ArrowRightLeft className="w-3.5 h-3.5" />
                  <span>Shift Class</span>
                </button>
                <button
                  type="button"
                  onClick={() => printStudentDossier(settings, inspectStudent)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:border-[#1E3A8A]"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Dossier</span>
                </button>
                <button
                  type="button"
                  onClick={() => printStudentIdCard(settings, inspectStudent)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:border-[#1E3A8A]"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print ID Card</span>
                </button>
                <button type="button" onClick={() => setInspectStudent(null)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <StudentDossierCards student={inspectStudent} classHistory={inspectHistory} compact />
          </div>
        </div>
      )}

      {/* EDIT CAMPUS WING MODAL */}
      {editWingModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-6 shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Landmark className="w-4 h-4 text-[#1E3A8A] dark:text-amber-400" />
                <h3 className="text-sm font-bold">Edit Campus Wing &amp; Wing Head</h3>
              </div>
              <button
                type="button"
                onClick={() => setEditWingModal(null)}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleUpdateWing} className="mt-4 space-y-3">
              {editWingErr && (
                <div className="rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                  {editWingErr}
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Building / Wing Name *</label>
                  <input
                    type="text"
                    required
                    value={editWingForm.name}
                    onChange={(e) => setEditWingForm({ ...editWingForm, name: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Grade Scope Label *</label>
                  <input
                    type="text"
                    required
                    value={editWingForm.gradeRangeLabel}
                    onChange={(e) => setEditWingForm({ ...editWingForm, gradeRangeLabel: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Min Grade</label>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    required
                    value={editWingForm.minGrade}
                    onChange={(e) => setEditWingForm({ ...editWingForm, minGrade: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Max Grade</label>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    required
                    value={editWingForm.maxGrade}
                    onChange={(e) => setEditWingForm({ ...editWingForm, maxGrade: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Gender Scope</label>
                  <select
                    value={editWingForm.genderScope}
                    onChange={(e) => setEditWingForm({ ...editWingForm, genderScope: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  >
                    <option value="Both">Both</option>
                    <option value="Boys">Boys</option>
                    <option value="Girls">Girls</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Head Designation</label>
                  <input
                    type="text"
                    value={editWingForm.headDesignation}
                    onChange={(e) => setEditWingForm({ ...editWingForm, headDesignation: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Assigned Wing Head Account</label>
                <select
                  value={editWingForm.headUserId}
                  onChange={(e) => setEditWingForm({ ...editWingForm, headUserId: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                >
                  <option value="">Unassigned</option>
                  {wingHeadsList.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.username} · {u.fullName}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditWingModal(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editWingSaving}
                  className="px-4 py-2 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold disabled:opacity-60"
                >
                  {editWingSaving ? 'Saving...' : 'Save Wing Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        busy={deletingItem}
        title={
          !confirmDelete
            ? 'Confirm Delete'
            : confirmDelete.kind === 'student'
            ? `Remove Student · ${confirmDelete.item.schoolId}`
            : confirmDelete.kind === 'students-bulk'
            ? `Delete ${confirmDelete.ids.length} Student Records`
            : confirmDelete.kind === 'students-delete-all'
            ? 'Delete All Students & Records'
            : confirmDelete.kind === 'user'
            ? `Remove Portal Account · ${confirmDelete.item.username}`
            : confirmDelete.kind === 'users-bulk'
            ? `Delete ${confirmDelete.ids.length} Portal Accounts`
            : confirmDelete.kind === 'class'
            ? `Delete Class · ${confirmDelete.item.name} - ${confirmDelete.item.section}`
            : confirmDelete.kind === 'classes-bulk'
            ? `Delete ${confirmDelete.ids.length} Classes`
            : confirmDelete.kind === 'subject'
            ? `Delete Subject · ${confirmDelete.item.name}`
            : confirmDelete.kind === 'subjects-bulk'
            ? `Delete ${confirmDelete.ids.length} Subjects`
            : confirmDelete.kind === 'allocation'
            ? `Remove Subject Allocation`
            : confirmDelete.kind === 'allocations-bulk'
            ? `Remove ${confirmDelete.ids.length} Allocations`
            : confirmDelete.kind === 'wing'
            ? `Delete Campus Wing · ${confirmDelete.item.name}`
            : confirmDelete.kind === 'fee'
            ? `Delete Fee Invoice`
            : `Delete ${confirmDelete.ids.length} Fee Invoices`
        }
        description={
          !confirmDelete
            ? ''
            : confirmDelete.kind === 'student'
            ? `Are you sure you want to remove ${confirmDelete.item.fullName} (${confirmDelete.item.schoolId}) from the school directory and revoke their student portal login? This cannot be undone.`
            : confirmDelete.kind === 'students-bulk'
            ? `Are you sure you want to permanently remove ${confirmDelete.ids.length} selected student(s) and their associated portal logins, fees, marks, and attendance?`
            : confirmDelete.kind === 'students-delete-all'
            ? 'Are you sure you want to permanently delete ALL students and all student-linked records (fees, marks, attendance, remarks, activities, and student portal logins)? Classes, teachers, and school settings will be preserved.'
            : confirmDelete.kind === 'user'
            ? `Are you sure you want to permanently remove account ${confirmDelete.item.username} (${confirmDelete.item.fullName || ''})?`
            : confirmDelete.kind === 'users-bulk'
            ? `Are you sure you want to permanently remove ${confirmDelete.ids.length} selected ${confirmDelete.label}?`
            : confirmDelete.kind === 'class'
            ? `Delete class ${confirmDelete.item.name} - ${confirmDelete.item.section}? (Classes with enrolled students cannot be deleted.)`
            : confirmDelete.kind === 'classes-bulk'
            ? `Delete ${confirmDelete.ids.length} selected class(es)? Any class with enrolled students will be safely skipped.`
            : confirmDelete.kind === 'subject'
            ? `Delete subject ${confirmDelete.item.name} (${confirmDelete.item.code}) along with its subject allocations and related syllabus entries?`
            : confirmDelete.kind === 'subjects-bulk'
            ? `Delete ${confirmDelete.ids.length} selected subject(s) and their related allocations?`
            : confirmDelete.kind === 'allocation'
            ? `Remove ${confirmDelete.item.teacherName}'s assignment for ${confirmDelete.item.subjectName} in ${confirmDelete.item.className}?`
            : confirmDelete.kind === 'allocations-bulk'
            ? `Remove ${confirmDelete.ids.length} selected subject-teacher allocation(s)?`
            : confirmDelete.kind === 'wing'
            ? `Delete campus wing "${confirmDelete.item.name}"? (Wings with assigned classes cannot be deleted until those classes are reassigned or removed.)`
            : confirmDelete.kind === 'fee'
            ? `Delete fee invoice "${confirmDelete.item.title}" for ${confirmDelete.item.studentName || confirmDelete.item.studentSchoolId}?`
            : `Are you sure you want to permanently delete ${confirmDelete.ids.length} selected fee invoice(s)?`
        }
        onCancel={() => {
          if (!deletingItem) setConfirmDelete(null);
        }}
        onConfirm={handleConfirmDelete}
      />
    </PortalLayout>
  );
};
