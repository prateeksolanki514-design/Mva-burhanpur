import React, { useEffect, useState } from 'react';
import {
  ArrowRightLeft,
  Building2,
  Bus,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  IdCard,
  KeyRound,
  Landmark,
  MapPin,
  Megaphone,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { MVA_HOSTEL_OPTIONS } from '../lib/mvaOfficialData';
import { printCredentialSlip, printStructuredReport, printStudentDossier, printStudentIdCard } from '../lib/printDocuments';
import { AuthUser, ClassItem, SchoolSettings, StudentClassHistoryItem, StudentRecord } from '../types';
import { BulkActionBar } from './BulkActionBar';
import { ConfirmDialog } from './ConfirmDialog';
import { MvaCampusGuideView } from './MvaCampusGuideView';
import { NavTab, PortalLayout } from './PortalLayout';
import { NoticeBoardView, SchoolCalendarView } from './SharedCampusViews';
import { StudentDossierCards } from './StudentDossierCards';
import { ShiftClassModal, StudentEditModal } from './StudentEditAndShiftModals';

interface EnrollmentStaffPortalProps {
  user: AuthUser;
  settings: SchoolSettings | null;
  onLogout: () => void;
  darkMode: boolean;
  onToggleDark: () => void;
  externalTabRequest?: { tab: string; searchTerm?: string; nonce: number } | null;
}

type FormSectionId = 'identity' | 'tc' | 'address' | 'parents' | 'govt_health';

const DOC_CHECKLIST_OPTIONS = [
  'Birth Certificate',
  'Previous TC',
  'Report Card / Marksheet',
  'Aadhaar Card',
  'Samagra ID',
  'Passport Photos',
  'Caste / Income Certificate',
];

const INITIAL_FORM = {
  // Identity & Academic
  fullName: '',
  schoolId: '',
  admissionNumber: '',
  academicSession: '2026-2027',
  classId: '',
  rollNumber: '',
  admissionDate: new Date().toISOString().slice(0, 10),
  admissionType: 'Regular Admission',
  dob: '2011-05-15',
  birthPlace: 'Burhanpur, MP',
  gender: 'Male',
  bloodGroup: 'O+',
  nationality: 'Indian',
  religion: 'Hindu',
  category: 'General',
  motherTongue: 'Hindi',
  stream: 'General',
  secondLanguage: 'Hindi',
  // TC & Previous School
  tcStatus: 'Not Applicable',
  tcNumber: '',
  tcIssueDate: '',
  previousSchool: '',
  previousSchoolBoard: 'CBSE',
  previousClassPassed: '',
  previousSchoolUdise: '',
  documentsVerified: 'Birth Certificate, Aadhaar Card, Passport Photos',
  // Detailed Addresses
  address: 'Burhanpur, MP',
  city: 'Burhanpur',
  district: 'Burhanpur',
  state: 'Madhya Pradesh',
  pinCode: '450331',
  permanentAddress: 'Burhanpur, Madhya Pradesh - 450331',
  // Parents & Emergency
  fatherName: '',
  fatherOccupation: '',
  fatherQualification: 'Graduate',
  fatherPhone: '+91 ',
  motherName: '',
  motherOccupation: 'Homemaker',
  motherQualification: 'Graduate',
  motherPhone: '+91 ',
  guardianPhone: '+91 ',
  alternatePhone: '',
  emergencyContact: '',
  guardianEmail: '',
  annualFamilyIncome: '',
  // Govt IDs, Boarding & Health
  apaarId: '',
  penNumber: '',
  samagraId: '',
  aadhaarMasked: '',
  boardRegistrationNo: '',
  ewsScholarship: 'None',
  studentMode: 'Day Scholar',
  hostelName: 'None (Day Scholar)',
  transportRoute: 'Self / Parent Drop',
  heightCm: '',
  weightKg: '',
  allergies: 'None',
  medicalNotes: 'No known medical restrictions',
  // Optional Portal Login Password (set at admission or later by Class Teacher / Enrollment Staff)
  portalPassword: '',
  requirePasswordChange: false,
};

export const EnrollmentStaffPortal: React.FC<EnrollmentStaffPortalProps> = ({
  user,
  settings,
  onLogout,
  darkMode,
  onToggleDark,
  externalTabRequest,
}) => {
  const [activeTab, setActiveTab] = useState('student-directory');
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [limit, setLimit] = useState(25);
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('');
  const [modeFilter, setModeFilter] = useState('');
  const [loginFilter, setLoginFilter] = useState('');
  const [sort, setSort] = useState<'newest' | 'asc'>('newest');
  const [loading, setLoading] = useState(false);

  const [loginStats, setLoginStats] = useState({
    totalStudents: 0,
    activeLogins: 0,
    pendingPasswords: 0,
    disabledLogins: 0,
  });

  const [formSection, setFormSection] = useState<FormSectionId>('identity');
  const [showAllSections, setShowAllSections] = useState(false);
  const [form, setForm] = useState({ ...INITIAL_FORM });
  const [sameAsPresent, setSameAsPresent] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [enrolledBanner, setEnrolledBanner] = useState<{
    fullName: string;
    schoolId: string;
    admissionNumber: string;
    className: string;
    portalPassword?: string;
    hasPortalPassword?: boolean;
  } | null>(null);
  const [showEnrollPass, setShowEnrollPass] = useState(true);

  const [bulkOpen, setBulkOpen] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [bulkClassId, setBulkClassId] = useState('');
  const [bulkImporting, setBulkImporting] = useState(false);
  const [bulkErr, setBulkErr] = useState('');
  const [bulkResult, setBulkResult] = useState<{ imported: number; skipped: number; errors: string[] } | null>(null);
  const [exportingCsv, setExportingCsv] = useState(false);

  const [editingStudent, setEditingStudent] = useState<StudentRecord | null>(null);
  const [shiftTargets, setShiftTargets] = useState<StudentRecord[]>([]);
  const [inspectStudent, setInspectStudent] = useState<StudentRecord | null>(null);
  const [inspectHistory, setInspectHistory] = useState<StudentClassHistoryItem[]>([]);
  const [classSearch, setClassSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [confirmDelete, setConfirmDelete] = useState<{ mode: 'single' | 'bulk' | 'all'; student?: StudentRecord } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [dirToast, setDirToast] = useState('');
  const [dirErr, setDirErr] = useState('');

  // Directory Student Login Credentials Modal
  const [credModalStudent, setCredModalStudent] = useState<StudentRecord | null>(null);
  const [credUsername, setCredUsername] = useState('');
  const [credPassword, setCredPassword] = useState('');
  const [credShowPass, setCredShowPass] = useState(true);
  const [credRequireChange, setCredRequireChange] = useState(false);
  const [credSaving, setCredSaving] = useState(false);
  const [credError, setCredError] = useState('');
  const [lastIssuedCred, setLastIssuedCred] = useState<{
    fullName: string;
    username: string;
    password: string;
    className: string;
  } | null>(null);

  useEffect(() => {
    if (externalTabRequest) {
      setActiveTab(externalTabRequest.tab);
      if (externalTabRequest.searchTerm) {
        setSearch(externalTabRequest.searchTerm);
        setPage(1);
      }
    }
  }, [externalTabRequest]);

  const buildFullPresentAddress = (f: typeof INITIAL_FORM) =>
    [f.address, f.city, f.state && f.pinCode ? `${f.state} - ${f.pinCode}` : f.state || f.pinCode]
      .filter((x) => String(x || '').trim().length > 0)
      .join(', ');

  const fetchNextStudentId = async (classId: string) => {
    if (!classId) return;
    try {
      const res = await apiFetch(`/api/admin/students/next-id?classId=${encodeURIComponent(classId)}`);
      if (res.ok) {
        const d = await res.json();
        setForm((f) => {
          const nextSid = d.schoolId || f.schoolId;
          return {
            ...f,
            classId,
            schoolId: nextSid,
            admissionNumber: d.admissionNumber || f.admissionNumber,
            rollNumber: d.rollNumber ? String(d.rollNumber) : f.rollNumber,
          };
        });
      }
    } catch {
      // ignore
    }
  };

  const loadClasses = async () => {
    const res = await apiFetch('/api/admin/classes');
    if (res.ok) {
      const cls: ClassItem[] = await res.json();
      setClasses(cls);
      if (cls.length > 0 && !form.classId) {
        const firstId = String(cls[0].id);
        setForm((f) => ({ ...f, classId: firstId }));
        setBulkClassId((prev) => prev || firstId);
        fetchNextStudentId(firstId);
      }
    }
  };

  const loadStudents = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: String(limit),
        search,
        classId: classFilter,
        studentMode: modeFilter,
        loginStatus: loginFilter,
        sort,
      });
      const res = await apiFetch(`/api/admin/students?${qs.toString()}`);
      if (res.ok) {
        const d = await res.json();
        setStudents(d.students || []);
        setTotal(d.total || 0);
        setTotalPages(d.totalPages || 1);
        if (d.loginStats) setLoginStats(d.loginStats);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadClasses();
  }, []);

  useEffect(() => {
    if (activeTab === 'student-directory') {
      setSelectedIds([]);
      loadStudents();
    }
  }, [activeTab, page, limit, search, classFilter, modeFilter, loginFilter, sort]);

  const toggleSelect = (id: number) =>
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  const toggleSelectAll = () =>
    setSelectedIds((prev) => (prev.length === students.length ? [] : students.map((s) => s.id)));

  const executeStudentDelete = async () => {
    if (!confirmDelete) return;
    setDeleting(true);
    setDirErr('');
    try {
      if (confirmDelete.mode === 'single' && confirmDelete.student) {
        const res = await apiFetch(`/api/admin/students/${confirmDelete.student.id}`, { method: 'DELETE' });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) {
          setDirErr(d.error || 'Could not remove student.');
          return;
        }
        setSelectedIds((prev) => prev.filter((id) => id !== confirmDelete.student!.id));
        setDirToast(`Removed student ${confirmDelete.student.schoolId} (${confirmDelete.student.fullName}).`);
        setTimeout(() => setDirToast(''), 4000);
        setConfirmDelete(null);
        await Promise.all([loadStudents(), loadClasses()]);
      } else if (confirmDelete.mode === 'bulk' && selectedIds.length > 0) {
        const res = await apiFetch('/api/admin/students/bulk-delete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ids: selectedIds }),
        });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) {
          setDirErr(d.error || 'Could not bulk remove selected students.');
          return;
        }
        setDirToast(`Bulk deleted ${d.deletedCount ?? selectedIds.length} student record(s).`);
        setTimeout(() => setDirToast(''), 4000);
        setSelectedIds([]);
        setConfirmDelete(null);
        await Promise.all([loadStudents(), loadClasses()]);
      } else if (confirmDelete.mode === 'all') {
        const res = await apiFetch('/api/admin/students/delete-all', { method: 'POST' });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) {
          setDirErr(d.error || 'Could not delete all students.');
          return;
        }
        setDirToast(`Deleted all ${d.deletedStudents ?? 0} students and all linked student records.`);
        setTimeout(() => setDirToast(''), 4000);
        setSelectedIds([]);
        setConfirmDelete(null);
        await Promise.all([loadStudents(), loadClasses(), fetchNextStudentId(form.classId)]);
      }
    } finally {
      setDeleting(false);
    }
  };

  const toggleDocFlag = (docLabel: string, currentStr: string, setter: (next: string) => void) => {
    const parts = currentStr
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const exists = parts.includes(docLabel);
    const next = exists ? parts.filter((p) => p !== docLabel) : [...parts, docLabel];
    setter(next.join(', '));
  };

  const generateRandomPass = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
    const bytes = new Uint8Array(6);
    window.crypto.getRandomValues(bytes);
    let pass = 'MVA@';
    for (let i = 0; i < 6; i++) {
      pass += chars[bytes[i] % chars.length];
    }
    return pass;
  };

  const openCredModal = (st: StudentRecord) => {
    setCredModalStudent(st);
    setCredUsername(st.schoolId);
    setCredPassword('');
    setCredShowPass(true);
    setCredRequireChange(Boolean(st.mustChangePassword));
    setCredError('');
  };

  const handleSaveStudentCreds = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!credModalStudent) return;
    setCredError('');
    const cleanUsername = credUsername.trim();
    const cleanPass = credPassword.trim();
    if (!/^[A-Za-z0-9][A-Za-z0-9 _/-]{2,39}$/.test(cleanUsername)) {
      setCredError('Login username must be 3–40 characters (letters, numbers, spaces, slashes, hyphens, or underscores).');
      return;
    }
    if (cleanPass.length > 0 && cleanPass.length < 2) {
      setCredError('Password must be at least 2 characters long.');
      return;
    }
    if (cleanPass.length === 0 && !credModalStudent.hasPortalPassword) {
      setCredError('Please enter a password (minimum 2 characters) for this student.');
      return;
    }
    setCredSaving(true);
    try {
      const res = await apiFetch(`/api/admin/students/${credModalStudent.id}/password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: cleanUsername,
          password: cleanPass,
          requirePasswordChange: credRequireChange,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setCredError(d.error || 'Could not update student login credentials.');
        return;
      }
      const savedName = credModalStudent.fullName;
      const savedClass = credModalStudent.className;
      const finalUsername = d.schoolId || cleanUsername;
      if (inspectStudent && inspectStudent.id === credModalStudent.id) {
        setInspectStudent({
          ...inspectStudent,
          schoolId: finalUsername,
          hasPortalPassword: true,
          portalAccountStatus: 'ACTIVE',
          mustChangePassword: credRequireChange,
        });
      }
      setCredModalStudent(null);
      setCredPassword('');
      setDirErr('');
      setDirToast(
        cleanPass
          ? `Student portal login saved for ${savedName} (${finalUsername}).`
          : `Student login username updated to ${finalUsername} for ${savedName}.`
      );
      if (cleanPass) {
        setLastIssuedCred({
          fullName: savedName,
          username: finalUsername,
          password: cleanPass,
          className: savedClass,
        });
      } else {
        setLastIssuedCred(null);
      }
      await loadStudents();
    } finally {
      setCredSaving(false);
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
      setLastIssuedCred(null);
      setDirToast(
        nextStatus === 'ACTIVE'
          ? `Student login enabled for ${st.schoolId}.`
          : `Student login disabled for ${st.schoolId}.`
      );
      setTimeout(() => setDirToast(''), 4000);
      await loadStudents();
    }
  };

  const handleAddStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setEnrolledBanner(null);
    const cleanPass = form.portalPassword.trim();
    if (cleanPass.length > 0 && cleanPass.length < 3) {
      setFormError('Student login password must be at least 3 characters long (or leave blank to set later).');
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        ...form,
        portalPassword: cleanPass,
        permanentAddress: sameAsPresent ? buildFullPresentAddress(form) : form.permanentAddress,
        createPortalAccount: true,
      };
      const res = await apiFetch('/api/admin/students', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFormError(d.error || 'Unable to register student.');
        return;
      }
      const clsObj = classes.find((c) => String(c.id) === String(form.classId));
      setEnrolledBanner({
        fullName: form.fullName.trim(),
        schoolId: d.schoolId || form.schoolId.trim(),
        admissionNumber: form.admissionNumber,
        className: clsObj ? `${clsObj.name} - ${clsObj.section}` : `Class #${form.classId}`,
        portalPassword: cleanPass || undefined,
        hasPortalPassword: Boolean(d.hasPortalPassword),
      });
      setSameAsPresent(true);
      const keepClassId = form.classId;
      setForm({ ...INITIAL_FORM, classId: keepClassId });
      setFormSection('identity');
      setPage(1);
      setSort('newest');
      await Promise.all([loadStudents(), loadClasses(), fetchNextStudentId(keepClassId)]);
    } finally {
      setSubmitting(false);
    }
  };

  const handleExportCsv = async () => {
    setExportingCsv(true);
    try {
      const qs = new URLSearchParams({
        search,
        classId: classFilter,
        studentMode: modeFilter,
        loginStatus: loginFilter,
      });
      const res = await apiFetch(`/api/admin/students/export?${qs.toString()}`);
      if (!res.ok) return;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'mva_students_comprehensive_export.csv';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } finally {
      setExportingCsv(false);
    }
  };

  const handleBulkCsvSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBulkErr('');
    setBulkResult(null);
    if (!csvText.trim()) {
      setBulkErr('Paste CSV rows or select a .csv file first.');
      return;
    }
    setBulkImporting(true);
    try {
      const res = await apiFetch('/api/admin/students/bulk-csv', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          csvText,
          defaultClassId: Number(bulkClassId || form.classId || 1),
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBulkErr(d.error || 'Bulk CSV import failed.');
        return;
      }
      setBulkResult({
        imported: d.imported || 0,
        skipped: d.skipped || 0,
        errors: Array.isArray(d.errors) ? d.errors : [],
      });
      setPage(1);
      setSort('newest');
      await Promise.all([loadStudents(), loadClasses(), fetchNextStudentId(form.classId)]);
    } finally {
      setBulkImporting(false);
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

  const tabs: NavTab[] = [
    { id: 'student-directory', label: 'Add & List Students', icon: <UserPlus className="w-4 h-4" /> },
    { id: 'classes', label: 'Classes & Sections', icon: <Building2 className="w-4 h-4" /> },
    { id: 'notices', label: 'Notice Board', icon: <Megaphone className="w-4 h-4" /> },
    { id: 'calendar', label: 'School Calendar', icon: <Calendar className="w-4 h-4" /> },
    { id: 'mva-campus', label: 'MVA Campus Guide', icon: <Landmark className="w-4 h-4" /> },
  ];

  const sectionTabs: Array<{ id: FormSectionId; label: string; icon: React.ReactNode }> = [
    { id: 'identity', label: '1. Identity & Academic', icon: <IdCard className="w-3.5 h-3.5" /> },
    { id: 'tc', label: '2. TC & Previous School', icon: <FileText className="w-3.5 h-3.5" /> },
    { id: 'address', label: '3. Full Address', icon: <MapPin className="w-3.5 h-3.5" /> },
    { id: 'parents', label: '4. Parents & Contacts', icon: <Users className="w-3.5 h-3.5" /> },
    { id: 'govt_health', label: '5. Govt IDs, Hostel & Health', icon: <Bus className="w-3.5 h-3.5" /> },
  ];

  const filteredClasses = classes.filter((c) => {
    if (!classSearch.trim()) return true;
    const q = classSearch.trim().toLowerCase();
    return (
      `${c.name} - ${c.section}`.toLowerCase().includes(q) ||
      (c.classTeacherName || '').toLowerCase().includes(q) ||
      (c.roomNumber || '').toLowerCase().includes(q)
    );
  });

  const showSec = (id: FormSectionId) => showAllSections || formSection === id;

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
          setSearch(payload.schoolId);
          setPage(1);
        } else if (type === 'notice') {
          setActiveTab('notices');
        }
      }}
    >
      {activeTab === 'student-directory' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
                Student Enrollment Desk · Comprehensive Admission &amp; Directory
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                Capture complete CBSE &amp; UDISE+ admission profiles including Transfer Certificate (TC), Present/Permanent Address, Family, Govt IDs, Hostel/Transport, and Health Vitals.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setBulkErr('');
                  setBulkResult(null);
                  setBulkOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F172A] text-xs font-semibold hover:border-[#1E3A8A]"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-[#1E3A8A] dark:text-amber-400" />
                <span>Bulk CSV Import</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  printStructuredReport(settings, {
                    title: 'Student Enrollment Directory',
                    badge: 'ADMISSION REGISTER',
                    subtitle: `Enrollment Officer: ${user.username} · Showing ${students.length} of ${total.toLocaleString()} students`,
                    tables: [
                      {
                        columns: [
                          { label: 'School ID' },
                          { label: 'Adm No.' },
                          { label: 'Student Name' },
                          { label: 'Class & Roll' },
                          { label: 'Father Name' },
                          { label: 'Phone' },
                          { label: 'TC / Mode' },
                        ],
                        rows: students.map((st) => [
                          st.schoolId,
                          st.admissionNumber || '—',
                          st.fullName,
                          `${st.className} · Roll ${st.rollNumber}`,
                          st.fatherName,
                          st.guardianPhone,
                          `${st.tcStatus || 'Regular'} · ${st.studentMode || 'Day Scholar'}`,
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
                disabled={(loginStats.totalStudents || total) === 0 || deleting}
                onClick={() => setConfirmDelete({ mode: 'all' })}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete All Students</span>
              </button>
              <button
                type="button"
                disabled={exportingCsv}
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F172A] text-xs font-semibold hover:border-[#1E3A8A] disabled:opacity-60"
              >
                <Download className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                <span>{exportingCsv ? 'Exporting...' : 'Export Full CSV'}</span>
              </button>
              <div className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] text-[11px] font-medium text-slate-600 dark:text-slate-300">
                <ShieldCheck className="w-3.5 h-3.5 text-[#1E3A8A] dark:text-amber-400" />
                <span>Enrollment Staff &amp; Class Teachers set logins</span>
              </div>
            </div>
          </div>

          {/* Summary Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4">
              <div className="text-xs text-slate-500">Total School Students</div>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#1E3A8A] dark:text-amber-400">
                {(loginStats.totalStudents || total).toLocaleString()}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4">
              <div className="text-xs text-slate-500">Logins Ready</div>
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
              <div className="text-xs text-slate-500">Active Class Sections</div>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {classes.length || 96}
              </div>
            </div>
          </div>

          {/* Comprehensive New Student Registration Form */}
          <form
            onSubmit={handleAddStudent}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2 text-sm font-bold">
                <UserPlus className="w-4 h-4 text-[#1E3A8A] dark:text-amber-400" />
                <span>Register New School Student (Complete Admission Dossier)</span>
              </div>
              <button
                type="button"
                onClick={() => setShowAllSections((v) => !v)}
                className="text-xs font-semibold text-[#1E3A8A] dark:text-amber-400 hover:underline"
              >
                {showAllSections ? 'Switch to Tabbed Sections' : 'Expand All 5 Detail Sections'}
              </button>
            </div>

            {!showAllSections && (
              <div className="flex flex-wrap gap-1 border-b border-slate-200 dark:border-slate-800">
                {sectionTabs.map((st) => {
                  const active = formSection === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setFormSection(st.id)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border-b-2 transition-colors ${
                        active
                          ? 'border-[#1E3A8A] text-[#1E3A8A] dark:border-amber-400 dark:text-amber-400'
                          : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                      }`}
                    >
                      {st.icon}
                      <span>{st.label}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {formError && (
              <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300">
                {formError}
              </div>
            )}

            {enrolledBanner && (
              <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/90 dark:bg-emerald-950/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <div className="font-bold text-emerald-900 dark:text-emerald-200">
                      Student Enrolled in Comprehensive Directory
                    </div>
                    <div className="text-emerald-800 dark:text-emerald-300">
                      <strong>{enrolledBanner.fullName}</strong> ({enrolledBanner.className}) · Login Username / School ID:{' '}
                      <code className="font-mono font-bold px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800">
                        {enrolledBanner.schoolId}
                      </code>{' '}
                      {enrolledBanner.hasPortalPassword && enrolledBanner.portalPassword && (
                        <>
                          · Password:{' '}
                          <code className="font-mono font-bold px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800">
                            {enrolledBanner.portalPassword}
                          </code>{' '}
                        </>
                      )}
                      · Adm No:{' '}
                      <code className="font-mono font-bold px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800">
                        {enrolledBanner.admissionNumber}
                      </code>{' '}
                      · Login Status:{' '}
                      <strong>
                        {enrolledBanner.hasPortalPassword
                          ? 'Active & Ready'
                          : 'Pending Class Teacher / Enrollment Password'}
                      </strong>
                      .
                    </div>
                  </div>
                </div>
                {enrolledBanner.hasPortalPassword && enrolledBanner.portalPassword && (
                  <button
                    type="button"
                    onClick={() =>
                      printCredentialSlip(settings, {
                        roleLabel: 'Student Portal',
                        fullName: enrolledBanner.fullName,
                        username: enrolledBanner.schoolId,
                        password: enrolledBanner.portalPassword!,
                        extra: `Class: ${enrolledBanner.className} · Issued by Enrollment Staff (${user.username})`,
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-700 bg-white dark:bg-slate-900 text-emerald-800 dark:text-emerald-300 font-semibold shrink-0 self-start sm:self-center"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print Credential Slip</span>
                  </button>
                )}
              </div>
            )}

            {/* SECTION 1: Identity & Academic */}
            {showSec('identity') && (
              <div className="space-y-3">
                {showAllSections && (
                  <div className="text-xs font-bold text-[#1E3A8A] dark:text-amber-400 uppercase tracking-wider">
                    1. Identity &amp; Academic Details
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">Student Full Name *</label>
                    <input
                      type="text"
                      required
                      value={form.fullName}
                      onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                      placeholder="e.g. Aarav Verma"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">Class &amp; Section *</label>
                    <select
                      required
                      value={form.classId}
                      onChange={(e) => {
                        const cid = e.target.value;
                        setForm((f) => ({ ...f, classId: cid }));
                        fetchNextStudentId(cid);
                      }}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    >
                      {classes.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} - {c.section}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-[11px] font-medium text-slate-500">Student School ID *</label>
                      <button
                        type="button"
                        onClick={() => fetchNextStudentId(form.classId)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1E3A8A] dark:text-amber-400 hover:underline"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>Auto-ID</span>
                      </button>
                    </div>
                    <input
                      type="text"
                      required
                      value={form.schoolId}
                      onChange={(e) => {
                        const sid = e.target.value;
                        setForm((f) => ({
                          ...f,
                          schoolId: sid,
                        }));
                      }}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">Roll Number *</label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={form.rollNumber}
                      onChange={(e) => setForm({ ...form, rollNumber: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">Admission Register No.</label>
                    <input
                      type="text"
                      value={form.admissionNumber}
                      onChange={(e) => setForm({ ...form, admissionNumber: e.target.value })}
                      placeholder="MVA-ADM-2026-15001"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">Admission Date</label>
                    <input
                      type="date"
                      value={form.admissionDate}
                      onChange={(e) => setForm({ ...form, admissionDate: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">Admission Type</label>
                    <select
                      value={form.admissionType}
                      onChange={(e) => setForm({ ...form, admissionType: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    >
                      <option>Regular Admission</option>
                      <option>Transfer / Migration</option>
                      <option>Re-Admission</option>
                      <option>RTE Quota Admission</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">Academic Session</label>
                    <input
                      type="text"
                      value={form.academicSession}
                      onChange={(e) => setForm({ ...form, academicSession: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">Date of Birth</label>
                    <input
                      type="date"
                      value={form.dob}
                      onChange={(e) => setForm({ ...form, dob: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">Place of Birth</label>
                    <input
                      type="text"
                      value={form.birthPlace}
                      onChange={(e) => setForm({ ...form, birthPlace: e.target.value })}
                      placeholder="Burhanpur, MP"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">Gender &amp; Blood Group</label>
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={form.gender}
                        onChange={(e) => setForm({ ...form, gender: e.target.value })}
                        className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs"
                      >
                        <option>Male</option>
                        <option>Female</option>
                        <option>Other</option>
                      </select>
                      <select
                        value={form.bloodGroup}
                        onChange={(e) => setForm({ ...form, bloodGroup: e.target.value })}
                        className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs"
                      >
                        {['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'].map((bg) => (
                          <option key={bg}>{bg}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">Category &amp; Religion</label>
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={form.category}
                        onChange={(e) => setForm({ ...form, category: e.target.value })}
                        className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs"
                      >
                        <option>General</option>
                        <option>OBC</option>
                        <option>SC</option>
                        <option>ST</option>
                        <option>EWS</option>
                      </select>
                      <select
                        value={form.religion}
                        onChange={(e) => setForm({ ...form, religion: e.target.value })}
                        className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs"
                      >
                        <option>Hindu</option>
                        <option>Muslim</option>
                        <option>Jain</option>
                        <option>Sikh</option>
                        <option>Christian</option>
                        <option>Buddhist</option>
                        <option>Other</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">Academic Stream</label>
                    <select
                      value={form.stream}
                      onChange={(e) => setForm({ ...form, stream: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    >
                      <option>General</option>
                      <option>Science (PCM)</option>
                      <option>Science (PCB)</option>
                      <option>Commerce</option>
                      <option>Humanities</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">Second Language</label>
                    <select
                      value={form.secondLanguage}
                      onChange={(e) => setForm({ ...form, secondLanguage: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    >
                      <option>Hindi</option>
                      <option>Sanskrit</option>
                      <option>French</option>
                      <option>Computer Applications</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">Mother Tongue</label>
                    <input
                      type="text"
                      value={form.motherTongue}
                      onChange={(e) => setForm({ ...form, motherTongue: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">Nationality</label>
                    <input
                      type="text"
                      value={form.nationality}
                      onChange={(e) => setForm({ ...form, nationality: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    />
                  </div>
                </div>

                {/* Student Portal Login Credentials (Optional at Admission) */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
                      <KeyRound className="w-3.5 h-3.5 text-[#1E3A8A] dark:text-amber-400" />
                      <span>Student Portal Login Username &amp; Password (Optional)</span>
                    </div>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      Set now or leave blank for the Class Teacher to assign later
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-500 mb-1">
                        Login Username (Synced with School ID)
                      </label>
                      <input
                        type="text"
                        value={form.schoolId}
                        onChange={(e) => {
                          const sid = e.target.value;
                          setForm((f) => ({
                            ...f,
                            schoolId: sid,
                          }));
                        }}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-[11px] font-medium text-slate-500">
                          Initial Portal Password (min 3 chars)
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            setForm((f) => ({ ...f, portalPassword: generateRandomPass() }));
                            setShowEnrollPass(true);
                          }}
                          className="text-[11px] font-semibold text-[#1E3A8A] dark:text-amber-400 hover:underline"
                        >
                          Generate
                        </button>
                      </div>
                      <div className="relative">
                        <input
                          type={showEnrollPass ? 'text' : 'password'}
                          value={form.portalPassword}
                          onChange={(e) => setForm({ ...form, portalPassword: e.target.value })}
                          placeholder="Leave blank if Class Teacher sets"
                          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-3 pr-9 py-2 text-xs font-mono"
                        />
                        <button
                          type="button"
                          onClick={() => setShowEnrollPass((s) => !s)}
                          aria-label={showEnrollPass ? 'Hide password' : 'Show password'}
                          className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600"
                        >
                          {showEnrollPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>
                    <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer pb-2">
                      <input
                        type="checkbox"
                        checked={form.requirePasswordChange}
                        onChange={(e) => setForm({ ...form, requirePasswordChange: e.target.checked })}
                        className="rounded border-slate-300"
                      />
                      <span>Require password change on first login</span>
                    </label>
                  </div>
                </div>
              </div>
            )}

            {/* SECTION 2: TC & Previous School */}
            {showSec('tc') && (
              <div className="space-y-3 pt-1">
                {showAllSections && (
                  <div className="text-xs font-bold text-[#1E3A8A] dark:text-amber-400 uppercase tracking-wider">
                    2. Transfer Certificate (TC) &amp; Previous School Details
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">TC Verification Status</label>
                    <select
                      value={form.tcStatus}
                      onChange={(e) => setForm({ ...form, tcStatus: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    >
                      <option>Not Applicable</option>
                      <option>Submitted &amp; Verified</option>
                      <option>Pending Submission</option>
                      <option>Internal Promotion</option>
                      <option>Issued by MVA</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">Previous TC / SLC Number</label>
                    <input
                      type="text"
                      value={form.tcNumber}
                      onChange={(e) => setForm({ ...form, tcNumber: e.target.value })}
                      placeholder="e.g. TC/2026/0418"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">TC Issue Date</label>
                    <input
                      type="date"
                      value={form.tcIssueDate}
                      onChange={(e) => setForm({ ...form, tcIssueDate: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">Last Class Passed</label>
                    <input
                      type="text"
                      value={form.previousClassPassed}
                      onChange={(e) => setForm({ ...form, previousClassPassed: e.target.value })}
                      placeholder="e.g. Class 9"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">Previous School Name &amp; City</label>
                    <input
                      type="text"
                      value={form.previousSchool}
                      onChange={(e) => setForm({ ...form, previousSchool: e.target.value })}
                      placeholder="e.g. St. Teresa Convent School, Burhanpur"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">Previous Board</label>
                    <select
                      value={form.previousSchoolBoard}
                      onChange={(e) => setForm({ ...form, previousSchoolBoard: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    >
                      <option>CBSE</option>
                      <option>MPBSE (MP Board)</option>
                      <option>ICSE</option>
                      <option>IB / IGCSE</option>
                      <option>Other State Board</option>
                      <option>First Admission</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">Previous School UDISE Code</label>
                    <input
                      type="text"
                      value={form.previousSchoolUdise}
                      onChange={(e) => setForm({ ...form, previousSchoolUdise: e.target.value })}
                      placeholder="11-digit UDISE code"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                    />
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-3">
                  <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-2">
                    Verified Admission Documents Checklist
                  </div>
                  <div className="flex flex-wrap gap-3">
                    {DOC_CHECKLIST_OPTIONS.map((docLabel) => {
                      const checked = form.documentsVerified.split(',').map((s) => s.trim()).includes(docLabel);
                      return (
                        <label key={docLabel} className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              toggleDocFlag(docLabel, form.documentsVerified, (next) =>
                                setForm((f) => ({ ...f, documentsVerified: next }))
                              )
                            }
                            className="rounded border-slate-300"
                          />
                          <span>{docLabel}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* SECTION 3: Full Present & Permanent Address */}
            {showSec('address') && (
              <div className="space-y-3 pt-1">
                {showAllSections && (
                  <div className="text-xs font-bold text-[#1E3A8A] dark:text-amber-400 uppercase tracking-wider">
                    3. Present &amp; Permanent Address
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="sm:col-span-2 lg:col-span-4">
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      Present Residential Address (House No. / Street / Colony / Landmark)
                    </label>
                    <input
                      type="text"
                      value={form.address}
                      onChange={(e) => setForm({ ...form, address: e.target.value })}
                      placeholder="e.g. 42, Lalbagh Road, Near Shanwara Gate"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">City / Town / Village</label>
                    <input
                      type="text"
                      value={form.city}
                      onChange={(e) => setForm({ ...form, city: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">District</label>
                    <input
                      type="text"
                      value={form.district}
                      onChange={(e) => setForm({ ...form, district: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">State</label>
                    <input
                      type="text"
                      value={form.state}
                      onChange={(e) => setForm({ ...form, state: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">PIN Code</label>
                    <input
                      type="text"
                      maxLength={10}
                      value={form.pinCode}
                      onChange={(e) => setForm({ ...form, pinCode: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                    />
                  </div>

                  <div className="sm:col-span-2 lg:col-span-4 space-y-2">
                    <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                      <input
                        type="checkbox"
                        checked={sameAsPresent}
                        onChange={(e) => setSameAsPresent(e.target.checked)}
                        className="rounded border-slate-300"
                      />
                      <span>Permanent Address is same as Present Address</span>
                    </label>
                    {!sameAsPresent && (
                      <div>
                        <label className="block text-[11px] font-medium text-slate-500 mb-1">Permanent Home Address</label>
                        <input
                          type="text"
                          value={form.permanentAddress}
                          onChange={(e) => setForm({ ...form, permanentAddress: e.target.value })}
                          placeholder="Full permanent home address with District, State & PIN"
                          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                        />
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* SECTION 4: Parents & Emergency */}
            {showSec('parents') && (
              <div className="space-y-3 pt-1">
                {showAllSections && (
                  <div className="text-xs font-bold text-[#1E3A8A] dark:text-amber-400 uppercase tracking-wider">
                    4. Parents, Family &amp; Emergency Contacts
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">Father / Guardian Name</label>
                    <input
                      type="text"
                      value={form.fatherName}
                      onChange={(e) => setForm({ ...form, fatherName: e.target.value })}
                      placeholder="e.g. Rajesh Verma"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">Father Occupation</label>
                    <input
                      type="text"
                      value={form.fatherOccupation}
                      onChange={(e) => setForm({ ...form, fatherOccupation: e.target.value })}
                      placeholder="e.g. Business / Govt Service"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">Father Qualification</label>
                    <input
                      type="text"
                      value={form.fatherQualification}
                      onChange={(e) => setForm({ ...form, fatherQualification: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">Father Mobile</label>
                    <input
                      type="text"
                      value={form.fatherPhone}
                      onChange={(e) => setForm({ ...form, fatherPhone: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">Mother Name</label>
                    <input
                      type="text"
                      value={form.motherName}
                      onChange={(e) => setForm({ ...form, motherName: e.target.value })}
                      placeholder="e.g. Sunita Verma"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">Mother Occupation</label>
                    <input
                      type="text"
                      value={form.motherOccupation}
                      onChange={(e) => setForm({ ...form, motherOccupation: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">Mother Qualification</label>
                    <input
                      type="text"
                      value={form.motherQualification}
                      onChange={(e) => setForm({ ...form, motherQualification: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">Mother Mobile</label>
                    <input
                      type="text"
                      value={form.motherPhone}
                      onChange={(e) => setForm({ ...form, motherPhone: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">Primary SMS / Portal Phone</label>
                    <input
                      type="text"
                      value={form.guardianPhone}
                      onChange={(e) => setForm({ ...form, guardianPhone: e.target.value })}
                      placeholder="+91 98265 12345"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">Alternate Phone</label>
                    <input
                      type="text"
                      value={form.alternatePhone}
                      onChange={(e) => setForm({ ...form, alternatePhone: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">Emergency Contact (Name &amp; Phone)</label>
                    <input
                      type="text"
                      value={form.emergencyContact}
                      onChange={(e) => setForm({ ...form, emergencyContact: e.target.value })}
                      placeholder="Name & mobile"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">Guardian Email</label>
                    <input
                      type="email"
                      value={form.guardianEmail}
                      onChange={(e) => setForm({ ...form, guardianEmail: e.target.value })}
                      placeholder="parent@example.com"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* SECTION 5: Govt IDs, Hostel/Transport & Health */}
            {showSec('govt_health') && (
              <div className="space-y-3 pt-1">
                {showAllSections && (
                  <div className="text-xs font-bold text-[#1E3A8A] dark:text-amber-400 uppercase tracking-wider">
                    5. Govt IDs, Boarding / Transport &amp; Health Vitals
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">APAAR ID (NEP 2020)</label>
                    <input
                      type="text"
                      value={form.apaarId}
                      onChange={(e) => setForm({ ...form, apaarId: e.target.value })}
                      placeholder="12-digit APAAR ID"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">UDISE+ PEN</label>
                    <input
                      type="text"
                      value={form.penNumber}
                      onChange={(e) => setForm({ ...form, penNumber: e.target.value })}
                      placeholder="11-digit PEN"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">MP Samagra Member ID</label>
                    <input
                      type="text"
                      value={form.samagraId}
                      onChange={(e) => setForm({ ...form, samagraId: e.target.value })}
                      placeholder="9-digit Samagra ID"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">Aadhaar Last 4 Digits (Auto-Masked)</label>
                    <input
                      type="text"
                      value={form.aadhaarMasked}
                      onChange={(e) => setForm({ ...form, aadhaarMasked: e.target.value })}
                      placeholder="Last 4 digits (e.g. 4821)"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">Campus Mode</label>
                    <select
                      value={form.studentMode}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          studentMode: e.target.value,
                          hostelName:
                            e.target.value === 'Hostel Boarder'
                              ? MVA_HOSTEL_OPTIONS[1]
                              : 'None (Day Scholar)',
                          transportRoute: e.target.value === 'Hostel Boarder' ? 'Campus Hostel Resident' : f.transportRoute,
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    >
                      <option>Day Scholar</option>
                      <option>Hostel Boarder</option>
                      <option>Day Boarder</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">Hostel Wing (If Boarder)</label>
                    <select
                      disabled={form.studentMode !== 'Hostel Boarder'}
                      value={form.hostelName}
                      onChange={(e) => setForm({ ...form, hostelName: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs disabled:opacity-50"
                    >
                      {MVA_HOSTEL_OPTIONS.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">Bus / Transport Route</label>
                    <input
                      type="text"
                      value={form.transportRoute}
                      onChange={(e) => setForm({ ...form, transportRoute: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">EWS / Scholarship &amp; Income</label>
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={form.ewsScholarship}
                        onChange={(e) => setForm({ ...form, ewsScholarship: e.target.value })}
                        className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-2 text-xs"
                      >
                        <option>None</option>
                        <option>Merit Scholarship</option>
                        <option>RTE 25%</option>
                        <option>EWS</option>
                        <option>Single Girl Child</option>
                      </select>
                      <input
                        type="text"
                        value={form.annualFamilyIncome}
                        onChange={(e) => setForm({ ...form, annualFamilyIncome: e.target.value })}
                        placeholder="Income"
                        className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-2 text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">Height (cm) &amp; Weight (kg)</label>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={form.heightCm}
                        onChange={(e) => setForm({ ...form, heightCm: e.target.value })}
                        placeholder="cm"
                        className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs font-mono"
                      />
                      <input
                        type="text"
                        value={form.weightKg}
                        onChange={(e) => setForm({ ...form, weightKg: e.target.value })}
                        placeholder="kg"
                        className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs font-mono"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">Known Allergies</label>
                    <input
                      type="text"
                      value={form.allergies}
                      onChange={(e) => setForm({ ...form, allergies: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">Medical / Health Notes</label>
                    <input
                      type="text"
                      value={form.medicalNotes}
                      onChange={(e) => setForm({ ...form, medicalNotes: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                New students receive an official School ID &amp; Admission Number immediately. Login username &amp; password can be set by the Class Teacher or Enrollment Staff.
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2.5 rounded-lg bg-[#1E3A8A] hover:bg-[#172E6E] dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-slate-950 text-xs font-semibold disabled:opacity-60 inline-flex items-center gap-2"
              >
                <UserPlus className="w-4 h-4" />
                <span>{submitting ? 'Enrolling...' : 'Add Student to Directory'}</span>
              </button>
            </div>
          </form>

          {/* Student List & Search Toolbar */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4 grid grid-cols-1 md:grid-cols-6 gap-3">
            <div className="md:col-span-2 relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search School ID, Adm No, TC No, PEN, Samagra, City, PIN, Name..."
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-xs"
              />
            </div>

            <select
              value={classFilter}
              onChange={(e) => {
                setClassFilter(e.target.value);
                setPage(1);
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
              value={modeFilter}
              onChange={(e) => {
                setModeFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            >
              <option value="">All Campus Modes</option>
              <option value="Day Scholar">Day Scholar</option>
              <option value="Hostel Boarder">Hostel Boarder</option>
              <option value="Day Boarder">Day Boarder</option>
            </select>

            <select
              value={loginFilter}
              onChange={(e) => {
                setLoginFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            >
              <option value="">All Login States</option>
              <option value="assigned">Logins Ready</option>
              <option value="unassigned">Pending Login Password</option>
              <option value="disabled">Login Disabled</option>
            </select>

            <select
              value={`${sort}:${limit}`}
              onChange={(e) => {
                const [s, l] = e.target.value.split(':');
                setSort(s as 'newest' | 'asc');
                setLimit(Number(l));
                setPage(1);
              }}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            >
              <option value="newest:25">Newest · 25 / page</option>
              <option value="newest:50">Newest · 50 / page</option>
              <option value="asc:25">Roll Order · 25 / page</option>
              <option value="asc:100">Roll Order · 100 / page</option>
            </select>
          </div>

          {dirToast && (
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span>{dirToast}</span>
                {lastIssuedCred && (
                  <code className="font-mono px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800">
                    {lastIssuedCred.username} / {lastIssuedCred.password}
                  </code>
                )}
              </div>
              {lastIssuedCred && (
                <button
                  type="button"
                  onClick={() =>
                    printCredentialSlip(settings, {
                      roleLabel: 'Student Portal',
                      fullName: lastIssuedCred.fullName,
                      username: lastIssuedCred.username,
                      password: lastIssuedCred.password,
                      extra: `Class: ${lastIssuedCred.className} · Issued by Enrollment Staff (${user.username})`,
                    })
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-emerald-700 bg-white dark:bg-slate-900 text-emerald-800 dark:text-emerald-300"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Credential Slip</span>
                </button>
              )}
            </div>
          )}
          {dirErr && (
            <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-2.5 text-xs font-semibold text-rose-700 dark:text-rose-300">
              {dirErr}
            </div>
          )}

          <BulkActionBar
            totalCount={students.length}
            selectedCount={selectedIds.length}
            allSelected={students.length > 0 && selectedIds.length === students.length}
            onToggleSelectAll={toggleSelectAll}
            onClearSelection={() => setSelectedIds([])}
            onBulkDelete={() => setConfirmDelete({ mode: 'bulk' })}
            extraActions={
              <button
                type="button"
                onClick={() => setShiftTargets(students.filter((s) => selectedIds.includes(s.id)))}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 font-semibold whitespace-nowrap shrink-0"
              >
                <ArrowRightLeft className="w-3.5 h-3.5" />
                <span>Shift Class ({selectedIds.length})</span>
              </button>
            }
            itemLabel="students"
          />

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-slate-500">
                <tr>
                  <th className="pl-4 pr-2 py-3 w-8">
                    <input
                      type="checkbox"
                      checked={students.length > 0 && selectedIds.length === students.length}
                      onChange={toggleSelectAll}
                      aria-label="Select all visible students"
                      className="rounded border-slate-300 dark:border-slate-600 accent-[#1E3A8A]"
                    />
                  </th>
                  <th className="px-4 py-3 font-semibold">School &amp; Adm ID</th>
                  <th className="px-4 py-3 font-semibold">Student Name &amp; Mode</th>
                  <th className="px-4 py-3 font-semibold">Class &amp; TC</th>
                  <th className="px-4 py-3 font-semibold">Guardian &amp; City</th>
                  <th className="px-4 py-3 font-semibold">Login Status</th>
                  <th className="px-4 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                      Loading comprehensive student directory...
                    </td>
                  </tr>
                ) : students.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                      No students match the selected filters.
                    </td>
                  </tr>
                ) : (
                  students.map((st) => {
                    const isDisabled = st.portalAccountStatus === 'DISABLED';
                    const hasPass = Boolean(st.hasPortalPassword);
                    return (
                      <tr key={st.id} className="hover:bg-slate-50 dark:hover:bg-slate-900/40">
                        <td className="pl-4 pr-2 py-3">
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(st.id)}
                            onChange={() => toggleSelect(st.id)}
                            aria-label={`Select student ${st.fullName}`}
                            className="rounded border-slate-300 dark:border-slate-600 accent-[#1E3A8A]"
                          />
                        </td>
                        <td className="px-4 py-3 font-mono">
                          <span className="font-semibold text-[#1E3A8A] dark:text-amber-400">{st.schoolId}</span>
                          <span className="block text-[11px] text-slate-500">{st.admissionNumber || '—'}</span>
                        </td>
                        <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">
                          {st.fullName}
                          <span className="block text-[11px] font-normal text-slate-500">
                            {st.gender} · {st.studentMode || 'Day Scholar'} · {st.bloodGroup}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span className="font-mono tabular-nums">{st.className} · Roll {st.rollNumber}</span>
                          <span className="block text-[11px] text-slate-500">
                            {st.tcNumber ? `TC ${st.tcNumber}` : st.tcStatus || 'Regular'}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span>{st.fatherName}</span>
                          <span className="block font-mono text-[11px] text-slate-500">
                            {st.guardianPhone} · {st.city || 'Burhanpur'}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-semibold">
                          {isDisabled ? (
                            <span className="text-rose-600 dark:text-rose-400">Login Disabled</span>
                          ) : hasPass ? (
                            <span className="text-emerald-700 dark:text-emerald-400">Active · Password Set</span>
                          ) : (
                            <span className="text-amber-600 dark:text-amber-400">Pending Login Password</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap space-x-3">
                          <button
                            type="button"
                            onClick={() => openCredModal(st)}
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
                            {isDisabled ? 'Enable' : 'Disable'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingStudent(st)}
                            className="inline-flex items-center gap-1 font-semibold text-[#1E3A8A] dark:text-amber-400 hover:underline"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setShiftTargets([st])}
                            className="inline-flex items-center gap-1 font-semibold text-indigo-700 dark:text-indigo-300 hover:underline"
                          >
                            <ArrowRightLeft className="w-3.5 h-3.5" />
                            <span>Shift Class</span>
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
                            Full Dossier
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDelete({ mode: 'single', student: st })}
                            className="p-1 text-rose-600 hover:text-rose-700"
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
              Showing {students.length} of {total.toLocaleString()} students · Page {page} of {totalPages}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 disabled:opacity-40"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Previous</span>
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 disabled:opacity-40"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'classes' && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Classes &amp; Section Capacity</h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                Reference directory of all {classes.length} sections, room numbers, homeroom faculty, and current strength
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={classSearch}
                onChange={(e) => setClassSearch(e.target.value)}
                placeholder="Filter class, room, or teacher..."
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs w-full sm:w-64"
              />
              <button
                type="button"
                onClick={() =>
                  printStructuredReport(settings, {
                    title: 'Classes & Section Capacity Directory',
                    badge: 'SECTION CAPACITY',
                    subtitle: `Active Class Sections: ${filteredClasses.length}`,
                    tables: [
                      {
                        columns: [
                          { label: 'Class & Section' },
                          { label: 'Room' },
                          { label: 'Homeroom Teacher' },
                          { label: 'Enrolled Students', align: 'right' },
                        ],
                        rows: filteredClasses.map((c) => [
                          `${c.name} - ${c.section}`,
                          c.roomNumber,
                          c.classTeacherName || 'Unassigned',
                          String(c.studentCount ?? 0),
                        ]),
                      },
                    ],
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F172A] text-xs font-semibold hover:border-[#1E3A8A]"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Sections</span>
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Class &amp; Section</th>
                  <th className="px-4 py-3 font-semibold">Room</th>
                  <th className="px-4 py-3 font-semibold">Assigned Class Teacher</th>
                  <th className="px-4 py-3 text-right font-semibold">Enrolled Students</th>
                  <th className="px-4 py-3 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredClasses.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50 dark:hover:bg-slate-900/40">
                    <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">
                      {c.name} - {c.section}
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums">{c.roomNumber}</td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      {c.classTeacherName || <span className="text-slate-400">Unassigned</span>}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3.5 h-3.5 text-slate-400" />
                        {c.studentCount ?? 0}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setClassFilter(String(c.id));
                          setPage(1);
                          setActiveTab('student-directory');
                        }}
                        className="text-xs font-semibold text-[#1E3A8A] dark:text-amber-400 hover:underline"
                      >
                        View Roster
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'notices' && <NoticeBoardView user={user} />}
      {activeTab === 'calendar' && <SchoolCalendarView user={user} />}
      {activeTab === 'mva-campus' && <MvaCampusGuideView settings={settings} />}

      {/* COMPREHENSIVE EDIT STUDENT MODAL */}
      {editingStudent && (
        <StudentEditModal
          student={editingStudent}
          classes={classes}
          onClose={() => setEditingStudent(null)}
          onSaved={async ({ shifted, studentName, toClass }) => {
            setEditingStudent(null);
            setLastIssuedCred(null);
            setDirToast(
              shifted
                ? `Updated ${studentName} and shifted class to ${toClass || 'destination class'} (prior records preserved).`
                : `Saved complete profile for ${studentName}.`
            );
            setTimeout(() => setDirToast(''), 4500);
            await Promise.all([loadStudents(), loadClasses()]);
          }}
        />
      )}

      {/* SHIFT / SEGREGATE STUDENT CLASS MODAL */}
      {shiftTargets.length > 0 && (
        <ShiftClassModal
          students={shiftTargets}
          classes={classes}
          onClose={() => setShiftTargets([])}
          onShifted={async ({ count, targetClassName }) => {
            setShiftTargets([]);
            setSelectedIds([]);
            setLastIssuedCred(null);
            setDirToast(
              `Shifted ${count} student${count === 1 ? '' : 's'} to ${targetClassName} with all previous academic records preserved.`
            );
            setTimeout(() => setDirToast(''), 5000);
            await Promise.all([loadStudents(), loadClasses()]);
          }}
        />
      )}

      {/* COMPREHENSIVE STUDENT DOSSIER DRAWER */}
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
                    setEditingStudent(target);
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
                    setShiftTargets([target]);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-300 dark:border-indigo-700 text-xs font-semibold text-indigo-700 dark:text-indigo-300"
                >
                  <ArrowRightLeft className="w-3.5 h-3.5" />
                  <span>Shift Class</span>
                </button>
                <button
                  type="button"
                  onClick={() => openCredModal(inspectStudent)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>Set Login</span>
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
                <button
                  type="button"
                  onClick={() => setInspectStudent(null)}
                  className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <StudentDossierCards student={inspectStudent} classHistory={inspectHistory} compact />
          </div>
        </div>
      )}

      {/* BULK CSV IMPORT MODAL */}
      {bulkOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-6 my-8 shadow-xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-[#1E3A8A] dark:text-amber-400" />
                <h3 className="text-sm font-bold">Bulk Student CSV Import (Comprehensive Fields)</h3>
              </div>
              <button
                type="button"
                onClick={() => setBulkOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleBulkCsvSubmit} className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer hover:border-[#1E3A8A]">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Load .CSV File</span>
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        setCsvText(await f.text());
                      }
                    }}
                  />
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setCsvText(
                      'Full Name,Class,School ID,Roll Number,Father Name,Guardian Phone,Gender,DOB,TC Number,Previous School,Address,City,State,PIN Code,Student Mode\n' +
                        'Rohan Sharma,Class 10 - A,,,Rajesh Sharma,+91 98265 44110,Male,2011-08-14,TC/2026/0811,St. Teresa Convent Burhanpur,45 Lalbagh Road,Burhanpur,Madhya Pradesh,450331,Day Scholar\n' +
                        'Ananya Joshi,Class 10 - A,,,Vikram Joshi,+91 98265 44111,Female,2011-09-22,,,18 Shanwara Gate,Burhanpur,Madhya Pradesh,450331,Hostel Boarder'
                    )
                  }
                  className="text-xs font-semibold text-[#1E3A8A] dark:text-amber-400 hover:underline"
                >
                  Load Sample CSV Template
                </button>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Fallback Class (used when Class column is blank)
                </label>
                <select
                  value={bulkClassId || form.classId}
                  onChange={(e) => setBulkClassId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} - {c.section}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  CSV Data (Required: Full Name; Supported: Class, School ID, Portal Password, Admission Number, Roll Number, Father Name, Mother Name, Guardian Phone, Gender, Blood Group, Category, DOB, TC Number, TC Issue Date, TC Status, Previous School, Previous Board, Address, City, State, PIN Code, Permanent Address, Student Mode, APAAR ID, PEN, Samagra ID)
                </label>
                <textarea
                  rows={8}
                  value={csvText}
                  onChange={(e) => setCsvText(e.target.value)}
                  placeholder="Paste CSV rows here..."
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                />
              </div>

              {bulkErr && (
                <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300">
                  {bulkErr}
                </div>
              )}

              {bulkResult && (
                <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 p-3.5 text-xs space-y-1.5">
                  <div className="font-bold text-emerald-900 dark:text-emerald-200">
                    Imported {bulkResult.imported} student(s) · Skipped {bulkResult.skipped}
                  </div>
                  {bulkResult.errors.length > 0 && (
                    <ul className="list-disc pl-4 text-amber-800 dark:text-amber-300 space-y-0.5">
                      {bulkResult.errors.map((err, i) => (
                        <li key={i}>{err}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setBulkOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={bulkImporting}
                  className="px-5 py-2 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold disabled:opacity-60"
                >
                  {bulkImporting ? 'Importing...' : 'Import Students'}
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
          confirmDelete?.mode === 'all'
            ? 'Delete All Students & Records?'
            : confirmDelete?.mode === 'bulk'
            ? `Delete ${selectedIds.length} Selected Student(s)?`
            : `Delete Student ${confirmDelete?.student?.schoolId}?`
        }
        description={
          confirmDelete?.mode === 'all'
            ? 'This will permanently delete ALL students and all linked student records (fees, marks, attendance, remarks, activities, and student portal logins). Classes and teachers remain intact.'
            : confirmDelete?.mode === 'bulk'
            ? `This will permanently remove ${selectedIds.length} selected student record(s), their portal login accounts, fees, marks, and attendance.`
            : `This will permanently remove ${confirmDelete?.student?.fullName} (${confirmDelete?.student?.schoolId}) and all linked student records.`
        }
        confirmLabel={
          confirmDelete?.mode === 'all'
            ? 'Delete All Students'
            : confirmDelete?.mode === 'bulk'
            ? `Delete ${selectedIds.length} Students`
            : 'Delete Student'
        }
        onConfirm={executeStudentDelete}
        onCancel={() => !deleting && setConfirmDelete(null)}
      />

      {/* STUDENT PORTAL LOGIN CREDENTIALS MODAL */}
      {credModalStudent && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-6 shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#1E3A8A] dark:text-amber-400" />
                <h3 className="text-sm font-bold">Set Student Portal Login &amp; Password</h3>
              </div>
              <button
                type="button"
                onClick={() => setCredModalStudent(null)}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveStudentCreds} className="mt-4 space-y-4">
              <div className="text-xs text-slate-600 dark:text-slate-300">
                Configuring portal login for <strong>{credModalStudent.fullName}</strong> ({credModalStudent.className}).
              </div>
              {credError && (
                <div className="rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                  {credError}
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Student Login Username / School ID *
                </label>
                <input
                  type="text"
                  required
                  value={credUsername}
                  onChange={(e) => setCredUsername(e.target.value)}
                  placeholder="e.g. 14772 or MVA15613"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Updates both the student’s login username and official School ID.
                </p>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    {credModalStudent.hasPortalPassword
                      ? 'New Password (leave blank to keep current)'
                      : 'Assign Portal Password * (min 2 characters)'}
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setCredPassword(generateRandomPass());
                      setCredShowPass(true);
                    }}
                    className="text-[11px] font-semibold text-[#1E3A8A] dark:text-amber-400 hover:underline"
                  >
                    Generate
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={credShowPass ? 'text' : 'password'}
                    required={!credModalStudent.hasPortalPassword}
                    value={credPassword}
                    onChange={(e) => setCredPassword(e.target.value)}
                    placeholder={credModalStudent.hasPortalPassword ? 'Leave blank to keep existing password' : 'Enter password (min 2 chars)'}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-3 pr-9 py-2 text-xs font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setCredShowPass((s) => !s)}
                    aria-label={credShowPass ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600"
                  >
                    {credShowPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={credRequireChange}
                  onChange={(e) => setCredRequireChange(e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span>Require student to change password on next login</span>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCredModalStudent(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={credSaving}
                  className="px-4 py-2 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold disabled:opacity-60"
                >
                  {credSaving ? 'Saving...' : 'Save Student Credentials'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </PortalLayout>
  );
};
