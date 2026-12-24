import React, { useEffect, useState } from 'react';
import {
  Activity,
  ArrowRightLeft,
  BookOpen,
  Building2,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  Copy,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  GraduationCap,
  KeyRound,
  Landmark,
  Megaphone,
  MessageSquare,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Shield,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import {
  printCredentialSlip,
  printStructuredReport,
  printStudentDossier,
  printStudentIdCard,
} from '../lib/printDocuments';
import {
  AuthUser,
  ClassItem,
  ClassSubjectAllocation,
  SchoolSettings,
  StudentClassHistoryItem,
  StudentRecord,
  SubjectItem,
  WingItem,
} from '../types';
import { BulkActionBar } from './BulkActionBar';
import { ConfirmDialog } from './ConfirmDialog';
import { MvaCampusGuideView } from './MvaCampusGuideView';
import { NavTab, PortalLayout } from './PortalLayout';
import {
  ExamTimetableView,
  GalleryView,
  HomeworkAndNotesView,
  MessagesView,
  NoticeBoardView,
  SchoolCalendarView,
  TimetableView,
} from './SharedCampusViews';
import { StudentDossierCards } from './StudentDossierCards';
import { ShiftClassModal, StudentEditModal } from './StudentEditAndShiftModals';

interface WingHeadPortalProps {
  user: AuthUser;
  settings: SchoolSettings | null;
  onLogout: () => void;
  darkMode: boolean;
  onToggleDark: () => void;
  externalTabRequest?: { tab: string; searchTerm?: string; nonce: number } | null;
}

type WingDeleteTarget =
  | { kind: 'class'; item: ClassItem }
  | { kind: 'classes-bulk'; ids: number[] }
  | { kind: 'allocation'; item: ClassSubjectAllocation }
  | { kind: 'allocations-bulk'; ids: number[] }
  | { kind: 'teacher'; item: any }
  | { kind: 'student'; item: StudentRecord }
  | { kind: 'students-bulk'; ids: number[] };

export const WingHeadPortal: React.FC<WingHeadPortalProps> = ({
  user,
  settings,
  onLogout,
  darkMode,
  onToggleDark,
  externalTabRequest,
}) => {
  const [activeTab, setActiveTab] = useState('classes');
  const [wing, setWing] = useState<WingItem | null>(null);
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [teachers, setTeachers] = useState<any[]>([]);
  const [wingTeachers, setWingTeachers] = useState<any[]>([]);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [allocations, setAllocations] = useState<ClassSubjectAllocation[]>([]);
  const [stats, setStats] = useState({
    totalClasses: 0,
    assignedHomerooms: 0,
    unassignedHomerooms: 0,
    totalStudents: 0,
    totalAllocations: 0,
    totalWingTeachers: 0,
  });
  const [loadingOverview, setLoadingOverview] = useState(true);

  const [classSearch, setClassSearch] = useState('');
  const [classForm, setClassForm] = useState({
    name: '',
    section: '',
    roomNumber: '',
    classTeacherId: '',
  });
  const [classFormErr, setClassFormErr] = useState('');
  const [savingClass, setSavingClass] = useState(false);

  const [editClassModal, setEditClassModal] = useState<{
    id: number;
    name: string;
    section: string;
    roomNumber: string;
    classTeacherId: string;
  } | null>(null);
  const [editClassErr, setEditClassErr] = useState('');
  const [updatingClass, setUpdatingClass] = useState(false);

  const [teacherForm, setTeacherForm] = useState({
    username: '',
    fullName: '',
    phone: '+91 ',
    email: '',
    designation: 'Faculty Teacher',
    department: '',
    qualification: '',
    assignedClassId: '',
    password: '',
    requirePasswordChange: false,
  });
  const [teacherFormShowPass, setTeacherFormShowPass] = useState(false);
  const [teacherFormErr, setTeacherFormErr] = useState('');
  const [addingTeacher, setAddingTeacher] = useState(false);
  const [showAddTeacherPanel, setShowAddTeacherPanel] = useState(false);

  const [teacherSearch, setTeacherSearch] = useState('');
  const [teacherLoginFilter, setTeacherLoginFilter] = useState<'ALL' | 'ACTIVE' | 'UNASSIGNED' | 'DISABLED'>('ALL');
  const [issuedTeacherCard, setIssuedTeacherCard] = useState<{
    fullName: string;
    username: string;
    password: string;
    designation: string;
    homeroom?: string | null;
  } | null>(null);
  const [copiedTeacherCred, setCopiedTeacherCred] = useState(false);

  const [editTeacherModal, setEditTeacherModal] = useState<{
    id: number;
    username: string;
    fullName: string;
    phone: string;
    email: string;
    designation: string;
    department: string;
    qualification: string;
    joiningDate: string;
    address: string;
    notes: string;
    assignedClassId: string;
    status: 'ACTIVE' | 'DISABLED';
    newPassword: string;
    mustChangePassword: boolean;
  } | null>(null);
  const [editTeacherErr, setEditTeacherErr] = useState('');
  const [updatingTeacher, setUpdatingTeacher] = useState(false);
  const [editTeacherShowPass, setEditTeacherShowPass] = useState(false);

  const [credentialModal, setCredentialModal] = useState<{
    teacherId: number;
    fullName: string;
    designation: string;
    homeroom: string | null;
    hasPassword: boolean;
    username: string;
    password: string;
    requirePasswordChange: boolean;
  } | null>(null);
  const [credErr, setCredErr] = useState('');
  const [savingCred, setSavingCred] = useState(false);
  const [credShowPass, setCredShowPass] = useState(false);

  const [allocForm, setAllocForm] = useState({
    classId: '',
    subjectId: '',
    teacherId: '',
  });
  const [allocErr, setAllocErr] = useState('');
  const [savingAlloc, setSavingAlloc] = useState(false);

  const [selectedClassIds, setSelectedClassIds] = useState<number[]>([]);
  const [selectedAllocIds, setSelectedAllocIds] = useState<number[]>([]);
  const [confirmDelete, setConfirmDelete] = useState<WingDeleteTarget | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Wing-scoped students tab
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [stuTotal, setStuTotal] = useState(0);
  const [stuPage, setStuPage] = useState(1);
  const [stuTotalPages, setStuTotalPages] = useState(1);
  const [stuSearch, setStuSearch] = useState('');
  const [stuClassFilter, setStuClassFilter] = useState('');
  const [stuLoading, setStuLoading] = useState(false);
  const [selectedStudentIds, setSelectedStudentIds] = useState<number[]>([]);
  const [editStudentModal, setEditStudentModal] = useState<StudentRecord | null>(null);
  const [shiftStudentTargets, setShiftStudentTargets] = useState<StudentRecord[]>([]);
  const [inspectStudent, setInspectStudent] = useState<StudentRecord | null>(null);
  const [inspectHistory, setInspectHistory] = useState<StudentClassHistoryItem[]>([]);

  const [toast, setToast] = useState('');
  const [errorBanner, setErrorBanner] = useState('');

  // Edit Wing Profile Modal
  const [editWingModal, setEditWingModal] = useState<{
    name: string;
    gradeRangeLabel: string;
    minGrade: string;
    maxGrade: string;
    genderScope: 'Both' | 'Boys' | 'Girls';
    headDesignation: string;
  } | null>(null);
  const [savingWing, setSavingWing] = useState(false);
  const [editWingErr, setEditWingErr] = useState('');

  // Edit Subject Allocation Modal
  const [editAllocModal, setEditAllocModal] = useState<{
    id: number;
    classId: string;
    subjectId: string;
    teacherId: string;
  } | null>(null);
  const [savingEditAlloc, setSavingEditAlloc] = useState(false);
  const [editAllocErr, setEditAllocErr] = useState('');

  // Add Student Modal & CSV Import & Student Login Password Modal
  const [addStudentModal, setAddStudentModal] = useState<{
    schoolId: string;
    admissionNumber: string;
    fullName: string;
    classId: string;
    rollNumber: string;
    gender: string;
    dob: string;
    fatherName: string;
    motherName: string;
    guardianPhone: string;
    guardianEmail: string;
    address: string;
    studentMode: string;
    portalPassword: string;
  } | null>(null);
  const [savingNewStudent, setSavingNewStudent] = useState(false);
  const [addStudentErr, setAddStudentErr] = useState('');
  const [addStudentShowPass, setAddStudentShowPass] = useState(false);
  const [issuedStudentCred, setIssuedStudentCred] = useState<{
    fullName: string;
    schoolId: string;
    password: string;
    className: string;
  } | null>(null);

  const [csvModalOpen, setCsvModalOpen] = useState(false);
  const [csvText, setCsvText] = useState('fullName,classId,guardianPhone,gender,fatherName,motherName\n');
  const [csvDefaultClassId, setCsvDefaultClassId] = useState('');
  const [importingCsv, setImportingCsv] = useState(false);
  const [csvErr, setCsvErr] = useState('');

  const [studentPassModal, setStudentPassModal] = useState<{
    student: StudentRecord;
    password: string;
    requirePasswordChange: boolean;
  } | null>(null);
  const [studentPassShow, setStudentPassShow] = useState(false);
  const [savingStudentPass, setSavingStudentPass] = useState(false);
  const [studentPassErr, setStudentPassErr] = useState('');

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

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4200);
  };

  useEffect(() => {
    if (externalTabRequest) {
      const mapped =
        externalTabRequest.tab === 'student-directory' ||
        externalTabRequest.tab === 'parents' ||
        externalTabRequest.tab === 'parent-links'
          ? 'students'
          : externalTabRequest.tab;
      setActiveTab(mapped);
      if (externalTabRequest.searchTerm) {
        setStuSearch(externalTabRequest.searchTerm);
        setStuPage(1);
      }
    }
  }, [externalTabRequest]);

  const fetchNextTeacherId = async () => {
    try {
      const res = await apiFetch('/api/wing-head/teachers/next-id');
      if (res.ok) {
        const d = await res.json();
        if (d.teacherId) setTeacherForm((f) => ({ ...f, username: d.teacherId }));
      }
    } catch {
      // ignore
    }
  };

  const loadWingOverview = async () => {
    setLoadingOverview(true);
    try {
      const res = await apiFetch('/api/wing-head/overview');
      if (res.ok) {
        const d = await res.json();
        setWing(d.wing || null);
        setClasses(d.classes || []);
        const allTeachers = d.teachers || [];
        setTeachers(allTeachers);
        if (Array.isArray(d.wingTeachers)) {
          setWingTeachers(d.wingTeachers);
        } else {
          const wid = d.wing?.id;
          const allocTeacherIds = new Set((d.allocations || []).map((a: any) => a.teacherId));
          setWingTeachers(
            allTeachers.filter(
              (t: any) =>
                (wid && (Number(t.wingId) === Number(wid) || Number(t.assignedClassWingId) === Number(wid))) ||
                allocTeacherIds.has(t.id)
            )
          );
        }
        setSubjects(d.subjects || []);
        setAllocations(d.allocations || []);
        if (d.stats) {
          setStats({
            totalClasses: d.stats.totalClasses || 0,
            assignedHomerooms: d.stats.assignedHomerooms || 0,
            unassignedHomerooms: d.stats.unassignedHomerooms || 0,
            totalStudents: d.stats.totalStudents || 0,
            totalAllocations: d.stats.totalAllocations || 0,
            totalWingTeachers: d.stats.totalWingTeachers ?? (Array.isArray(d.wingTeachers) ? d.wingTeachers.length : 0),
          });
        }
        setSelectedClassIds([]);
        setSelectedAllocIds([]);
      } else {
        const err = await res.json().catch(() => ({}));
        setErrorBanner(err.error || 'Could not load Wing workspace.');
      }
    } finally {
      setLoadingOverview(false);
    }
  };

  useEffect(() => {
    loadWingOverview();
    fetchNextTeacherId();
  }, []);

  const loadWingStudents = async () => {
    setStuLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(stuPage),
        limit: '25',
        search: stuSearch,
        classId: stuClassFilter,
        sort: 'asc',
      });
      const res = await apiFetch(`/api/admin/students?${qs.toString()}`);
      if (res.ok) {
        const d = await res.json();
        setStudents(d.students || []);
        setStuTotal(d.total || 0);
        setStuTotalPages(d.totalPages || 1);
      }
    } finally {
      setStuLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'students') {
      loadWingStudents();
    }
  }, [activeTab, stuPage, stuSearch, stuClassFilter]);

  const handleCreateClass = async (e: React.FormEvent) => {
    e.preventDefault();
    setClassFormErr('');
    setSavingClass(true);
    try {
      const res = await apiFetch('/api/admin/classes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(classForm),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setClassFormErr(d.error || 'Could not create class.');
        return;
      }
      showToast(`Created ${classForm.name.trim()} - ${classForm.section.trim()} in ${wing?.name || 'your Wing'}.`);
      setClassForm({ name: '', section: '', roomNumber: '', classTeacherId: '' });
      await loadWingOverview();
    } finally {
      setSavingClass(false);
    }
  };

  const handleUpdateClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editClassModal) return;
    setEditClassErr('');
    setUpdatingClass(true);
    try {
      const res = await apiFetch(`/api/admin/classes/${editClassModal.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: editClassModal.name,
          section: editClassModal.section,
          roomNumber: editClassModal.roomNumber,
          classTeacherId: editClassModal.classTeacherId || null,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setEditClassErr(d.error || 'Could not update class.');
        return;
      }
      showToast(`Updated ${editClassModal.name.trim()} - ${editClassModal.section.trim()} & homeroom teacher.`);
      setEditClassModal(null);
      await loadWingOverview();
    } finally {
      setUpdatingClass(false);
    }
  };

  const generateTempTeacherPassword = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789@#';
    let pass = 'Mva@';
    for (let i = 0; i < 6; i++) {
      pass += chars[Math.floor(Math.random() * chars.length)];
    }
    return pass;
  };

  const handleRegisterTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    setTeacherFormErr('');
    if (teacherForm.password.trim().length > 0 && teacherForm.password.trim().length < 4) {
      setTeacherFormErr('Password must be at least 4 characters (or leave blank to assign later).');
      return;
    }
    setAddingTeacher(true);
    try {
      const res = await apiFetch('/api/wing-head/teachers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(teacherForm),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setTeacherFormErr(d.error || 'Could not add teacher.');
        return;
      }
      const assignedCls = classes.find((c) => String(c.id) === teacherForm.assignedClassId);
      if (teacherForm.password.trim().length >= 4) {
        setIssuedTeacherCard({
          fullName: teacherForm.fullName.trim(),
          username: teacherForm.username.trim(),
          password: teacherForm.password.trim(),
          designation: teacherForm.designation.trim() || 'Faculty Teacher',
          homeroom: assignedCls ? `${assignedCls.name} - ${assignedCls.section}` : null,
        });
        setCopiedTeacherCred(false);
        showToast(`Registered ${teacherForm.fullName.trim()} (${teacherForm.username.trim()}) with active login credentials.`);
      } else {
        showToast(`Registered ${teacherForm.fullName.trim()} (${teacherForm.username.trim()}). You can assign a login password anytime in Wing Teachers.`);
      }
      setTeacherForm({
        username: '',
        fullName: '',
        phone: '+91 ',
        email: '',
        designation: 'Faculty Teacher',
        department: '',
        qualification: '',
        assignedClassId: '',
        password: '',
        requirePasswordChange: false,
      });
      setShowAddTeacherPanel(false);
      await Promise.all([loadWingOverview(), fetchNextTeacherId()]);
    } finally {
      setAddingTeacher(false);
    }
  };

  const handleUpdateTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTeacherModal) return;
    setEditTeacherErr('');
    if (editTeacherModal.newPassword.trim().length > 0 && editTeacherModal.newPassword.trim().length < 4) {
      setEditTeacherErr('New password must be at least 4 characters long (or leave blank to keep current password).');
      return;
    }
    setUpdatingTeacher(true);
    try {
      const res = await apiFetch(`/api/wing-head/teachers/${editTeacherModal.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: editTeacherModal.username,
          fullName: editTeacherModal.fullName,
          phone: editTeacherModal.phone,
          email: editTeacherModal.email,
          designation: editTeacherModal.designation,
          department: editTeacherModal.department,
          qualification: editTeacherModal.qualification,
          joiningDate: editTeacherModal.joiningDate,
          address: editTeacherModal.address,
          notes: editTeacherModal.notes,
          assignedClassId: editTeacherModal.assignedClassId || null,
          status: editTeacherModal.status,
          newPassword: editTeacherModal.newPassword.trim() || undefined,
          mustChangePassword: editTeacherModal.mustChangePassword,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setEditTeacherErr(d.error || 'Could not update teacher details.');
        return;
      }
      const clsObj = classes.find((c) => String(c.id) === editTeacherModal.assignedClassId);
      if (editTeacherModal.newPassword.trim().length >= 4) {
        setIssuedTeacherCard({
          fullName: editTeacherModal.fullName.trim(),
          username: editTeacherModal.username.trim(),
          password: editTeacherModal.newPassword.trim(),
          designation: editTeacherModal.designation.trim() || 'Faculty Teacher',
          homeroom: clsObj ? `${clsObj.name} - ${clsObj.section}` : null,
        });
        setCopiedTeacherCred(false);
      }
      showToast(`Saved updated profile details for ${editTeacherModal.fullName.trim()} (${editTeacherModal.username.trim()}).`);
      setEditTeacherModal(null);
      await loadWingOverview();
    } finally {
      setUpdatingTeacher(false);
    }
  };

  const handleSaveTeacherCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!credentialModal) return;
    setCredErr('');
    if (!credentialModal.username.trim()) {
      setCredErr('Teacher Login Username / School ID is required.');
      return;
    }
    const cleanPass = credentialModal.password.trim();
    if (!credentialModal.hasPassword && cleanPass.length < 4) {
      setCredErr('Enter a password of at least 4 characters to activate login.');
      return;
    }
    if (cleanPass.length > 0 && cleanPass.length < 4) {
      setCredErr('Password must be at least 4 characters long.');
      return;
    }
    setSavingCred(true);
    try {
      const res = await apiFetch(`/api/wing-head/teachers/${credentialModal.teacherId}/credentials`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: credentialModal.username.trim(),
          password: cleanPass || undefined,
          requirePasswordChange: credentialModal.requirePasswordChange,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setCredErr(d.error || 'Could not assign teacher login credentials.');
        return;
      }
      if (cleanPass.length >= 4) {
        setIssuedTeacherCard({
          fullName: credentialModal.fullName,
          username: credentialModal.username.trim(),
          password: cleanPass,
          designation: credentialModal.designation || 'Faculty Teacher',
          homeroom: credentialModal.homeroom,
        });
        setCopiedTeacherCred(false);
      }
      showToast(`Updated login credentials for ${credentialModal.fullName} (${credentialModal.username.trim()}).`);
      setCredentialModal(null);
      await loadWingOverview();
    } finally {
      setSavingCred(false);
    }
  };

  const handleToggleTeacherStatus = async (teacher: any) => {
    const nextStatus = teacher.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE';
    const res = await apiFetch(`/api/wing-head/teachers/${teacher.id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: nextStatus }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErrorBanner(d.error || 'Could not change teacher status.');
      return;
    }
    showToast(`${teacher.fullName} (${teacher.username}) is now ${nextStatus === 'ACTIVE' ? 'Active' : 'Disabled'}.`);
    await loadWingOverview();
  };

  const handleSaveWingProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editWingModal) return;
    setEditWingErr('');
    setSavingWing(true);
    try {
      const res = await apiFetch('/api/wing-head/wing', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: editWingModal.name.trim(),
          gradeRangeLabel: editWingModal.gradeRangeLabel.trim(),
          minGrade: Number(editWingModal.minGrade) || 1,
          maxGrade: Number(editWingModal.maxGrade) || 12,
          genderScope: editWingModal.genderScope,
          headDesignation: editWingModal.headDesignation.trim() || 'Wing Head',
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setEditWingErr(d.error || 'Could not update wing profile.');
        return;
      }
      showToast(`Updated Wing profile for ${editWingModal.name.trim()}.`);
      setEditWingModal(null);
      await loadWingOverview();
    } finally {
      setSavingWing(false);
    }
  };

  const handleSaveAllocation = async (e: React.FormEvent) => {
    e.preventDefault();
    setAllocErr('');
    if (!allocForm.classId || !allocForm.subjectId || !allocForm.teacherId) {
      setAllocErr('Select a Class, Subject, and Teacher.');
      return;
    }
    setSavingAlloc(true);
    try {
      const res = await apiFetch('/api/admin/class-subjects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(allocForm),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAllocErr(d.error || 'Could not save subject allocation.');
        return;
      }
      showToast('Subject teacher allocation saved.');
      setAllocForm({ classId: '', subjectId: '', teacherId: '' });
      await loadWingOverview();
    } finally {
      setSavingAlloc(false);
    }
  };

  const handleUpdateAllocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editAllocModal) return;
    setEditAllocErr('');
    if (!editAllocModal.classId || !editAllocModal.subjectId || !editAllocModal.teacherId) {
      setEditAllocErr('Select a Class, Subject, and Teacher.');
      return;
    }
    setSavingEditAlloc(true);
    try {
      const res = await apiFetch(`/api/admin/class-subjects/${editAllocModal.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          classId: Number(editAllocModal.classId),
          subjectId: Number(editAllocModal.subjectId),
          teacherId: Number(editAllocModal.teacherId),
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setEditAllocErr(d.error || 'Could not update allocation.');
        return;
      }
      showToast('Updated subject teacher allocation.');
      setEditAllocModal(null);
      await loadWingOverview();
    } finally {
      setSavingEditAlloc(false);
    }
  };

  const fetchNextStudentIdForClass = async (targetClassId: string) => {
    if (!targetClassId) return null;
    try {
      const res = await apiFetch(`/api/admin/students/next-id?classId=${targetClassId}`);
      if (res.ok) {
        return await res.json();
      }
    } catch {
      // ignore
    }
    return null;
  };

  const openAddStudentModal = async () => {
    const defaultCls = stuClassFilter || (classes[0] ? String(classes[0].id) : '');
    setAddStudentErr('');
    setAddStudentShowPass(false);
    const nextMeta = await fetchNextStudentIdForClass(defaultCls);
    setAddStudentModal({
      schoolId: nextMeta?.schoolId || '',
      admissionNumber: nextMeta?.admissionNumber || '',
      fullName: '',
      classId: defaultCls,
      rollNumber: String(nextMeta?.rollNumber || 1),
      gender: 'Male',
      dob: '2012-05-15',
      fatherName: '',
      motherName: '',
      guardianPhone: '+91 ',
      guardianEmail: '',
      address: 'Burhanpur, MP',
      studentMode: 'Day Scholar',
      portalPassword: '',
    });
  };

  const handleCreateStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addStudentModal) return;
    setAddStudentErr('');
    if (addStudentModal.portalPassword.trim() && addStudentModal.portalPassword.trim().length < 3) {
      setAddStudentErr('Portal password must be at least 3 characters (or leave blank).');
      return;
    }
    setSavingNewStudent(true);
    try {
      const res = await apiFetch('/api/admin/students', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...addStudentModal,
          classId: Number(addStudentModal.classId),
          rollNumber: Number(addStudentModal.rollNumber) || 1,
          portalPassword: addStudentModal.portalPassword.trim() || undefined,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAddStudentErr(d.error || 'Could not enroll student in wing.');
        return;
      }
      const clsObj = classes.find((c) => String(c.id) === addStudentModal.classId);
      const clsName = clsObj ? `${clsObj.name} - ${clsObj.section}` : wing?.name || 'Wing Class';
      if (addStudentModal.portalPassword.trim().length >= 3) {
        setIssuedStudentCred({
          fullName: addStudentModal.fullName.trim(),
          schoolId: addStudentModal.schoolId.trim(),
          password: addStudentModal.portalPassword.trim(),
          className: clsName,
        });
      }
      showToast(`Enrolled ${addStudentModal.fullName.trim()} (${addStudentModal.schoolId.trim()}) into ${clsName}.`);
      setAddStudentModal(null);
      await Promise.all([loadWingStudents(), loadWingOverview()]);
    } finally {
      setSavingNewStudent(false);
    }
  };

  const handleImportCsv = async (e: React.FormEvent) => {
    e.preventDefault();
    setCsvErr('');
    setImportingCsv(true);
    try {
      const res = await apiFetch('/api/admin/students/bulk-csv', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          csvText,
          defaultClassId: Number(csvDefaultClassId || stuClassFilter || classes[0]?.id || 0),
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setCsvErr(d.error || 'Could not import CSV students.');
        return;
      }
      showToast(`Imported ${d.createdCount ?? d.inserted ?? 0} student(s) into ${wing?.name || 'wing'}.`);
      setCsvModalOpen(false);
      await Promise.all([loadWingStudents(), loadWingOverview()]);
    } finally {
      setImportingCsv(false);
    }
  };

  const handleToggleStudentLoginStatus = async (st: StudentRecord) => {
    const nextStatus = st.portalAccountStatus === 'DISABLED' ? 'ACTIVE' : 'DISABLED';
    const res = await apiFetch(`/api/admin/students/${st.id}/login-status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: nextStatus }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErrorBanner(d.error || 'Could not update student login status.');
      return;
    }
    showToast(`${st.fullName} (${st.schoolId}) portal login is now ${nextStatus}.`);
    await loadWingStudents();
  };

  const handleSaveStudentPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentPassModal) return;
    setStudentPassErr('');
    const pwd = studentPassModal.password.trim();
    if (pwd.length < 3) {
      setStudentPassErr('Password must be at least 3 characters long.');
      return;
    }
    setSavingStudentPass(true);
    try {
      const res = await apiFetch(`/api/admin/students/${studentPassModal.student.id}/password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          password: pwd,
          requirePasswordChange: studentPassModal.requirePasswordChange,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStudentPassErr(d.error || 'Could not set student login password.');
        return;
      }
      setIssuedStudentCred({
        fullName: studentPassModal.student.fullName,
        schoolId: studentPassModal.student.schoolId,
        password: pwd,
        className: studentPassModal.student.className || '',
      });
      showToast(`Updated portal login password for ${studentPassModal.student.fullName}.`);
      setStudentPassModal(null);
      await loadWingStudents();
    } finally {
      setSavingStudentPass(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete) return;
    setDeleting(true);
    setErrorBanner('');
    try {
      if (confirmDelete.kind === 'class') {
        const res = await apiFetch(`/api/admin/classes/${confirmDelete.item.id}`, { method: 'DELETE' });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) {
          setErrorBanner(d.error || 'Could not delete class.');
          setConfirmDelete(null);
          return;
        }
        showToast(`Deleted class ${confirmDelete.item.name} - ${confirmDelete.item.section}.`);
        setConfirmDelete(null);
        await loadWingOverview();
      } else if (confirmDelete.kind === 'classes-bulk') {
        const res = await apiFetch('/api/admin/classes/bulk-delete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ids: confirmDelete.ids }),
        });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) {
          setErrorBanner(d.error || 'Could not bulk delete classes.');
          setConfirmDelete(null);
          return;
        }
        showToast(`Deleted ${d.deletedCount ?? 0} empty class section(s).`);
        setConfirmDelete(null);
        await loadWingOverview();
      } else if (confirmDelete.kind === 'allocation') {
        const res = await apiFetch(`/api/admin/class-subjects/${confirmDelete.item.id}`, { method: 'DELETE' });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) {
          setErrorBanner(d.error || 'Could not remove allocation.');
          setConfirmDelete(null);
          return;
        }
        showToast('Removed subject teacher allocation.');
        setConfirmDelete(null);
        await loadWingOverview();
      } else if (confirmDelete.kind === 'allocations-bulk') {
        const res = await apiFetch('/api/admin/class-subjects/bulk-delete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ids: confirmDelete.ids }),
        });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) {
          setErrorBanner(d.error || 'Could not remove allocations.');
          setConfirmDelete(null);
          return;
        }
        showToast(`Removed ${d.deletedCount ?? confirmDelete.ids.length} subject allocation(s).`);
        setConfirmDelete(null);
        await loadWingOverview();
      } else if (confirmDelete.kind === 'teacher') {
        const res = await apiFetch(`/api/wing-head/teachers/${confirmDelete.item.id}`, { method: 'DELETE' });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) {
          setErrorBanner(d.error || 'Could not remove teacher from wing.');
          setConfirmDelete(null);
          return;
        }
        showToast(`Removed ${confirmDelete.item.fullName} from ${wing?.name || 'Wing'}.`);
        setConfirmDelete(null);
        await loadWingOverview();
      } else if (confirmDelete.kind === 'student') {
        const res = await apiFetch(`/api/admin/students/${confirmDelete.item.id}`, { method: 'DELETE' });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) {
          setErrorBanner(d.error || 'Could not delete student.');
          setConfirmDelete(null);
          return;
        }
        setSelectedStudentIds((prev) => prev.filter((id) => id !== confirmDelete.item.id));
        showToast(`Removed student ${confirmDelete.item.fullName} (${confirmDelete.item.schoolId}).`);
        setConfirmDelete(null);
        await Promise.all([loadWingStudents(), loadWingOverview()]);
      } else if (confirmDelete.kind === 'students-bulk') {
        const res = await apiFetch('/api/admin/students/bulk-delete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ids: confirmDelete.ids }),
        });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) {
          setErrorBanner(d.error || 'Could not delete selected students.');
          setConfirmDelete(null);
          return;
        }
        setSelectedStudentIds([]);
        showToast(`Removed ${d.deletedCount ?? confirmDelete.ids.length} wing student(s).`);
        setConfirmDelete(null);
        await Promise.all([loadWingStudents(), loadWingOverview()]);
      }
    } finally {
      setDeleting(false);
    }
  };

  const filteredClasses = classes.filter((c) => {
    if (!classSearch.trim()) return true;
    const q = classSearch.trim().toLowerCase();
    return (
      `${c.name} - ${c.section}`.toLowerCase().includes(q) ||
      (c.roomNumber || '').toLowerCase().includes(q) ||
      (c.classTeacherName || '').toLowerCase().includes(q) ||
      (c.classTeacherSchoolId || '').toLowerCase().includes(q)
    );
  });

  const filteredWingTeachers = wingTeachers.filter((t) => {
    if (teacherLoginFilter === 'ACTIVE' && !(t.hasPassword && t.status === 'ACTIVE')) return false;
    if (teacherLoginFilter === 'UNASSIGNED' && (t.hasPassword || t.status === 'DISABLED')) return false;
    if (teacherLoginFilter === 'DISABLED' && t.status !== 'DISABLED') return false;
    if (!teacherSearch.trim()) return true;
    const q = teacherSearch.trim().toLowerCase();
    return (
      (t.username || '').toLowerCase().includes(q) ||
      (t.fullName || '').toLowerCase().includes(q) ||
      (t.phone || '').toLowerCase().includes(q) ||
      (t.email || '').toLowerCase().includes(q) ||
      (t.designation || '').toLowerCase().includes(q) ||
      (t.department || '').toLowerCase().includes(q) ||
      (t.assignedClassName || '').toLowerCase().includes(q)
    );
  });

  const toggleId = (id: number, setter: React.Dispatch<React.SetStateAction<number[]>>) => {
    setter((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handlePrintWingReport = () => {
    printStructuredReport(settings, {
      title: `${wing?.name || user.wingName || 'Campus Wing'} — Academic & Homeroom Directory`,
      badge: wing?.gradeRangeLabel || user.wingGradeRange || 'WING DIRECTORY',
      subtitle: `Head: ${wing?.headName || user.fullName} (${wing?.headDesignation || user.designation || 'Wing Head'}) · ${classes.length} Classes · ${stats.totalStudents} Students`,
      summaryFields: [
        ['Building / Wing', wing?.name || user.wingName || '—'],
        ['Grade Scope', `${wing?.gradeRangeLabel || user.wingGradeRange || '—'} (${wing?.genderScope || 'Both'})`],
        ['Wing Head', `${wing?.headName || user.fullName} · ${wing?.headDesignation || user.designation || 'Wing Head'}`],
        ['Classes / Sections', String(stats.totalClasses)],
        ['Homerooms Assigned', `${stats.assignedHomerooms} / ${stats.totalClasses}`],
        ['Enrolled Students', String(stats.totalStudents)],
      ],
      tables: [
        {
          heading: 'Wing Class Names & Homeroom Teachers',
          columns: [
            { label: 'Class & Section' },
            { label: 'Room' },
            { label: 'Homeroom Teacher' },
            { label: 'Teacher ID' },
            { label: 'Students', align: 'right' },
          ],
          rows: classes.map((c) => [
            `${c.name} - ${c.section}`,
            c.roomNumber,
            c.classTeacherName || 'Unassigned',
            c.classTeacherSchoolId || '—',
            String(c.studentCount || 0),
          ]),
        },
        {
          heading: 'Wing Subject Teacher Allocations',
          columns: [
            { label: 'Class' },
            { label: 'Subject' },
            { label: 'Assigned Teacher' },
          ],
          rows: allocations.map((a) => [
            a.className,
            `${a.subjectName} (${a.subjectCode})`,
            `${a.teacherName} (${a.teacherSchoolId})`,
          ]),
        },
      ],
    });
  };

  const tabs: NavTab[] = [
    { id: 'overview', label: 'Wing Overview', icon: <Activity className="w-4 h-4" /> },
    { id: 'classes', label: 'Classes & Homeroom', icon: <Building2 className="w-4 h-4" /> },
    { id: 'teachers', label: 'Wing Teachers', icon: <UserCheck className="w-4 h-4" /> },
    { id: 'students', label: 'Wing Students', icon: <Users className="w-4 h-4" /> },
    { id: 'homework', label: 'Homework & Tasks', icon: <BookOpen className="w-4 h-4" /> },
    { id: 'notes', label: 'Notes Library', icon: <FileText className="w-4 h-4" /> },
    { id: 'exams', label: 'Exam Timetable', icon: <ClipboardList className="w-4 h-4" /> },
    { id: 'messages', label: 'Messages', icon: <MessageSquare className="w-4 h-4" /> },
    { id: 'notices', label: 'Notice Board', icon: <Megaphone className="w-4 h-4" /> },
    { id: 'timetable', label: 'Timetable', icon: <Clock className="w-4 h-4" /> },
    { id: 'calendar', label: 'School Calendar', icon: <Calendar className="w-4 h-4" /> },
    { id: 'gallery', label: 'Campus Gallery', icon: <BookOpen className="w-4 h-4" /> },
    { id: 'mva-campus', label: 'MVA Campus Guide', icon: <Landmark className="w-4 h-4" /> },
  ];

  const wingTitle = wing?.name || user.wingName || 'Assigned Wing';
  const wingScope = wing?.gradeRangeLabel || user.wingGradeRange || 'Campus Block';
  const headDesignation = wing?.headDesignation || user.designation || 'Wing Head';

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
          setActiveTab('students');
          setStuSearch(payload.schoolId);
          setStuPage(1);
        } else if (type === 'teacher') {
          setActiveTab('teachers');
          setTeacherSearch(payload.username || payload.fullName || '');
        } else if (type === 'notice') {
          setActiveTab('notices');
        }
      }}
    >
      {/* Persistent Wing Identity Banner */}
      <div className="mb-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 flex items-center justify-center shrink-0">
            <Building2 className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#1E3A8A] dark:text-amber-400">
              <span>{wingScope}</span>
              {wing?.genderScope && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{wing.genderScope === 'Both' ? 'Boys & Girls' : `${wing.genderScope} Wing`}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>{headDesignation}</span>
            </div>
            <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white mt-0.5">
              {wingTitle} · {user.fullName}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Dedicated Wing Head control for entering class names, assigning homeroom teachers, and managing subject allocations in {wingTitle}.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0 self-start md:self-auto">
          <button
            type="button"
            onClick={() => {
              setEditWingErr('');
              setEditWingModal({
                name: wing?.name || user.wingName || '',
                gradeRangeLabel: wing?.gradeRangeLabel || user.wingGradeRange || '',
                minGrade: String(wing?.minGrade ?? 1),
                maxGrade: String(wing?.maxGrade ?? 12),
                genderScope: (wing?.genderScope as 'Both' | 'Boys' | 'Girls') || 'Both',
                headDesignation: wing?.headDesignation || user.designation || 'Wing Head',
              });
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>Edit Wing Profile</span>
          </button>
          <button
            type="button"
            onClick={handlePrintWingReport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-semibold hover:border-[#1E3A8A]"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Wing Directory</span>
          </button>
        </div>
      </div>

      {toast && (
        <div className="mb-4 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
          {toast}
        </div>
      )}
      {errorBanner && (
        <div className="mb-4 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-2.5 text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2">
          <span>{errorBanner}</span>
          <button type="button" onClick={() => setErrorBanner('')} className="p-0.5 rounded hover:bg-rose-100 dark:hover:bg-rose-900/40">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4">
              <div className="text-xs text-slate-500">Classes in {wingTitle}</div>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#1E3A8A] dark:text-amber-400">
                {stats.totalClasses}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">{wingScope}</div>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4">
              <div className="text-xs text-slate-500">Homeroom Teachers Assigned</div>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                {stats.assignedHomerooms} / {stats.totalClasses}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                {stats.unassignedHomerooms === 0
                  ? 'All sections have a homeroom teacher'
                  : `${stats.unassignedHomerooms} section(s) need a homeroom teacher`}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4">
              <div className="text-xs text-slate-500">Enrolled Students</div>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {stats.totalStudents.toLocaleString()}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">Across {wingTitle}</div>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4">
              <div className="text-xs text-slate-500">Subject Allocations</div>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {stats.totalAllocations}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">Faculty-subject pairings</div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold">{wingTitle} · Class &amp; Homeroom Snapshot</h2>
              <div className="flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => setActiveTab('teachers')}
                  className="text-xs font-semibold text-[#1E3A8A] dark:text-amber-400 hover:underline"
                >
                  Wing Teachers ({wingTeachers.length}) →
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('classes')}
                  className="text-xs font-semibold text-[#1E3A8A] dark:text-amber-400 hover:underline"
                >
                  Manage Classes &amp; Allocations →
                </button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <tr>
                    <th className="py-2 pr-3 font-semibold">Class &amp; Section</th>
                    <th className="py-2 pr-3 font-semibold">Room</th>
                    <th className="py-2 pr-3 font-semibold">Homeroom Teacher</th>
                    <th className="py-2 pr-3 text-right font-semibold">Students</th>
                    <th className="py-2 text-right font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {loadingOverview ? (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-slate-500">Loading wing classes...</td>
                    </tr>
                  ) : classes.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-slate-500">
                        No classes created in {wingTitle} yet. Open Classes &amp; Homeroom to add classes.
                      </td>
                    </tr>
                  ) : (
                    classes.map((c) => (
                      <tr key={c.id}>
                        <td className="py-2.5 pr-3 font-semibold">{c.name} - {c.section}</td>
                        <td className="py-2.5 pr-3 font-mono">{c.roomNumber}</td>
                        <td className="py-2.5 pr-3">
                          {c.classTeacherName ? (
                            <span>
                              {c.classTeacherName}{' '}
                              <span className="font-mono text-[11px] text-slate-400">({c.classTeacherSchoolId})</span>
                            </span>
                          ) : (
                            <span className="text-amber-600 dark:text-amber-400 font-semibold">Unassigned</span>
                          )}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{c.studentCount}</td>
                        <td className="py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setEditClassErr('');
                              setEditClassModal({
                                id: c.id,
                                name: c.name,
                                section: c.section,
                                roomNumber: c.roomNumber,
                                classTeacherId: c.classTeacherId ? String(c.classTeacherId) : '',
                              });
                            }}
                            className="inline-flex items-center gap-1 font-semibold text-[#1E3A8A] dark:text-amber-400 hover:underline"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Edit / Assign</span>
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* CLASSES & HOMEROOM TEACHERS (PRIMARY WORKSPACE) */}
      {activeTab === 'classes' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Enter New Class Name & Homeroom Teacher */}
            <form
              onSubmit={handleCreateClass}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-3"
            >
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2 text-sm font-bold">
                  <Plus className="w-4 h-4 text-[#1E3A8A] dark:text-amber-400" />
                  <span>Enter Class Name &amp; Assign Homeroom Teacher</span>
                </div>
                <span className="text-[11px] font-semibold text-[#1E3A8A] dark:text-amber-400">{wingTitle}</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Class Name *</label>
                  <input
                    type="text"
                    required
                    value={classForm.name}
                    onChange={(e) => {
                      setClassForm({ ...classForm, name: e.target.value });
                      if (classFormErr) setClassFormErr('');
                    }}
                    placeholder="e.g. Class 7"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Section *</label>
                  <input
                    type="text"
                    required
                    value={classForm.section}
                    onChange={(e) => {
                      setClassForm({ ...classForm, section: e.target.value });
                      if (classFormErr) setClassFormErr('');
                    }}
                    placeholder="e.g. A or F"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Room Number</label>
                  <input
                    type="text"
                    value={classForm.roomNumber}
                    onChange={(e) => setClassForm({ ...classForm, roomNumber: e.target.value })}
                    placeholder="e.g. P-204"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Homeroom (Class) Teacher</label>
                  <select
                    value={classForm.classTeacherId}
                    onChange={(e) => setClassForm({ ...classForm, classTeacherId: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  >
                    <option value="">Assign later</option>
                    {teachers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.username} · {t.fullName}
                        {t.assignedClassName ? ` (Current: ${t.assignedClassName})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              {classFormErr && (
                <div className="rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                  {classFormErr}
                </div>
              )}
              <button
                type="submit"
                disabled={savingClass}
                className="px-4 py-2 rounded-lg bg-[#1E3A8A] hover:bg-[#172E6E] dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-slate-950 text-xs font-semibold disabled:opacity-60"
              >
                {savingClass ? 'Saving...' : 'Save Class & Homeroom Teacher'}
              </button>
            </form>

            {/* Register Faculty Teacher for Wing */}
            <form
              onSubmit={handleRegisterTeacher}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-3"
            >
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2 text-sm font-bold">
                  <UserPlus className="w-4 h-4 text-[#1E3A8A] dark:text-amber-400" />
                  <span>Add Faculty Member &amp; Login</span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('teachers')}
                  className="text-[11px] font-semibold text-[#1E3A8A] dark:text-amber-400 hover:underline"
                >
                  View All {wingTeachers.length} Wing Teachers →
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-[11px] font-medium text-slate-500">Login Username / School ID *</label>
                    <button
                      type="button"
                      onClick={fetchNextTeacherId}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1E3A8A] dark:text-amber-400 hover:underline"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Auto-ID</span>
                    </button>
                  </div>
                  <input
                    type="text"
                    required
                    value={teacherForm.username}
                    onChange={(e) => setTeacherForm({ ...teacherForm, username: e.target.value })}
                    placeholder="e.g. TCH-61"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Teacher Full Name *</label>
                  <input
                    type="text"
                    required
                    value={teacherForm.fullName}
                    onChange={(e) => setTeacherForm({ ...teacherForm, fullName: e.target.value })}
                    placeholder="e.g. Mrs. Kavita Sharma"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Phone</label>
                  <input
                    type="text"
                    value={teacherForm.phone}
                    onChange={(e) => setTeacherForm({ ...teacherForm, phone: e.target.value })}
                    placeholder="+91 98265 00000"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Assign Homeroom Class (Optional)</label>
                  <select
                    value={teacherForm.assignedClassId}
                    onChange={(e) => setTeacherForm({ ...teacherForm, assignedClassId: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  >
                    <option value="">Assign later</option>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} - {c.section}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-[11px] font-medium text-slate-500">
                      Portal Login Password (Optional, min 4 chars)
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setTeacherForm((f) => ({ ...f, password: generateTempTeacherPassword() }));
                        setTeacherFormShowPass(true);
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1E3A8A] dark:text-amber-400 hover:underline"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>Generate</span>
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      type={teacherFormShowPass ? 'text' : 'password'}
                      value={teacherForm.password}
                      onChange={(e) => setTeacherForm({ ...teacherForm, password: e.target.value })}
                      placeholder="Set login password now or leave blank to issue later"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 pr-9 py-2 text-xs font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setTeacherFormShowPass((s) => !s)}
                      aria-label={teacherFormShowPass ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600"
                    >
                      {teacherFormShowPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
              </div>
              {teacherFormErr && (
                <div className="rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                  {teacherFormErr}
                </div>
              )}
              <button
                type="submit"
                disabled={addingTeacher}
                className="px-4 py-2 rounded-lg border border-[#1E3A8A] dark:border-amber-400 text-[#1E3A8A] dark:text-amber-400 hover:bg-blue-50 dark:hover:bg-amber-950/30 text-xs font-semibold disabled:opacity-60"
              >
                {addingTeacher ? 'Adding...' : 'Register Teacher in Wing Roster'}
              </button>
            </form>
          </div>

          {/* Assign Subject Teacher to Wing Class */}
          <form
            onSubmit={handleSaveAllocation}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-3"
          >
            <div className="text-sm font-bold">Assign Subject Teacher to {wingTitle} Class</div>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <select
                value={allocForm.classId}
                onChange={(e) => setAllocForm({ ...allocForm, classId: e.target.value })}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              >
                <option value="">Select {wingTitle} Class</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} - {c.section}
                  </option>
                ))}
              </select>
              <select
                value={allocForm.subjectId}
                onChange={(e) => setAllocForm({ ...allocForm, subjectId: e.target.value })}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              >
                <option value="">Select Subject</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.code})
                  </option>
                ))}
              </select>
              <select
                value={allocForm.teacherId}
                onChange={(e) => setAllocForm({ ...allocForm, teacherId: e.target.value })}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              >
                <option value="">Select Teacher</option>
                {teachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.username} · {t.fullName}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={savingAlloc}
                className="px-4 py-2 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold disabled:opacity-60"
              >
                {savingAlloc ? 'Saving...' : 'Save Subject Allocation'}
              </button>
            </div>
            {allocErr && (
              <div className="text-xs text-rose-600 dark:text-rose-400">{allocErr}</div>
            )}
          </form>

          {/* Wing Class & Subject Tables */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold">
                  {wingTitle} Classes &amp; Homeroom Teachers ({filteredClasses.length})
                </h3>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                  <input
                    type="text"
                    value={classSearch}
                    onChange={(e) => setClassSearch(e.target.value)}
                    placeholder="Filter class or teacher..."
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 pl-8 pr-3 py-1.5 text-xs w-48"
                  />
                </div>
              </div>
              <BulkActionBar
                totalCount={filteredClasses.length}
                selectedCount={selectedClassIds.length}
                allSelected={
                  filteredClasses.length > 0 && filteredClasses.every((c) => selectedClassIds.includes(c.id))
                }
                onToggleSelectAll={() =>
                  setSelectedClassIds(
                    filteredClasses.every((c) => selectedClassIds.includes(c.id))
                      ? []
                      : filteredClasses.map((c) => c.id)
                  )
                }
                onClearSelection={() => setSelectedClassIds([])}
                onBulkDelete={() => setConfirmDelete({ kind: 'classes-bulk', ids: selectedClassIds })}
                itemLabel="classes"
                disabled={deleting}
              />
              <div className="max-h-96 overflow-y-auto overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500 sticky top-0 bg-white dark:bg-[#0F172A]">
                    <tr>
                      <th className="w-8 py-2 pr-2">
                        <input
                          type="checkbox"
                          aria-label="Select all classes"
                          checked={
                            filteredClasses.length > 0 &&
                            filteredClasses.every((c) => selectedClassIds.includes(c.id))
                          }
                          onChange={() =>
                            setSelectedClassIds(
                              filteredClasses.every((c) => selectedClassIds.includes(c.id))
                                ? []
                                : filteredClasses.map((c) => c.id)
                            )
                          }
                          className="rounded border-slate-300 dark:border-slate-600 accent-[#1E3A8A]"
                        />
                      </th>
                      <th className="py-2 pr-2 font-semibold">Class &amp; Section</th>
                      <th className="py-2 pr-2 font-semibold">Room</th>
                      <th className="py-2 pr-2 font-semibold">Homeroom Teacher</th>
                      <th className="py-2 pr-2 text-right font-semibold">Students</th>
                      <th className="py-2 text-right font-semibold">Controls</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredClasses.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-slate-500">
                          No matching classes in {wingTitle}.
                        </td>
                      </tr>
                    ) : (
                      filteredClasses.map((c) => {
                        const isSelected = selectedClassIds.includes(c.id);
                        return (
                          <tr key={c.id} className={isSelected ? 'bg-blue-50/40 dark:bg-blue-950/20' : ''}>
                            <td className="py-2.5 pr-2">
                              <input
                                type="checkbox"
                                aria-label={`Select class ${c.name} - ${c.section}`}
                                checked={isSelected}
                                onChange={() => toggleId(c.id, setSelectedClassIds)}
                                className="rounded border-slate-300 dark:border-slate-600 accent-[#1E3A8A]"
                              />
                            </td>
                            <td className="py-2.5 pr-2 font-semibold">
                              {c.name} - {c.section}
                            </td>
                            <td className="py-2.5 pr-2 font-mono">{c.roomNumber}</td>
                            <td className="py-2.5 pr-2">
                              {c.classTeacherName ? (
                                <div>
                                  <div className="font-medium">{c.classTeacherName}</div>
                                  <div className="font-mono text-[10px] text-slate-400">{c.classTeacherSchoolId}</div>
                                </div>
                              ) : (
                                <span className="text-amber-600 dark:text-amber-400 font-semibold">Unassigned</span>
                              )}
                            </td>
                            <td className="py-2.5 pr-2 text-right font-mono tabular-nums">{c.studentCount}</td>
                            <td className="py-2.5 text-right whitespace-nowrap space-x-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditClassErr('');
                                  setEditClassModal({
                                    id: c.id,
                                    name: c.name,
                                    section: c.section,
                                    roomNumber: c.roomNumber,
                                    classTeacherId: c.classTeacherId ? String(c.classTeacherId) : '',
                                  });
                                }}
                                className="inline-flex items-center gap-1 font-semibold text-[#1E3A8A] dark:text-amber-400 hover:underline"
                                title="Edit Class Name or Assign Homeroom Teacher"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                <span>Edit</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDelete({ kind: 'class', item: c })}
                                className="p-1 text-rose-500 hover:text-rose-700"
                                title="Delete Empty Class"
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

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-3">
              <h3 className="text-sm font-bold">
                {wingTitle} Subject Allocations ({allocations.length})
              </h3>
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
                disabled={deleting}
              />
              <div className="max-h-96 overflow-y-auto overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500 sticky top-0 bg-white dark:bg-[#0F172A]">
                    <tr>
                      <th className="w-8 py-2 pr-2">
                        <input
                          type="checkbox"
                          aria-label="Select all allocations"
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
                    {allocations.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-500">
                          No subject teacher allocations in {wingTitle} yet.
                        </td>
                      </tr>
                    ) : (
                      allocations.map((a) => {
                        const isSelected = selectedAllocIds.includes(a.id);
                        return (
                          <tr key={a.id} className={isSelected ? 'bg-blue-50/40 dark:bg-blue-950/20' : ''}>
                            <td className="py-2.5 pr-2">
                              <input
                                type="checkbox"
                                aria-label={`Select allocation ${a.className} ${a.subjectName}`}
                                checked={isSelected}
                                onChange={() => toggleId(a.id, setSelectedAllocIds)}
                                className="rounded border-slate-300 dark:border-slate-600 accent-[#1E3A8A]"
                              />
                            </td>
                            <td className="py-2.5 pr-2 font-semibold">{a.className}</td>
                            <td className="py-2.5 pr-2">{a.subjectName}</td>
                            <td className="py-2.5 pr-2">
                              {a.teacherName} <span className="font-mono text-[10px] text-slate-400">({a.teacherSchoolId})</span>
                            </td>
                            <td className="py-2.5 text-right whitespace-nowrap space-x-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditAllocErr('');
                                  setEditAllocModal({
                                    id: a.id,
                                    classId: String(a.classId),
                                    subjectId: String(a.subjectId),
                                    teacherId: String(a.teacherId),
                                  });
                                }}
                                className="inline-flex items-center gap-1 font-semibold text-[#1E3A8A] dark:text-amber-400 hover:underline"
                                title="Edit Subject Allocation"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                <span>Edit</span>
                              </button>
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
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* WING TEACHERS (VIEW ALL, ASSIGN USERNAME & PASSWORD, EDIT DETAILS) */}
      {activeTab === 'teachers' && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold tracking-tight">
                {wingTitle} · Faculty &amp; Login Management ({wingTeachers.length})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                View all teachers in {wingTitle}, edit profile &amp; homeroom details, and assign login usernames and passwords.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setShowAddTeacherPanel((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1E3A8A] hover:bg-[#172E6E] dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-slate-950 text-xs font-semibold"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>{showAddTeacherPanel ? 'Hide Add Teacher Form' : 'Add Wing Teacher'}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  printStructuredReport(settings, {
                    title: `${wingTitle} — Faculty Teachers Directory`,
                    badge: wingScope,
                    subtitle: `Wing Head: ${wing?.headName || user.fullName} · ${filteredWingTeachers.length} Faculty Members`,
                    tables: [
                      {
                        columns: [
                          { label: 'Login ID' },
                          { label: 'Teacher Name' },
                          { label: 'Designation / Dept' },
                          { label: 'Homeroom Class' },
                          { label: 'Phone / Email' },
                          { label: 'Login Status' },
                        ],
                        rows: filteredWingTeachers.map((t) => [
                          t.username,
                          t.fullName,
                          [t.designation, t.department].filter(Boolean).join(' · ') || 'Faculty Teacher',
                          t.assignedClassName || 'Subject Faculty',
                          [t.phone, t.email].filter(Boolean).join(' / ') || '—',
                          t.status === 'DISABLED' ? 'Disabled' : t.hasPassword ? 'Active Login' : 'Needs Password',
                        ]),
                      },
                    ],
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F172A] text-xs font-semibold hover:border-[#1E3A8A]"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Directory</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4">
              <div className="text-xs text-slate-500">Total Teachers in {wingTitle}</div>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#1E3A8A] dark:text-amber-400">
                {wingTeachers.length}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">Homeroom &amp; subject faculty</div>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4">
              <div className="text-xs text-slate-500">Active Portal Logins</div>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                {wingTeachers.filter((t) => t.hasPassword && t.status === 'ACTIVE').length}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">Credentials issued &amp; ready</div>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4">
              <div className="text-xs text-slate-500">Pending / Disabled Accounts</div>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400">
                {wingTeachers.filter((t) => !t.hasPassword || t.status === 'DISABLED').length}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">Assign password or re-activate</div>
            </div>
          </div>

          {issuedTeacherCard && (
            <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/80 dark:bg-emerald-950/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1 text-xs">
                <div className="font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                  <Shield className="w-4 h-4" />
                  <span>Teacher Login Credentials Issued ({wingTitle})</span>
                </div>
                <div className="text-slate-700 dark:text-slate-200">
                  <strong>{issuedTeacherCard.fullName}</strong> ({issuedTeacherCard.designation})
                  {issuedTeacherCard.homeroom ? ` · Homeroom: ${issuedTeacherCard.homeroom}` : ''}
                </div>
                <div className="flex flex-wrap items-center gap-3 font-mono text-xs pt-0.5">
                  <span className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800">
                    Username: <strong>{issuedTeacherCard.username}</strong>
                  </span>
                  <span className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800">
                    Password: <strong>{issuedTeacherCard.password}</strong>
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const text = `Macro Vision Academy Teacher Portal Login\nWing: ${wingTitle}\nTeacher: ${issuedTeacherCard.fullName} (${issuedTeacherCard.designation})\nLogin Username: ${issuedTeacherCard.username}\nPassword: ${issuedTeacherCard.password}`;
                    navigator.clipboard?.writeText(text).catch(() => {});
                    setCopiedTeacherCred(true);
                    setTimeout(() => setCopiedTeacherCred(false), 2500);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 text-xs font-semibold"
                >
                  {copiedTeacherCred ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedTeacherCred ? 'Copied' : 'Copy Login'}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    printCredentialSlip(settings, {
                      roleLabel: `Faculty Teacher (${wingTitle})`,
                      fullName: `${issuedTeacherCard.fullName} (${issuedTeacherCard.designation})`,
                      username: issuedTeacherCard.username,
                      password: issuedTeacherCard.password,
                      extra: issuedTeacherCard.homeroom ? `Homeroom Class: ${issuedTeacherCard.homeroom}` : wingTitle,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Slip</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIssuedTeacherCard(null)}
                  className="p-1.5 rounded-lg hover:bg-emerald-100 dark:hover:bg-emerald-900/40"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {showAddTeacherPanel && (
            <form
              onSubmit={handleRegisterTeacher}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-4"
            >
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2 text-sm font-bold">
                  <UserPlus className="w-4 h-4 text-[#1E3A8A] dark:text-amber-400" />
                  <span>Add New Teacher to {wingTitle}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddTeacherPanel(false)}
                  className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-[11px] font-medium text-slate-500">Login Username / School ID *</label>
                    <button
                      type="button"
                      onClick={fetchNextTeacherId}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1E3A8A] dark:text-amber-400 hover:underline"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>Auto-ID</span>
                    </button>
                  </div>
                  <input
                    type="text"
                    required
                    value={teacherForm.username}
                    onChange={(e) => setTeacherForm({ ...teacherForm, username: e.target.value })}
                    placeholder="e.g. TCH-61"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={teacherForm.fullName}
                    onChange={(e) => setTeacherForm({ ...teacherForm, fullName: e.target.value })}
                    placeholder="e.g. Mrs. Kavita Sharma"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-[11px] font-medium text-slate-500">Login Password (min 4 chars)</label>
                    <button
                      type="button"
                      onClick={() => {
                        setTeacherForm((f) => ({ ...f, password: generateTempTeacherPassword() }));
                        setTeacherFormShowPass(true);
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1E3A8A] dark:text-amber-400 hover:underline"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>Generate</span>
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      type={teacherFormShowPass ? 'text' : 'password'}
                      value={teacherForm.password}
                      onChange={(e) => setTeacherForm({ ...teacherForm, password: e.target.value })}
                      placeholder="Assign initial password"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 pr-9 py-2 text-xs font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setTeacherFormShowPass((s) => !s)}
                      className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600"
                    >
                      {teacherFormShowPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Designation</label>
                  <input
                    type="text"
                    value={teacherForm.designation}
                    onChange={(e) => setTeacherForm({ ...teacherForm, designation: e.target.value })}
                    placeholder="e.g. Senior PGT / TGT"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Department</label>
                  <input
                    type="text"
                    value={teacherForm.department}
                    onChange={(e) => setTeacherForm({ ...teacherForm, department: e.target.value })}
                    placeholder="e.g. Sciences & Robotics"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Qualification</label>
                  <input
                    type="text"
                    value={teacherForm.qualification}
                    onChange={(e) => setTeacherForm({ ...teacherForm, qualification: e.target.value })}
                    placeholder="e.g. M.Sc., B.Ed."
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Phone</label>
                  <input
                    type="text"
                    value={teacherForm.phone}
                    onChange={(e) => setTeacherForm({ ...teacherForm, phone: e.target.value })}
                    placeholder="+91 98265 00000"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Email</label>
                  <input
                    type="email"
                    value={teacherForm.email}
                    onChange={(e) => setTeacherForm({ ...teacherForm, email: e.target.value })}
                    placeholder="teacher@mvaburhanpur.com"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Assign Homeroom Class (Optional)</label>
                  <select
                    value={teacherForm.assignedClassId}
                    onChange={(e) => setTeacherForm({ ...teacherForm, assignedClassId: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  >
                    <option value="">Subject Faculty / Assign later</option>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} - {c.section}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={teacherForm.requirePasswordChange}
                  onChange={(e) => setTeacherForm({ ...teacherForm, requirePasswordChange: e.target.checked })}
                  className="rounded border-slate-300 dark:border-slate-600 accent-[#1E3A8A]"
                />
                <span>Require password change on first login</span>
              </label>
              {teacherFormErr && (
                <div className="rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                  {teacherFormErr}
                </div>
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddTeacherPanel(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={addingTeacher}
                  className="px-4 py-2 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold disabled:opacity-60"
                >
                  {addingTeacher ? 'Saving...' : 'Create Wing Teacher Account'}
                </button>
              </div>
            </form>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={teacherSearch}
                onChange={(e) => setTeacherSearch(e.target.value)}
                placeholder="Search teacher ID, name, phone, department, or homeroom..."
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-xs"
              />
            </div>
            <select
              value={teacherLoginFilter}
              onChange={(e) => setTeacherLoginFilter(e.target.value as 'ALL' | 'ACTIVE' | 'UNASSIGNED' | 'DISABLED')}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            >
              <option value="ALL">All Login Statuses ({wingTeachers.length})</option>
              <option value="ACTIVE">Active Login</option>
              <option value="UNASSIGNED">Password Pending</option>
              <option value="DISABLED">Disabled</option>
            </select>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Login ID</th>
                  <th className="px-4 py-3 font-semibold">Teacher &amp; Role</th>
                  <th className="px-4 py-3 font-semibold">Homeroom &amp; Wing Subjects</th>
                  <th className="px-4 py-3 font-semibold">Contact</th>
                  <th className="px-4 py-3 font-semibold">Login Status</th>
                  <th className="px-4 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {loadingOverview ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      Loading wing faculty roster...
                    </td>
                  </tr>
                ) : filteredWingTeachers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      No matching teachers found in {wingTitle}.
                    </td>
                  </tr>
                ) : (
                  filteredWingTeachers.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50 dark:hover:bg-slate-900/40">
                      <td className="px-4 py-3 align-top">
                        <div className="font-mono font-bold text-[#1E3A8A] dark:text-amber-400">{t.username}</div>
                        {t.joiningDate && (
                          <div className="text-[10px] text-slate-400 mt-0.5">Joined {t.joiningDate}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 align-top">
                        <div className="font-semibold text-slate-900 dark:text-white">{t.fullName}</div>
                        <div className="text-[11px] text-slate-500">
                          {[t.designation || 'Faculty Teacher', t.department, t.qualification].filter(Boolean).join(' · ')}
                        </div>
                      </td>
                      <td className="px-4 py-3 align-top">
                        <div className="font-medium text-slate-800 dark:text-slate-200">
                          {t.assignedClassName || 'Subject / Support Faculty'}
                        </div>
                        {Array.isArray(t.wingSubjects) && t.wingSubjects.length > 0 && (
                          <div className="text-[11px] text-slate-400 mt-0.5 max-w-xs truncate" title={t.wingSubjects.join(', ')}>
                            {t.wingSubjects.slice(0, 2).join(', ')}
                            {t.wingSubjects.length > 2 ? ` +${t.wingSubjects.length - 2} more` : ''}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 align-top">
                        <div className="font-mono text-slate-700 dark:text-slate-300">{t.phone || '—'}</div>
                        <div className="text-[11px] text-slate-400">{t.email || '—'}</div>
                      </td>
                      <td className="px-4 py-3 align-top">
                        {t.status === 'DISABLED' ? (
                          <span className="inline-flex px-2 py-0.5 rounded-md text-[11px] font-semibold bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                            Disabled
                          </span>
                        ) : t.hasPassword ? (
                          <span className="inline-flex px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                            Active Login
                          </span>
                        ) : (
                          <span className="inline-flex px-2 py-0.5 rounded-md text-[11px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                            Needs Password
                          </span>
                        )}
                        {t.mustChangePassword && (
                          <div className="text-[10px] text-indigo-600 dark:text-indigo-400 mt-0.5">
                            Reset required on sign-in
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 align-top text-right whitespace-nowrap space-x-2">
                        <button
                          type="button"
                          onClick={() => {
                            setCredErr('');
                            setCredShowPass(false);
                            setCredentialModal({
                              teacherId: t.id,
                              fullName: t.fullName,
                              designation: t.designation || 'Faculty Teacher',
                              homeroom: t.assignedClassName || null,
                              hasPassword: Boolean(t.hasPassword),
                              username: t.username,
                              password: '',
                              requirePasswordChange: Boolean(t.mustChangePassword),
                            });
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#1E3A8A]/10 text-[#1E3A8A] dark:bg-amber-400/15 dark:text-amber-300 font-semibold hover:bg-[#1E3A8A]/20"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          <span>Assign Login</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditTeacherErr('');
                            setEditTeacherShowPass(false);
                            setEditTeacherModal({
                              id: t.id,
                              username: t.username || '',
                              fullName: t.fullName || '',
                              phone: t.phone || '',
                              email: t.email || '',
                              designation: t.designation || 'Faculty Teacher',
                              department: t.department || '',
                              qualification: t.qualification || '',
                              joiningDate: t.joiningDate || '',
                              address: t.address || '',
                              notes: t.notes || '',
                              assignedClassId: t.assignedClassId ? String(t.assignedClassId) : '',
                              status: t.status === 'DISABLED' ? 'DISABLED' : 'ACTIVE',
                              newPassword: '',
                              mustChangePassword: Boolean(t.mustChangePassword),
                            });
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold hover:border-[#1E3A8A]"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Edit Details</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleTeacherStatus(t)}
                          className={`inline-flex items-center px-2 py-1 rounded-lg border text-[11px] font-semibold ${
                            t.status === 'ACTIVE'
                              ? 'border-amber-200 dark:border-amber-900 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30'
                              : 'border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/30'
                          }`}
                        >
                          {t.status === 'ACTIVE' ? 'Disable' : 'Enable'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDelete({ kind: 'teacher', item: t })}
                          className="inline-flex items-center p-1.5 rounded-lg border border-rose-200 dark:border-rose-900 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                          title="Delete Teacher"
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

      {/* WING STUDENTS (FULL WING ENROLLMENT, EDIT, SHIFT, LOGIN & ROSTER) */}
      {activeTab === 'students' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold tracking-tight">{wingTitle} · Student Roster ({stuTotal.toLocaleString()})</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Add, edit, shift classes, and manage portal logins for students in {wingTitle}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
              <button
                type="button"
                onClick={openAddStudentModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Add Wing Student</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setCsvErr('');
                  setCsvDefaultClassId(stuClassFilter || (classes[0] ? String(classes[0].id) : ''));
                  setCsvModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F172A] text-xs font-semibold hover:border-[#1E3A8A]"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Bulk CSV Import</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  printStructuredReport(settings, {
                    title: `${wingTitle} Student Roster`,
                    badge: wingScope,
                    subtitle: `Page ${stuPage} of ${stuTotalPages} · ${stuTotal} Total Wing Students`,
                    tables: [
                      {
                        columns: [
                          { label: 'School ID' },
                          { label: 'Full Name' },
                          { label: 'Class' },
                          { label: 'Roll', align: 'right' },
                          { label: 'Guardian Phone' },
                        ],
                        rows: students.map((st) => [
                          st.schoolId,
                          st.fullName,
                          st.className || '—',
                          String(st.rollNumber),
                          st.guardianPhone || '—',
                        ]),
                      },
                    ],
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F172A] text-xs font-semibold hover:border-[#1E3A8A]"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Wing Roster</span>
              </button>
            </div>
          </div>

          {issuedStudentCred && (
            <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/80 dark:bg-emerald-950/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1 text-xs">
                <div className="font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                  <Shield className="w-4 h-4" />
                  <span>Student Portal Credentials Issued</span>
                </div>
                <div>
                  <strong>{issuedStudentCred.fullName}</strong> ({issuedStudentCred.className}) · Login ID:{' '}
                  <span className="font-mono font-bold">{issuedStudentCred.schoolId}</span> · Password:{' '}
                  <span className="font-mono font-bold">{issuedStudentCred.password}</span>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    printCredentialSlip(settings, {
                      roleLabel: `Student (${issuedStudentCred.className})`,
                      fullName: issuedStudentCred.fullName,
                      username: issuedStudentCred.schoolId,
                      password: issuedStudentCred.password,
                      extra: wingTitle,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Slip</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIssuedStudentCred(null)}
                  className="p-1.5 rounded-lg hover:bg-emerald-100 dark:hover:bg-emerald-900/40"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={stuSearch}
                onChange={(e) => {
                  setStuSearch(e.target.value);
                  setStuPage(1);
                }}
                placeholder="Search student ID, name, or guardian phone..."
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-xs"
              />
            </div>
            <select
              value={stuClassFilter}
              onChange={(e) => {
                setStuClassFilter(e.target.value);
                setStuPage(1);
              }}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            >
              <option value="">All {wingTitle} Classes</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} - {c.section}
                </option>
              ))}
            </select>
          </div>

          <BulkActionBar
            totalCount={students.length}
            selectedCount={selectedStudentIds.length}
            allSelected={students.length > 0 && students.every((s) => selectedStudentIds.includes(s.id))}
            onToggleSelectAll={() =>
              setSelectedStudentIds(
                students.every((s) => selectedStudentIds.includes(s.id)) ? [] : students.map((s) => s.id)
              )
            }
            onClearSelection={() => setSelectedStudentIds([])}
            onBulkDelete={() => setConfirmDelete({ kind: 'students-bulk', ids: selectedStudentIds })}
            extraActions={
              <button
                type="button"
                onClick={() =>
                  setShiftStudentTargets(students.filter((s) => selectedStudentIds.includes(s.id)))
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 font-semibold whitespace-nowrap shrink-0"
              >
                <ArrowRightLeft className="w-3.5 h-3.5" />
                <span>Shift Class ({selectedStudentIds.length})</span>
              </button>
            }
            itemLabel="wing students"
          />

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-slate-500">
                <tr>
                  <th className="w-10 px-4 py-3">
                    <input
                      type="checkbox"
                      aria-label="Select all visible wing students"
                      checked={students.length > 0 && students.every((s) => selectedStudentIds.includes(s.id))}
                      onChange={() =>
                        setSelectedStudentIds(
                          students.every((s) => selectedStudentIds.includes(s.id))
                            ? []
                            : students.map((s) => s.id)
                        )
                      }
                      className="rounded border-slate-300 dark:border-slate-600 accent-[#1E3A8A]"
                    />
                  </th>
                  <th className="px-4 py-3 font-semibold">School ID</th>
                  <th className="px-4 py-3 font-semibold">Student Name</th>
                  <th className="px-4 py-3 font-semibold">Class</th>
                  <th className="px-4 py-3 font-semibold">Roll</th>
                  <th className="px-4 py-3 font-semibold">Guardian Phone</th>
                  <th className="px-4 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {stuLoading ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                      Loading wing students...
                    </td>
                  </tr>
                ) : students.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                      No enrolled students found in {wingTitle}.
                    </td>
                  </tr>
                ) : (
                  students.map((st) => {
                    const isSelected = selectedStudentIds.includes(st.id);
                    return (
                      <tr
                        key={st.id}
                        className={`hover:bg-slate-50 dark:hover:bg-slate-900/40 ${
                          isSelected ? 'bg-blue-50/40 dark:bg-blue-950/20' : ''
                        }`}
                      >
                        <td className="px-4 py-3">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() =>
                              setSelectedStudentIds((prev) =>
                                prev.includes(st.id) ? prev.filter((x) => x !== st.id) : [...prev, st.id]
                              )
                            }
                            aria-label={`Select student ${st.schoolId}`}
                            className="rounded border-slate-300 dark:border-slate-600 accent-[#1E3A8A]"
                          />
                        </td>
                        <td className="px-4 py-3 font-mono font-semibold text-[#1E3A8A] dark:text-amber-400">
                          {st.schoolId}
                        </td>
                        <td className="px-4 py-3 font-semibold">{st.fullName}</td>
                        <td className="px-4 py-3">{st.className}</td>
                        <td className="px-4 py-3 font-mono">{st.rollNumber}</td>
                        <td className="px-4 py-3 font-mono text-slate-500">{st.guardianPhone}</td>
                        <td className="px-4 py-3 text-right whitespace-nowrap space-x-2.5">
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
                            <span>Shift</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setStudentPassErr('');
                              setStudentPassShow(false);
                              setStudentPassModal({ student: st, password: '', requirePasswordChange: false });
                            }}
                            className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                            title="Assign or Reset Student Login Password"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                            <span>Login</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleStudentLoginStatus(st)}
                            className={`text-[11px] font-semibold hover:underline ${
                              st.portalAccountStatus === 'DISABLED'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-amber-600 dark:text-amber-400'
                            }`}
                          >
                            {st.portalAccountStatus === 'DISABLED' ? 'Enable' : 'Disable'}
                          </button>
                          <button
                            type="button"
                            onClick={() => openInspectDrawer(st)}
                            className="inline-flex items-center gap-1 font-semibold text-slate-600 dark:text-slate-300 hover:underline"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>View</span>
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

          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-mono tabular-nums">
              Page {stuPage} of {stuTotalPages} ({stuTotal.toLocaleString()} students)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={stuPage <= 1}
                onClick={() => setStuPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 disabled:opacity-40"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Previous</span>
              </button>
              <button
                type="button"
                disabled={stuPage >= stuTotalPages}
                onClick={() => setStuPage((p) => Math.min(stuTotalPages, p + 1))}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 disabled:opacity-40"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'homework' && <HomeworkAndNotesView user={user} mode="homework" classes={classes} />}
      {activeTab === 'notes' && <HomeworkAndNotesView user={user} mode="notes" classes={classes} />}
      {activeTab === 'exams' && <ExamTimetableView user={user} classes={classes} />}
      {activeTab === 'messages' && <MessagesView user={user} />}
      {activeTab === 'notices' && <NoticeBoardView user={user} />}
      {activeTab === 'timetable' && <TimetableView user={user} classes={classes} />}
      {activeTab === 'calendar' && <SchoolCalendarView user={user} />}
      {activeTab === 'gallery' && <GalleryView user={user} />}
      {activeTab === 'mva-campus' && <MvaCampusGuideView settings={settings} />}

      {/* EDIT CLASS NAME / REASSIGN HOMEROOM TEACHER MODAL */}
      {editClassModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <GraduationCap className="w-4 h-4 text-[#1E3A8A] dark:text-amber-400" />
                <h3 className="text-sm font-bold">Edit Class &amp; Homeroom Teacher</h3>
              </div>
              <button
                type="button"
                onClick={() => setEditClassModal(null)}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleUpdateClass} className="space-y-3">
              {editClassErr && (
                <div className="rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                  {editClassErr}
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Class Name *</label>
                  <input
                    type="text"
                    required
                    value={editClassModal.name}
                    onChange={(e) => setEditClassModal({ ...editClassModal, name: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Section *</label>
                  <input
                    type="text"
                    required
                    value={editClassModal.section}
                    onChange={(e) => setEditClassModal({ ...editClassModal, section: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Room Number</label>
                <input
                  type="text"
                  value={editClassModal.roomNumber}
                  onChange={(e) => setEditClassModal({ ...editClassModal, roomNumber: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Homeroom (Class) Teacher</label>
                <select
                  value={editClassModal.classTeacherId}
                  onChange={(e) => setEditClassModal({ ...editClassModal, classTeacherId: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                >
                  <option value="">Unassigned</option>
                  {teachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.username} · {t.fullName}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditClassModal(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={updatingClass}
                  className="px-4 py-2 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold disabled:opacity-60 inline-flex items-center gap-1.5"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>{updatingClass ? 'Saving...' : 'Save Changes'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ASSIGN TEACHER LOGIN USERNAME & PASSWORD MODAL */}
      {credentialModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#1E3A8A] dark:text-amber-400" />
                <h3 className="text-sm font-bold">Assign Teacher Login Credentials</h3>
              </div>
              <button
                type="button"
                onClick={() => setCredentialModal(null)}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 text-xs">
              <div className="font-bold text-slate-900 dark:text-white">{credentialModal.fullName}</div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {credentialModal.designation}
                {credentialModal.homeroom ? ` · Homeroom: ${credentialModal.homeroom}` : ''}
              </div>
            </div>
            <form onSubmit={handleSaveTeacherCredentials} className="space-y-3">
              {credErr && (
                <div className="rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                  {credErr}
                </div>
              )}
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Portal Login Username / School ID *
                </label>
                <input
                  type="text"
                  required
                  value={credentialModal.username}
                  onChange={(e) => setCredentialModal({ ...credentialModal, username: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-[11px] font-medium text-slate-500">
                    {credentialModal.hasPassword ? 'New Password (leave blank to keep current)' : 'Assign Password *'}
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setCredentialModal((m) => (m ? { ...m, password: generateTempTeacherPassword() } : m));
                      setCredShowPass(true);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1E3A8A] dark:text-amber-400 hover:underline"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>Generate</span>
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={credShowPass ? 'text' : 'password'}
                    required={!credentialModal.hasPassword}
                    value={credentialModal.password}
                    onChange={(e) => setCredentialModal({ ...credentialModal, password: e.target.value })}
                    placeholder={credentialModal.hasPassword ? 'Enter new password to reset' : 'Minimum 4 characters'}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 pr-9 py-2 text-xs font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setCredShowPass((s) => !s)}
                    className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600"
                  >
                    {credShowPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={credentialModal.requirePasswordChange}
                  onChange={(e) =>
                    setCredentialModal({ ...credentialModal, requirePasswordChange: e.target.checked })
                  }
                  className="rounded border-slate-300 dark:border-slate-600 accent-[#1E3A8A]"
                />
                <span>Require teacher to change password on next sign-in</span>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCredentialModal(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingCred}
                  className="px-4 py-2 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold disabled:opacity-60 inline-flex items-center gap-1.5"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>{savingCred ? 'Saving...' : 'Save Login Credentials'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT TEACHER FULL DETAILS MODAL */}
      {editTeacherModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-[#1E3A8A] dark:text-amber-400" />
                <h3 className="text-sm font-bold">Edit Wing Teacher Profile &amp; Login</h3>
              </div>
              <button
                type="button"
                onClick={() => setEditTeacherModal(null)}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleUpdateTeacher} className="space-y-4">
              {editTeacherErr && (
                <div className="rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                  {editTeacherErr}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Login Username / School ID *
                  </label>
                  <input
                    type="text"
                    required
                    value={editTeacherModal.username}
                    onChange={(e) => setEditTeacherModal({ ...editTeacherModal, username: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={editTeacherModal.fullName}
                    onChange={(e) => setEditTeacherModal({ ...editTeacherModal, fullName: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Phone</label>
                  <input
                    type="text"
                    value={editTeacherModal.phone}
                    onChange={(e) => setEditTeacherModal({ ...editTeacherModal, phone: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Email</label>
                  <input
                    type="email"
                    value={editTeacherModal.email}
                    onChange={(e) => setEditTeacherModal({ ...editTeacherModal, email: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Designation</label>
                  <input
                    type="text"
                    value={editTeacherModal.designation}
                    onChange={(e) => setEditTeacherModal({ ...editTeacherModal, designation: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Department</label>
                  <input
                    type="text"
                    value={editTeacherModal.department}
                    onChange={(e) => setEditTeacherModal({ ...editTeacherModal, department: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Qualification</label>
                  <input
                    type="text"
                    value={editTeacherModal.qualification}
                    onChange={(e) => setEditTeacherModal({ ...editTeacherModal, qualification: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Joining Date</label>
                  <input
                    type="text"
                    value={editTeacherModal.joiningDate}
                    onChange={(e) => setEditTeacherModal({ ...editTeacherModal, joiningDate: e.target.value })}
                    placeholder="YYYY-MM-DD"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Homeroom Class ({wingTitle})
                  </label>
                  <select
                    value={editTeacherModal.assignedClassId}
                    onChange={(e) => setEditTeacherModal({ ...editTeacherModal, assignedClassId: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  >
                    <option value="">Subject / Support Faculty (No Homeroom)</option>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} - {c.section}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Account Status</label>
                  <select
                    value={editTeacherModal.status}
                    onChange={(e) =>
                      setEditTeacherModal({
                        ...editTeacherModal,
                        status: e.target.value === 'DISABLED' ? 'DISABLED' : 'ACTIVE',
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  >
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="DISABLED">DISABLED</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Address</label>
                  <input
                    type="text"
                    value={editTeacherModal.address}
                    onChange={(e) => setEditTeacherModal({ ...editTeacherModal, address: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Faculty Notes</label>
                  <input
                    type="text"
                    value={editTeacherModal.notes}
                    onChange={(e) => setEditTeacherModal({ ...editTeacherModal, notes: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  />
                </div>
                <div className="sm:col-span-2 pt-1 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-[11px] font-medium text-slate-500">
                      Reset / Assign New Login Password (optional — leave blank to keep current)
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setEditTeacherModal((m) => (m ? { ...m, newPassword: generateTempTeacherPassword() } : m));
                        setEditTeacherShowPass(true);
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1E3A8A] dark:text-amber-400 hover:underline"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>Generate</span>
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      type={editTeacherShowPass ? 'text' : 'password'}
                      value={editTeacherModal.newPassword}
                      onChange={(e) => setEditTeacherModal({ ...editTeacherModal, newPassword: e.target.value })}
                      placeholder="Leave blank to keep existing password"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 pr-9 py-2 text-xs font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setEditTeacherShowPass((s) => !s)}
                      className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600"
                    >
                      {editTeacherShowPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={editTeacherModal.mustChangePassword}
                  onChange={(e) =>
                    setEditTeacherModal({ ...editTeacherModal, mustChangePassword: e.target.checked })
                  }
                  className="rounded border-slate-300 dark:border-slate-600 accent-[#1E3A8A]"
                />
                <span>Require password change on next sign-in</span>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditTeacherModal(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={updatingTeacher}
                  className="px-4 py-2 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold disabled:opacity-60 inline-flex items-center gap-1.5"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>{updatingTeacher ? 'Saving...' : 'Save Teacher Details'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT STUDENT DOSSIER MODAL (WING SCOPED CLASSES) */}
      {editStudentModal && (
        <StudentEditModal
          student={editStudentModal}
          classes={classes}
          onClose={() => setEditStudentModal(null)}
          onSaved={async ({ shifted, studentName, toClass }) => {
            setEditStudentModal(null);
            showToast(
              shifted
                ? `Updated ${studentName} and shifted class to ${toClass || 'target class'} (prior records preserved).`
                : `Saved complete profile for ${studentName}.`
            );
            await Promise.all([loadWingStudents(), loadWingOverview()]);
          }}
        />
      )}

      {/* SHIFT / SEGREGATE STUDENT CLASS MODAL (WING SCOPED CLASSES) */}
      {shiftStudentTargets.length > 0 && (
        <ShiftClassModal
          students={shiftStudentTargets}
          classes={classes}
          onClose={() => setShiftStudentTargets([])}
          onShifted={async ({ count, targetClassName }) => {
            setShiftStudentTargets([]);
            setSelectedStudentIds([]);
            showToast(
              `Shifted ${count} student${count === 1 ? '' : 's'} to ${targetClassName} with all previous academic records preserved.`
            );
            await Promise.all([loadWingStudents(), loadWingOverview()]);
          }}
        />
      )}

      {/* STUDENT PROFILE DRAWER */}
      {inspectStudent && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex justify-end">
          <div className="w-full max-w-2xl bg-white dark:bg-[#0F172A] h-full p-6 overflow-y-auto border-l border-slate-200 dark:border-slate-800 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <div className="font-mono text-xs text-[#1E3A8A] dark:text-amber-400">
                  {inspectStudent.schoolId} · {inspectStudent.className}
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
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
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
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Dossier</span>
                </button>
                <button
                  type="button"
                  onClick={() => printStudentIdCard(settings, inspectStudent)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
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

      {/* EDIT WING PROFILE MODAL */}
      {editWingModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-[#1E3A8A] dark:text-amber-400" />
                <h3 className="text-sm font-bold">Edit Wing Profile &amp; Designation</h3>
              </div>
              <button
                type="button"
                onClick={() => !savingWing && setEditWingModal(null)}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveWingProfile} className="space-y-3">
              {editWingErr && (
                <div className="rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                  {editWingErr}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Wing Name *</label>
                  <input
                    type="text"
                    required
                    value={editWingModal.name}
                    onChange={(e) => setEditWingModal({ ...editWingModal, name: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Grade Scope Label *</label>
                  <input
                    type="text"
                    required
                    value={editWingModal.gradeRangeLabel}
                    onChange={(e) => setEditWingModal({ ...editWingModal, gradeRangeLabel: e.target.value })}
                    placeholder="e.g. Classes 1 to 5"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Min Grade</label>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={editWingModal.minGrade}
                    onChange={(e) => setEditWingModal({ ...editWingModal, minGrade: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Max Grade</label>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={editWingModal.maxGrade}
                    onChange={(e) => setEditWingModal({ ...editWingModal, maxGrade: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Gender Scope</label>
                  <select
                    value={editWingModal.genderScope}
                    onChange={(e) => setEditWingModal({ ...editWingModal, genderScope: e.target.value as any })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  >
                    <option value="Both">Boys &amp; Girls</option>
                    <option value="Boys">Boys Wing</option>
                    <option value="Girls">Girls Wing</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Head Designation</label>
                  <input
                    type="text"
                    value={editWingModal.headDesignation}
                    onChange={(e) => setEditWingModal({ ...editWingModal, headDesignation: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditWingModal(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingWing}
                  className="px-4 py-2 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold disabled:opacity-60"
                >
                  {savingWing ? 'Saving...' : 'Save Wing Profile'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT SUBJECT ALLOCATION MODAL */}
      {editAllocModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-bold">Edit Subject Teacher Allocation</h3>
              <button
                type="button"
                onClick={() => !savingEditAlloc && setEditAllocModal(null)}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleUpdateAllocation} className="space-y-3">
              {editAllocErr && (
                <div className="rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                  {editAllocErr}
                </div>
              )}
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Class ({wingTitle})</label>
                <select
                  value={editAllocModal.classId}
                  onChange={(e) => setEditAllocModal({ ...editAllocModal, classId: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>{c.name} - {c.section}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Subject</label>
                <select
                  value={editAllocModal.subjectId}
                  onChange={(e) => setEditAllocModal({ ...editAllocModal, subjectId: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                >
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>{s.name} ({s.code})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Teacher</label>
                <select
                  value={editAllocModal.teacherId}
                  onChange={(e) => setEditAllocModal({ ...editAllocModal, teacherId: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                >
                  {teachers.map((t) => (
                    <option key={t.id} value={t.id}>{t.username} · {t.fullName}</option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditAllocModal(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEditAlloc}
                  className="px-4 py-2 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold disabled:opacity-60"
                >
                  {savingEditAlloc ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ADD WING STUDENT MODAL */}
      {addStudentModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-6 my-8 shadow-xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-[#1E3A8A] dark:text-amber-400" />
                <h3 className="text-sm font-bold">Enroll New Student in {wingTitle}</h3>
              </div>
              <button
                type="button"
                onClick={() => !savingNewStudent && setAddStudentModal(null)}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateStudent} className="space-y-3">
              {addStudentErr && (
                <div className="rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                  {addStudentErr}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Class ({wingTitle}) *</label>
                  <select
                    value={addStudentModal.classId}
                    onChange={async (e) => {
                      const nextCid = e.target.value;
                      setAddStudentModal((m) => (m ? { ...m, classId: nextCid } : m));
                      const nextMeta = await fetchNextStudentIdForClass(nextCid);
                      if (nextMeta) {
                        setAddStudentModal((m) =>
                          m
                            ? {
                                ...m,
                                schoolId: nextMeta.schoolId || m.schoolId,
                                admissionNumber: nextMeta.admissionNumber || m.admissionNumber,
                                rollNumber: String(nextMeta.rollNumber || m.rollNumber),
                              }
                            : m
                        );
                      }
                    }}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  >
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>{c.name} - {c.section}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Student School ID *</label>
                  <input
                    type="text"
                    required
                    value={addStudentModal.schoolId}
                    onChange={(e) => setAddStudentModal({ ...addStudentModal, schoolId: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Roll Number *</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={addStudentModal.rollNumber}
                    onChange={(e) => setAddStudentModal({ ...addStudentModal, rollNumber: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Student Full Name *</label>
                  <input
                    type="text"
                    required
                    value={addStudentModal.fullName}
                    onChange={(e) => setAddStudentModal({ ...addStudentModal, fullName: e.target.value })}
                    placeholder="e.g. Aarav Verma"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Gender</label>
                  <select
                    value={addStudentModal.gender}
                    onChange={(e) => setAddStudentModal({ ...addStudentModal, gender: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  >
                    <option>Male</option>
                    <option>Female</option>
                    <option>Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Date of Birth</label>
                  <input
                    type="date"
                    value={addStudentModal.dob}
                    onChange={(e) => setAddStudentModal({ ...addStudentModal, dob: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Father's Name</label>
                  <input
                    type="text"
                    value={addStudentModal.fatherName}
                    onChange={(e) => setAddStudentModal({ ...addStudentModal, fatherName: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Guardian Mobile</label>
                  <input
                    type="text"
                    value={addStudentModal.guardianPhone}
                    onChange={(e) => setAddStudentModal({ ...addStudentModal, guardianPhone: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Mother's Name</label>
                  <input
                    type="text"
                    value={addStudentModal.motherName}
                    onChange={(e) => setAddStudentModal({ ...addStudentModal, motherName: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Boarding Mode</label>
                  <select
                    value={addStudentModal.studentMode}
                    onChange={(e) => setAddStudentModal({ ...addStudentModal, studentMode: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  >
                    <option>Day Scholar</option>
                    <option>Hosteller</option>
                  </select>
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-[11px] font-medium text-slate-500">Portal Password (Optional)</label>
                    <button
                      type="button"
                      onClick={() => {
                        setAddStudentModal({ ...addStudentModal, portalPassword: generateTempTeacherPassword() });
                        setAddStudentShowPass(true);
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1E3A8A] dark:text-amber-400 hover:underline"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>Generate</span>
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      type={addStudentShowPass ? 'text' : 'password'}
                      value={addStudentModal.portalPassword}
                      onChange={(e) => setAddStudentModal({ ...addStudentModal, portalPassword: e.target.value })}
                      placeholder="Min 4 chars"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 pr-8 py-2 text-xs font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setAddStudentShowPass((s) => !s)}
                      className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600"
                    >
                      {addStudentShowPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setAddStudentModal(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingNewStudent}
                  className="px-4 py-2 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold disabled:opacity-60"
                >
                  {savingNewStudent ? 'Enrolling...' : 'Enroll Wing Student'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* BULK CSV IMPORT MODAL */}
      {csvModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="w-full max-w-xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Upload className="w-4 h-4 text-[#1E3A8A] dark:text-amber-400" />
                <h3 className="text-sm font-bold">Bulk CSV Student Import ({wingTitle})</h3>
              </div>
              <button
                type="button"
                onClick={() => !importingCsv && setCsvModalOpen(false)}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleImportCsv} className="space-y-3">
              {csvErr && (
                <div className="rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                  {csvErr}
                </div>
              )}
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Fallback Wing Class (used if row lacks Class column)
                </label>
                <select
                  value={csvDefaultClassId}
                  onChange={(e) => setCsvDefaultClassId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>{c.name} - {c.section}</option>
                  ))}
                </select>
              </div>
              <textarea
                rows={7}
                required
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                placeholder="fullName,classId,guardianPhone,gender,fatherName,motherName"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
              />
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setCsvModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={importingCsv}
                  className="px-4 py-2 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold disabled:opacity-60"
                >
                  {importingCsv ? 'Importing...' : 'Import Students'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ASSIGN / RESET STUDENT PASSWORD MODAL */}
      {studentPassModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#1E3A8A] dark:text-amber-400" />
                <h3 className="text-sm font-bold">Student Portal Password · {studentPassModal.student.fullName}</h3>
              </div>
              <button
                type="button"
                onClick={() => !savingStudentPass && setStudentPassModal(null)}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveStudentPassword} className="space-y-3">
              {studentPassErr && (
                <div className="rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                  {studentPassErr}
                </div>
              )}
              <div className="text-xs text-slate-500">
                Login ID: <span className="font-mono font-bold text-slate-900 dark:text-white">{studentPassModal.student.schoolId}</span>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-[11px] font-medium text-slate-500">New Password *</label>
                  <button
                    type="button"
                    onClick={() => {
                      setStudentPassModal((m) => (m ? { ...m, password: generateTempTeacherPassword() } : m));
                      setStudentPassShow(true);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1E3A8A] dark:text-amber-400 hover:underline"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>Generate</span>
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={studentPassShow ? 'text' : 'password'}
                    required
                    value={studentPassModal.password}
                    onChange={(e) => setStudentPassModal({ ...studentPassModal, password: e.target.value })}
                    placeholder="Minimum 4 characters"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 pr-9 py-2 text-xs font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setStudentPassShow((s) => !s)}
                    className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600"
                  >
                    {studentPassShow ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={studentPassModal.requirePasswordChange}
                  onChange={(e) => setStudentPassModal({ ...studentPassModal, requirePasswordChange: e.target.checked })}
                  className="rounded border-slate-300 dark:border-slate-600 accent-[#1E3A8A]"
                />
                <span>Require password change on next sign-in</span>
              </label>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setStudentPassModal(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingStudentPass}
                  className="px-4 py-2 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold disabled:opacity-60"
                >
                  {savingStudentPass ? 'Saving...' : 'Save Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        busy={deleting}
        title={
          !confirmDelete
            ? 'Confirm Delete'
            : confirmDelete.kind === 'class'
            ? `Delete Class · ${confirmDelete.item.name} - ${confirmDelete.item.section}`
            : confirmDelete.kind === 'classes-bulk'
            ? `Delete ${confirmDelete.ids.length} Class Sections`
            : confirmDelete.kind === 'allocation'
            ? 'Remove Subject Allocation'
            : confirmDelete.kind === 'allocations-bulk'
            ? `Remove ${confirmDelete.ids.length} Subject Allocations`
            : confirmDelete.kind === 'teacher'
            ? `Remove Teacher · ${confirmDelete.item.fullName}`
            : confirmDelete.kind === 'student'
            ? `Delete Student · ${confirmDelete.item.fullName}`
            : `Delete ${confirmDelete.ids.length} Wing Students`
        }
        description={
          !confirmDelete
            ? ''
            : confirmDelete.kind === 'class'
            ? `Delete empty class ${confirmDelete.item.name} - ${confirmDelete.item.section}? (Classes with enrolled students cannot be deleted.)`
            : confirmDelete.kind === 'classes-bulk'
            ? `Delete ${confirmDelete.ids.length} selected class(es) in ${wingTitle}? Any class with enrolled students will be safely skipped.`
            : confirmDelete.kind === 'allocation'
            ? `Remove ${confirmDelete.item.teacherName}'s assignment for ${confirmDelete.item.subjectName} in ${confirmDelete.item.className}?`
            : confirmDelete.kind === 'allocations-bulk'
            ? `Remove ${confirmDelete.ids.length} selected subject-teacher allocation(s) in ${wingTitle}?`
            : confirmDelete.kind === 'teacher'
            ? `Remove ${confirmDelete.item.fullName} (${confirmDelete.item.username}) from ${wingTitle}? Their homeroom & subject assignments in this wing will also be cleared.`
            : confirmDelete.kind === 'student'
            ? `Permanently delete ${confirmDelete.item.fullName} (${confirmDelete.item.schoolId}) and all linked records?`
            : `Permanently delete ${confirmDelete.ids.length} selected student(s) in ${wingTitle}?`
        }
        onCancel={() => {
          if (!deleting) setConfirmDelete(null);
        }}
        onConfirm={handleConfirmDelete}
      />
    </PortalLayout>
  );
};
