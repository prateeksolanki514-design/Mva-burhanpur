import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowRightLeft,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Cpu,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  History,
  Image,
  KeyRound,
  Landmark,
  Link2,
  Megaphone,
  MessageSquare,
  Plus,
  Printer,
  Search,
  Trash2,
  Upload,
  Users,
  Video,
  X,
} from 'lucide-react';
import { AuthUser, ClassItem, ExamItem, MarkRecord, SchoolSettings, StudentRecord, SubjectItem } from '../types';
import { apiFetch } from '../lib/api';
import { printCredentialSlip, printStructuredReport, printStudentDossier, printStudentIdCard } from '../lib/printDocuments';
import { StudentDossierCards } from './StudentDossierCards';
import { FamilyPortal } from './FamilyPortal';
import { BulkActionBar } from './BulkActionBar';
import { ConfirmDialog } from './ConfirmDialog';
import { LargeFileUploader } from './LargeFileUploader';
import { UploadedFileResult, resolveAttachmentHref } from '../lib/fileUploadClient';
import { MvaCampusGuideView } from './MvaCampusGuideView';
import { ChronosphereTeacherPanel } from './ChronosphereFeedbackSection';
import { PortalLayout, NavTab } from './PortalLayout';
import {
  ExamTimetableView,
  GalleryView,
  HomeworkAndNotesView,
  MessagesView,
  NoticeBoardView,
  TimetableView,
} from './SharedCampusViews';

interface TeacherPortalProps {
  user: AuthUser;
  settings: SchoolSettings | null;
  onLogout: () => void;
  darkMode: boolean;
  onToggleDark: () => void;
  externalTabRequest?: { tab: string; searchTerm?: string; nonce: number } | null;
}

export const TeacherPortal: React.FC<TeacherPortalProps> = ({
  user,
  settings,
  onLogout,
  darkMode,
  onToggleDark,
  externalTabRequest,
}) => {
  const [activeTab, setActiveTab] = useState('overview');
  const [dash, setDash] = useState<any>(null);
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [rosterSearch, setRosterSearch] = useState('');

  // Attendance register
  const [attDate, setAttDate] = useState(new Date().toISOString().slice(0, 10));
  const [attRoster, setAttRoster] = useState<any[]>([]);
  const [attSaved, setAttSaved] = useState(false);

  // Bulk import state
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<any>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  // Bulk import handler
  const handleBulkImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    setImportResult(null);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      let binary = '';
      for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
      const res = await apiFetch('/api/teacher/attendance/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          classId: Number(selectedClassId),
          fileName: file.name,
          contentBase64: btoa(binary),
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setImportResult({ error: d.error || 'Attendance import failed.' });
        return;
      }
      setImportResult(d);
      const singleDate =
        d.dateRange && d.dateRange.from === d.dateRange.to ? d.dateRange.from : null;
      if (singleDate) setAttDate(singleDate);
      await loadAttendance(singleDate || undefined);
    } finally {
      setImporting(false);
      e.target.value = '';
    }
  };

  const downloadSample = () => {
    const date = attDate || new Date().toISOString().slice(0, 10);
    const rows = attRoster.length
      ? attRoster.map((r) => `${r.studentSchoolId},${date},Present,`)
      : ['14772,2026-12-20,Present,', '11832,2026-12-21,Absent,Medical', 'MVA15613,2026-12-22,Late,Bus delay'];
    const csv = ['Student ID,Date,Status,Note', ...rows].join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'attendance_sample.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  // Marks & CSV
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [exams, setExams] = useState<ExamItem[]>([]);
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [selectedClassId, setSelectedClassId] = useState(String(user.assignedClassId || 1));
  const [selectedSubjectId, setSelectedSubjectId] = useState('1');
  const [selectedExamId, setSelectedExamId] = useState('1');
  const [marksList, setMarksList] = useState<MarkRecord[]>([]);
  const [marksMode, setMarksMode] = useState<'individual' | 'csv'>('individual');
  const [indStudentId, setIndStudentId] = useState('');
  const [indMarks, setIndMarks] = useState('88');
  const [indMax, setIndMax] = useState('100');
  const [indRemark, setIndRemark] = useState('');
  const [csvText, setCsvText] = useState(
    'Student ID,Subject,Exam,Marks,Max Marks,Remark\n14772,Mathematics,Pre-Board Examination 2026,95,100,Excellent analytical precision\n11832,Mathematics,Pre-Board Examination 2026,89,100,Strong improvement'
  );
  const [csvResult, setCsvResult] = useState('');

  // Student Drawer
  const [selectedStudent, setSelectedStudent] = useState<StudentRecord | null>(null);
  const [studentOverview, setStudentOverview] = useState<any>(null);
  const [remarkCat, setRemarkCat] = useState('Academic');
  const [remarkPrio, setRemarkPrio] = useState('Medium Priority');
  const [remarkNote, setRemarkNote] = useState('');
  const [actTitle, setActTitle] = useState('');
  const [actDesc, setActDesc] = useState('');
  const [actMedia, setActMedia] = useState<UploadedFileResult | null>(null);
  const [perfTitle, setPerfTitle] = useState('');
  const [perfDesc, setPerfDesc] = useState('');
  const [perfWebUrl, setPerfWebUrl] = useState('');
  const [perfVideo, setPerfVideo] = useState<UploadedFileResult | null>(null);
  const [chronoPreselectStudentId, setChronoPreselectStudentId] = useState<number | null>(null);

  const [selectedMarkIds, setSelectedMarkIds] = useState<number[]>([]);
  const [confirmTeacherDelete, setConfirmTeacherDelete] = useState<{
    kind: 'mark' | 'marks-bulk' | 'remark' | 'activity' | 'performance-video';
    id?: number;
    label?: string;
  } | null>(null);
  const [deletingItem, setDeletingItem] = useState(false);

  // Student Portal Login Credential Management (Class Teacher scoped to assigned class)
  const [credModalStudent, setCredModalStudent] = useState<StudentRecord | null>(null);
  const [credUsername, setCredUsername] = useState('');
  const [credPassword, setCredPassword] = useState('');
  const [credShowPass, setCredShowPass] = useState(true);
  const [credRequireChange, setCredRequireChange] = useState(false);
  const [credSaving, setCredSaving] = useState(false);
  const [credError, setCredError] = useState('');
  const [portalStudent, setPortalStudent] = useState<StudentRecord | null>(null);
  const [portalPreviewKey, setPortalPreviewKey] = useState(0);
  const [credToast, setCredToast] = useState<{
    message: string;
    fullName?: string;
    username?: string;
    password?: string;
    className?: string;
  } | null>(null);

  useEffect(() => {
    if (externalTabRequest) {
      setActiveTab(externalTabRequest.tab);
      if (externalTabRequest.searchTerm) {
        setRosterSearch(externalTabRequest.searchTerm);
      }
    }
  }, [externalTabRequest]);

  const loadDashboard = async () => {
    const [dRes, sRes, eRes, cRes] = await Promise.all([
      apiFetch('/api/teacher/dashboard'),
      apiFetch('/api/admin/subjects'),
      apiFetch('/api/exams'),
      apiFetch('/api/admin/classes'),
    ]);
    if (dRes.ok) {
      const d = await dRes.json();
      setDash(d);
      const roster: StudentRecord[] = d.students || [];
      setStudents(roster);
      if (roster.length && !indStudentId) {
        setIndStudentId(String(roster[0].id));
      }
      if (roster.length >= 2) {
        setCsvText((prev) =>
          prev.includes('\n14772,')
            ? `Student ID,Subject,Exam,Marks,Max Marks,Remark\n${roster[0].schoolId},Mathematics,Pre-Board Examination 2026,95,100,Excellent analytical precision\n${roster[1].schoolId},Mathematics,Pre-Board Examination 2026,89,100,Strong improvement`
            : prev
        );
      }
    }
    if (sRes.ok) setSubjects(await sRes.json());
    if (eRes.ok) setExams(await eRes.json());
    if (cRes.ok) setClasses(await cRes.json());
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const loadAttendance = async (dateOverride?: string) => {
    const res = await apiFetch(`/api/teacher/attendance?classId=${selectedClassId}&date=${dateOverride || attDate}`);
    if (res.ok) {
      const d = await res.json();
      setAttRoster(d.roster || []);
    }
  };

  useEffect(() => {
    if (activeTab === 'teacher-attendance') loadAttendance();
  }, [activeTab, selectedClassId, attDate]);

  const loadMarks = async () => {
    const res = await apiFetch(`/api/teacher/marks?classId=${selectedClassId}&subjectId=${selectedSubjectId}&examId=${selectedExamId}`);
    if (res.ok) setMarksList(await res.json());
  };

  useEffect(() => {
    if (activeTab === 'marks') {
      setSelectedMarkIds([]);
      loadMarks();
    }
  }, [activeTab, selectedClassId, selectedSubjectId, selectedExamId]);

  const toggleSelectMark = (id: number) =>
    setSelectedMarkIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  const toggleSelectAllMarks = () =>
    setSelectedMarkIds((prev) => (prev.length === marksList.length ? [] : marksList.map((m) => m.id)));

  const executeTeacherDelete = async () => {
    if (!confirmTeacherDelete) return;
    setDeletingItem(true);
    try {
      if (confirmTeacherDelete.kind === 'mark' && confirmTeacherDelete.id) {
        const res = await apiFetch(`/api/teacher/marks/${confirmTeacherDelete.id}`, { method: 'DELETE' });
        if (res.ok) {
          setSelectedMarkIds((prev) => prev.filter((id) => id !== confirmTeacherDelete.id));
          setConfirmTeacherDelete(null);
          await loadMarks();
        }
      } else if (confirmTeacherDelete.kind === 'marks-bulk' && selectedMarkIds.length > 0) {
        const res = await apiFetch('/api/teacher/marks/bulk-delete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ids: selectedMarkIds }),
        });
        if (res.ok) {
          setSelectedMarkIds([]);
          setConfirmTeacherDelete(null);
          await loadMarks();
        }
      } else if (confirmTeacherDelete.kind === 'remark' && confirmTeacherDelete.id) {
        const res = await apiFetch(`/api/teacher/remarks/${confirmTeacherDelete.id}`, { method: 'DELETE' });
        if (res.ok && selectedStudent) {
          setConfirmTeacherDelete(null);
          await openStudentDrawer(selectedStudent);
        }
      } else if (confirmTeacherDelete.kind === 'activity' && confirmTeacherDelete.id) {
        const res = await apiFetch(`/api/teacher/activities/${confirmTeacherDelete.id}`, { method: 'DELETE' });
        if (res.ok && selectedStudent) {
          setConfirmTeacherDelete(null);
          await openStudentDrawer(selectedStudent);
        }
      } else if (confirmTeacherDelete.kind === 'performance-video' && confirmTeacherDelete.id) {
        const res = await apiFetch(`/api/teacher/performance-videos/${confirmTeacherDelete.id}`, { method: 'DELETE' });
        if (res.ok && selectedStudent) {
          setConfirmTeacherDelete(null);
          await openStudentDrawer(selectedStudent);
        }
      }
    } finally {
      setDeletingItem(false);
    }
  };

  const openStudentDrawer = async (st: StudentRecord) => {
    setSelectedStudent(st);
    const res = await apiFetch(`/api/students/${st.id}/overview`);
    if (res.ok) {
      const ov = await res.json();
      setStudentOverview(ov);
      if (ov?.student) {
        setSelectedStudent((prev) =>
          prev && prev.id === st.id
            ? {
                ...prev,
                ...ov.student,
                shiftRelation: prev.shiftRelation ?? st.shiftRelation,
                latestShift: prev.latestShift ?? st.latestShift,
              }
            : prev
        );
      }
    }
  };

  const renderShiftBadge = (st: {
    shiftRelation?: string;
    latestShift?: { fromClassName?: string; toClassName?: string } | null;
  }) => {
    if (st.shiftRelation === 'SHIFTED_IN') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-blue-50 text-[#1E3A8A] border border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-900">
          <ArrowRightLeft className="w-2.5 h-2.5" />
          Shifted In{st.latestShift?.fromClassName ? ` from ${st.latestShift.fromClassName}` : ''}
        </span>
      );
    }
    if (st.shiftRelation === 'SHIFTED_OUT') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-900">
          <ArrowRightLeft className="w-2.5 h-2.5" />
          Shifted Out{st.latestShift?.toClassName ? ` to ${st.latestShift.toClassName}` : ''}
        </span>
      );
    }
    return null;
  };

  const openStudentCredModal = (st: StudentRecord) => {
    setCredModalStudent(st);
    setCredUsername(st.schoolId);
    setCredPassword('');
    setCredShowPass(true);
    setCredRequireChange(Boolean(st.mustChangePassword));
    setCredError('');
  };

  const generateStudentPassword = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
    const bytes = new Uint8Array(6);
    window.crypto.getRandomValues(bytes);
    let pass = 'MVA@';
    for (let i = 0; i < 6; i++) {
      pass += chars[bytes[i] % chars.length];
    }
    setCredPassword(pass);
    setCredShowPass(true);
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
        setCredError(d.error || 'Could not save student login credentials.');
        return;
      }
      const savedFullName = credModalStudent.fullName;
      const savedClassName = credModalStudent.className;
      if (selectedStudent && selectedStudent.id === credModalStudent.id) {
        setSelectedStudent({
          ...selectedStudent,
          schoolId: d.schoolId || cleanUsername,
          hasPortalPassword: true,
          portalAccountStatus: 'ACTIVE',
          mustChangePassword: credRequireChange,
        });
      }
      setCredModalStudent(null);
      setCredPassword('');
      setCredToast({
        message: cleanPass
          ? `Student login credentials saved for ${savedFullName} (${d.schoolId || cleanUsername}).`
          : `Student login username updated to ${d.schoolId || cleanUsername} for ${savedFullName}.`,
        fullName: savedFullName,
        username: d.schoolId || cleanUsername,
        password: cleanPass || undefined,
        className: savedClassName,
      });
      await loadDashboard();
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
      setCredToast({
        message:
          nextStatus === 'ACTIVE'
            ? `Student portal login enabled for ${st.fullName} (${st.schoolId}).`
            : `Student portal login disabled for ${st.fullName} (${st.schoolId}).`,
      });
      await loadDashboard();
    }
  };

  const saveIndividualMark = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/teacher/marks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        studentId: Number(indStudentId),
        subjectId: Number(selectedSubjectId),
        examId: Number(selectedExamId),
        marksObtained: Number(indMarks),
        maxMarks: Number(indMax),
        remark: indRemark,
      }),
    });
    setIndRemark('');
    loadMarks();
    loadDashboard();
  };

  const handleCsvImport = async () => {
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const dataRows = lines.slice(1).map((line) => {
      const [studentSchoolId, subjectName, examTitle, marks, maxMarks, remark] = line.split(',').map((c) => c.trim());
      return {
        studentSchoolId,
        subjectName,
        examTitle,
        marks: Number(marks),
        maxMarks: Number(maxMarks || 100),
        remark: remark || '',
      };
    });
    const res = await apiFetch('/api/teacher/marks/csv', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rows: dataRows }),
    });
    const d = await res.json();
    setCsvResult(`Imported ${d.imported || 0} student mark records cleanly.`);
    loadMarks();
  };

  const saveAttendance = async () => {
    await apiFetch('/api/teacher/attendance', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        classId: Number(selectedClassId),
        date: attDate,
        records: attRoster.map((r) => ({ studentId: r.studentId, status: r.status, note: r.note })),
      }),
    });
    setAttSaved(true);
    setTimeout(() => setAttSaved(false), 3000);
  };

  const saveRemark = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudent || !remarkNote.trim()) return;
    await apiFetch('/api/teacher/remarks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        studentId: selectedStudent.id,
        category: remarkCat,
        priority: remarkPrio,
        note: remarkNote,
      }),
    });
    setRemarkNote('');
    openStudentDrawer(selectedStudent);
  };

  const saveActivityReel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudent || !actTitle.trim()) return;
    await apiFetch(`/api/teacher/students/${selectedStudent.id}/activities`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: actTitle,
        description: actDesc,
        mediaUrl: actMedia?.url || '/src/assets/images/gallery_science_fair_1796037003790.jpg',
        mediaType: actMedia?.mimeType?.startsWith('video/') ? 'video' : 'image',
      }),
    });
    setActTitle('');
    setActDesc('');
    setActMedia(null);
    openStudentDrawer(selectedStudent);
  };

  const savePerformanceVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudent || !perfTitle.trim() || (!perfVideo && !perfWebUrl.trim())) return;
    const res = await apiFetch(`/api/teacher/students/${selectedStudent.id}/performance-videos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: perfTitle.trim(),
        description: perfDesc.trim(),
        webUrl: perfWebUrl.trim(),
        mediaUrl: perfVideo?.url || '',
        mediaType: 'video',
        fileName: perfVideo?.fileName || '',
        mimeType: perfVideo?.mimeType || '',
        sizeBytes: perfVideo?.sizeBytes || 0,
      }),
    });
    if (res.ok) {
      setPerfTitle('');
      setPerfDesc('');
      setPerfWebUrl('');
      setPerfVideo(null);
      await openStudentDrawer(selectedStudent);
    }
  };

  const exportRosterCsv = async () => {
    const res = await apiFetch(`/api/admin/students/export?search=${encodeURIComponent(rosterSearch)}`);
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mva_class_roster.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filteredStudents = students.filter(
    (s) =>
      !rosterSearch.trim() ||
      s.fullName.toLowerCase().includes(rosterSearch.toLowerCase()) ||
      s.schoolId.toLowerCase().includes(rosterSearch.toLowerCase())
  );

  const tabs: NavTab[] = [
    { id: 'overview', label: 'Teacher Home', icon: <Activity className="w-4 h-4" /> },
    { id: 'class-students', label: 'Class Students', icon: <Users className="w-4 h-4" /> },
    { id: 'teacher-attendance', label: 'Attendance', icon: <ClipboardCheck className="w-4 h-4" /> },
    { id: 'marks', label: 'Marks & CSV', icon: <FileSpreadsheet className="w-4 h-4" /> },
    { id: 'chronosphere', label: 'Chronosphere Feedback', icon: <Cpu className="w-4 h-4" /> },
    { id: 'homework', label: 'Homework', icon: <BookOpen className="w-4 h-4" /> },
    { id: 'notes', label: 'Notes Library', icon: <FileText className="w-4 h-4" /> },
    { id: 'exams', label: 'Exam Timetable', icon: <Calendar className="w-4 h-4" /> },
    { id: 'timetable', label: 'Class Timetable', icon: <Clock className="w-4 h-4" /> },
    { id: 'messages', label: 'Student & Family Messages', icon: <MessageSquare className="w-4 h-4" /> },
    { id: 'notices', label: 'Notice Board', icon: <Megaphone className="w-4 h-4" /> },
    { id: 'gallery', label: 'Campus Gallery', icon: <Image className="w-4 h-4" /> },
    { id: 'mva-campus', label: 'MVA Campus Guide', icon: <Landmark className="w-4 h-4" /> },
  ];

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
          setActiveTab('class-students');
          setRosterSearch(payload.schoolId);
        }
      }}
    >
      {/* TEACHER HOME */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
                Welcome, {user.fullName}
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                Homeroom Section: <strong>{dash?.classInfo ? `${dash.classInfo.name} - ${dash.classInfo.section}` : 'Class 10 - A'}</strong> · Room {dash?.classInfo?.roomNumber || '201'}
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                printStructuredReport(settings, {
                  title: `Homeroom Class Summary — ${dash?.classInfo ? `${dash.classInfo.name} - ${dash.classInfo.section}` : 'Class'}`,
                  badge: 'FACULTY SUMMARY',
                  subtitle: `Class Teacher: ${user.fullName} · Room ${dash?.classInfo?.roomNumber || '201'}`,
                  summaryFields: [
                    ['Class Students', String(students.length)],
                    ['Recorded Marks', String(dash?.marks?.length || 0)],
                    ['Active Assignments', String(dash?.homework?.length || 0)],
                    ['Active Notices', String(dash?.notices?.length || 0)],
                  ],
                  tables: [
                    {
                      heading: 'Class Student Roster Preview',
                      columns: [
                        { label: 'Roll' },
                        { label: 'School ID' },
                        { label: 'Student Name' },
                        { label: 'Attendance', align: 'right' },
                        { label: 'Avg Score', align: 'right' },
                      ],
                      rows: students.slice(0, 40).map((s) => [
                        String(s.rollNumber),
                        s.schoolId,
                        s.fullName,
                        `${s.attendanceRate}%`,
                        `${s.avgScore}%`,
                      ]),
                    },
                  ],
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F172A] text-xs font-semibold hover:border-[#1E3A8A] shrink-0 self-start sm:self-auto"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Class Summary</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5">
              <div className="text-xs text-slate-500">Class Students</div>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#1E3A8A] dark:text-amber-400">
                {students.length}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5">
              <div className="text-xs text-slate-500">Recorded Marks</div>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums">
                {dash?.marks?.length || 0}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5">
              <div className="text-xs text-slate-500">Active Assignments</div>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums">
                {dash?.homework?.length || 0}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5">
              <div className="text-xs text-slate-500">Active Notices</div>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                {dash?.notices?.length || 0}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <button
              type="button"
              onClick={() => setActiveTab('class-students')}
              className="text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 hover:border-[#1E3A8A] transition-colors"
            >
              <div className="text-sm font-bold">Manage Roster</div>
              <p className="text-xs text-slate-500 mt-1">Click any student row to open their account, upload activity reels &amp; enter marks</p>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('teacher-attendance')}
              className="text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 hover:border-[#1E3A8A] transition-colors"
            >
              <div className="text-sm font-bold">Open Register</div>
              <p className="text-xs text-slate-500 mt-1">Mark daily Present, Absent, Late, or Holiday with instant student portal alerts</p>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('marks')}
              className="text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 hover:border-[#1E3A8A] transition-colors"
            >
              <div className="text-sm font-bold">Enter Marks &amp; CSV</div>
              <p className="text-xs text-slate-500 mt-1">Publish individual subject marks or bulk-import CSV results</p>
            </button>
          </div>
        </div>
      )}

      {/* CLASS STUDENTS ROSTER */}
      {activeTab === 'class-students' && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight">My Assigned Class Roster &amp; Student Logins</h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                Set or update student portal usernames &amp; passwords for your class, enter marks, remarks, or upload activity media
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={rosterSearch}
                  onChange={(e) => setRosterSearch(e.target.value)}
                  placeholder="Filter by ID or Name..."
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-xs"
                />
              </div>
              <button
                type="button"
                onClick={() =>
                  printStructuredReport(settings, {
                    title: `Class Roster — ${dash?.classInfo ? `${dash.classInfo.name} - ${dash.classInfo.section}` : 'Assigned Class'}`,
                    badge: 'CLASS ROSTER',
                    subtitle: `Class Teacher: ${user.fullName} · Matching Students: ${filteredStudents.length}`,
                    tables: [
                      {
                        columns: [
                          { label: 'Roll' },
                          { label: 'School ID' },
                          { label: 'Student Name' },
                          { label: 'Father / Guardian' },
                          { label: 'Phone' },
                          { label: 'Attendance', align: 'right' },
                          { label: 'Avg Score', align: 'right' },
                        ],
                        rows: filteredStudents.map((st) => [
                          String(st.rollNumber),
                          st.schoolId,
                          st.fullName,
                          st.fatherName,
                          st.guardianPhone,
                          `${st.attendanceRate}%`,
                          `${st.avgScore}%`,
                        ]),
                      },
                    ],
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Roster</span>
              </button>
              <button
                type="button"
                onClick={exportRosterCsv}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV</span>
              </button>
            </div>
          </div>

          {credToast && (
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-xs text-emerald-800 dark:text-emerald-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{credToast.message}</span>
                {credToast.password && (
                  <code className="font-mono px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800">
                    {credToast.username} / {credToast.password}
                  </code>
                )}
              </div>
              <div className="flex items-center gap-2">
                {credToast.password && credToast.username && credToast.fullName && (
                  <button
                    type="button"
                    onClick={() =>
                      printCredentialSlip(settings, {
                        roleLabel: 'Student Portal',
                        fullName: credToast.fullName!,
                        username: credToast.username!,
                        password: credToast.password!,
                        extra: `Class: ${credToast.className || 'Assigned Class'} · Issued by Class Teacher (${user.fullName})`,
                      })
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-emerald-700 bg-white dark:bg-slate-900 text-emerald-800 dark:text-emerald-300 font-semibold"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print Credential Slip</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setCredToast(null)}
                  className="p-1 rounded hover:bg-emerald-100 dark:hover:bg-emerald-900/40"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Roll / Login Username</th>
                  <th className="px-4 py-3 font-semibold">Student Account &amp; Details</th>
                  <th className="px-4 py-3 font-semibold">Guardian &amp; Phone</th>
                  <th className="px-4 py-3 font-semibold">Portal Login</th>
                  <th className="px-4 py-3 text-right font-semibold">Attendance</th>
                  <th className="px-4 py-3 text-right font-semibold">Avg Score</th>
                  <th className="px-4 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredStudents.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                      No students enrolled in this class section yet.
                    </td>
                  </tr>
                ) : (
                  filteredStudents.map((st) => {
                    const isDisabled = st.portalAccountStatus === 'DISABLED';
                    const hasPass = Boolean(st.hasPortalPassword);
                    return (
                      <tr
                        key={st.id}
                        onClick={() => openStudentDrawer(st)}
                        className="hover:bg-slate-50 dark:hover:bg-slate-900/50 cursor-pointer"
                      >
                        <td className="px-4 py-3 font-mono tabular-nums">
                          Roll {st.rollNumber}
                          <span className="block text-[#1E3A8A] dark:text-amber-400 font-semibold">{st.schoolId}</span>
                        </td>
                        <td className="px-4 py-3 font-semibold">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span>{st.fullName}</span>
                            {renderShiftBadge(st)}
                          </div>
                          <span className="block text-[11px] font-normal text-slate-500">
                            {st.className} · {st.studentMode || 'Day Scholar'} · {st.bloodGroup}
                          </span>
                          {st.latestShift && (
                            <span className="block text-[10px] font-normal text-indigo-600 dark:text-indigo-300">
                              Transfer History: {st.latestShift.fromClassName} → {st.latestShift.toClassName}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {st.fatherName}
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
                        <td className="px-4 py-3 text-right font-mono tabular-nums">{st.attendanceRate}%</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold">{st.avgScore}%</td>
                        <td
                          className="px-4 py-3 text-right whitespace-nowrap space-x-3"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => setPortalStudent(st)}
                            className="inline-flex items-center gap-1 font-semibold text-indigo-700 dark:text-indigo-300 hover:underline"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Edit Details</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openStudentCredModal(st)}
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
                            onClick={() => openStudentDrawer(st)}
                            className="font-semibold text-slate-600 dark:text-slate-300 hover:underline"
                          >
                            Details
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

      {/* DAILY ATTENDANCE REGISTER */}
      {activeTab === 'teacher-attendance' && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Daily Attendance Register</h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                Student &amp; Family portal accounts are automatically notified when marked Absent or Late
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="date"
                value={attDate}
                onChange={(e) => setAttDate(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              />
              <button
                type="button"
                onClick={() => setAttRoster((prev) => prev.map((r) => ({ ...r, status: 'Present' })))}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                Mark All Present
              </button>
              <button
                type="button"
                onClick={() => setAttRoster((prev) => prev.map((r) => ({ ...r, status: 'Holiday' })))}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                Mark Holiday
              </button>
              <button
                type="button"
                onClick={() =>
                  printStructuredReport(settings, {
                    title: `Daily Attendance Register (${attDate})`,
                    badge: 'ATTENDANCE REGISTER',
                    subtitle: `${dash?.classInfo ? `${dash.classInfo.name} - ${dash.classInfo.section}` : 'Class'} · Teacher: ${user.fullName}`,
                    summaryFields: [
                      ['Date', attDate],
                      ['Total Students', String(attRoster.length)],
                      ['Present', String(attRoster.filter((r) => r.status === 'Present').length)],
                      ['Absent / Late', String(attRoster.filter((r) => r.status === 'Absent' || r.status === 'Late').length)],
                    ],
                    tables: [
                      {
                        columns: [
                          { label: 'Roll' },
                          { label: 'School ID' },
                          { label: 'Student Name' },
                          { label: 'Status' },
                          { label: 'Remark' },
                        ],
                        rows: attRoster.map((r) => [
                          String(r.rollNumber),
                          r.studentSchoolId,
                          r.studentName,
                          r.status,
                          r.note || '—',
                        ]),
                      },
                    ],
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold hover:border-[#1E3A8A]"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Register</span>
              </button>
              <button
                type="button"
                onClick={saveAttendance}
                className="px-4 py-2 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold"
              >
                Save Register
              </button>
            </div>
          </div>

          {attSaved && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 dark:bg-emerald-950/40 dark:border-emerald-900 px-4 py-2.5 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4" />
              <span>Attendance register saved and portal alerts dispatched for Absent/Late entries.</span>
            </div>
          )}
          {!portalStudent && (
            <div className="rounded-2xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50/70 dark:bg-emerald-950/20 p-4 space-y-3">
              <div className="text-sm font-bold text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
                <Upload className="w-4 h-4" />
                <span>Teacher · Bulk Import Attendance for All Students</span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-300">
                Upload a CSV / TSV / XLSX / XLS / ODS file with columns: Student (School ID / Roll No / Name), Date, Status, Note.
                Existing dates per student are updated automatically; Absent/Late rows dispatch portal alerts.
              </p>
              <div className="flex flex-wrap items-center gap-2 mb-3">
                <input
                  ref={fileRef}
                  type="file"
                  accept=".csv,.tsv,.txt,.xlsx,.xlsm,.xls,.ods,.xlsb"
                  onChange={handleBulkImport}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={importing}
                  onClick={() => fileRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{importing ? 'Importing...' : 'Choose Attendance File'}</span>
                </button>
                <button
                  type="button"
                  onClick={downloadSample}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-300 text-xs font-semibold"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Sample CSV</span>
                </button>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                For each row: Student ID must match a student in your assigned class. The status must be Present/Absent/Late/Excused/Holiday.
              </p>
              {importResult?.error && (
                <div className="rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 px-3 py-2.5 text-xs text-rose-700 dark:text-rose-300">
                  {importResult.error}
                </div>
              )}
              {importResult && !importResult.error && (
                <div className="rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 px-3 py-2.5 space-y-1.5">
                  <div className="text-xs font-bold text-emerald-800 dark:text-emerald-200">
                    Imported {importResult.imported} row(s) from {importResult.format}
                    {importResult.dateRange && (
                      <span className="font-normal">
                        {' · '}
                        {importResult.dateRange.from === importResult.dateRange.to
                          ? importResult.dateRange.from
                          : `${importResult.dateRange.from} to ${importResult.dateRange.to}`}
                      </span>
                    )}
                    {importResult.skipped > 0 && ` · ${importResult.skipped} skipped`}
                  </div>
                  {importResult.unmatched?.length > 0 && (
                    <div className="text-xs text-rose-600 dark:text-rose-300">
                      Unmatched: {importResult.unmatched.slice(0, 5).join(', ')}
                      {importResult.unmatched.length > 5 && ` + ${importResult.unmatched.length - 5} more`}
                    </div>
                  )}
                  {importResult.errors.length > 0 && (
                    <ul className="text-[11px] text-rose-700 dark:text-rose-300 space-y-0.5">
                      {importResult.errors.map((msg: string, i: number) => (
                        <li key={i}>{msg}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Roll</th>
                  <th className="px-4 py-3 font-semibold">Student</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Note (Optional)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {attRoster.map((r, idx) => (
                  <tr key={r.studentId}>
                    <td className="px-4 py-2.5 font-mono tabular-nums">{r.rollNumber}</td>
                    <td className="px-4 py-2.5 font-semibold">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span>{r.studentName}</span>
                        <span className="font-mono text-slate-400 font-normal">({r.studentSchoolId})</span>
                        {renderShiftBadge(r)}
                      </div>
                    </td>
                    <td className="px-4 py-2.5">
                      <select
                        value={r.status}
                        onChange={(e) => {
                          const val = e.target.value;
                          setAttRoster((prev) => prev.map((row, i) => (i === idx ? { ...row, status: val } : row)));
                        }}
                        className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                      >
                        <option>Present</option>
                        <option>Absent</option>
                        <option>Late</option>
                        <option>Excused</option>
                        <option>Holiday</option>
                      </select>
                    </td>
                    <td className="px-4 py-2.5">
                      <input
                        type="text"
                        value={r.note || ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          setAttRoster((prev) => prev.map((row, i) => (i === idx ? { ...row, note: val } : row)));
                        }}
                        placeholder="Optional remark..."
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MARKS & CSV BULK IMPORT */}
      {activeTab === 'marks' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Marks Management</h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                Select Class → Subject → Exam to enter, edit, or bulk-import validated CSV results
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setMarksMode('individual')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${marksMode === 'individual' ? 'bg-white dark:bg-slate-900 shadow-sm' : ''}`}
                >
                  Individual Entry
                </button>
                <button
                  type="button"
                  onClick={() => setMarksMode('csv')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${marksMode === 'csv' ? 'bg-white dark:bg-slate-900 shadow-sm' : ''}`}
                >
                  CSV / Excel Bulk Import
                </button>
              </div>
              <button
                type="button"
                onClick={() =>
                  printStructuredReport(settings, {
                    title: 'Class Marks & Evaluation Register',
                    badge: 'MARKS REGISTER',
                    subtitle: `Records Listed: ${marksList.length}`,
                    tables: [
                      {
                        columns: [
                          { label: 'Student ID' },
                          { label: 'Student Name' },
                          { label: 'Subject' },
                          { label: 'Exam' },
                          { label: 'Marks', align: 'right' },
                          { label: 'Grade' },
                          { label: 'Remark' },
                        ],
                        rows: marksList.map((m) => [
                          m.studentSchoolId || '—',
                          m.studentName || '—',
                          m.subjectName,
                          m.examTitle,
                          `${m.marksObtained} / ${m.maxMarks}`,
                          m.grade,
                          m.remark || '—',
                        ]),
                      },
                    ],
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F172A] text-xs font-semibold hover:border-[#1E3A8A]"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Marks Sheet</span>
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">1. Class</label>
              <select value={selectedClassId} onChange={(e) => setSelectedClassId(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs">
                {classes.map((c) => <option key={c.id} value={c.id}>{c.name} - {c.section}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">2. Subject</label>
              <select value={selectedSubjectId} onChange={(e) => setSelectedSubjectId(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs">
                {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">3. Exam</label>
              <select value={selectedExamId} onChange={(e) => setSelectedExamId(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs">
                {exams.map((ex) => <option key={ex.id} value={ex.id}>{ex.title}</option>)}
              </select>
            </div>
          </div>

          {marksMode === 'individual' ? (
            <form onSubmit={saveIndividualMark} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-3">
              <div className="text-sm font-bold">4. Enter / Update Student Marks</div>
              <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
                <select value={indStudentId} onChange={(e) => setIndStudentId(e.target.value)} className="md:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs">
                  {students.map((s) => {
                    const tag =
                      s.shiftRelation === 'SHIFTED_IN'
                        ? ` [Shifted In${s.latestShift?.fromClassName ? ` from ${s.latestShift.fromClassName}` : ''}]`
                        : s.shiftRelation === 'SHIFTED_OUT'
                          ? ` [Shifted Out${s.latestShift?.toClassName ? ` to ${s.latestShift.toClassName}` : ''}]`
                          : '';
                    return (
                      <option key={s.id} value={s.id}>
                        {s.schoolId} · {s.fullName}{tag}
                      </option>
                    );
                  })}
                </select>
                <input type="number" required value={indMarks} onChange={(e) => setIndMarks(e.target.value)} placeholder="Obtained Marks" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs" />
                <input type="number" required value={indMax} onChange={(e) => setIndMax(e.target.value)} placeholder="Maximum Marks" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs" />
                <button type="submit" className="px-4 py-2 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold">
                  Save Marks
                </button>
              </div>
              <input type="text" value={indRemark} onChange={(e) => setIndRemark(e.target.value)} placeholder="Teacher Remark (Optional)" className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs" />
            </form>
          ) : (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-3">
              <div className="text-sm font-bold">CSV Bulk Import</div>
              <textarea
                rows={5}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
              />
              <div className="flex items-center justify-between">
                {csvResult ? <span className="text-xs font-semibold text-emerald-600">{csvResult}</span> : <span className="text-xs text-slate-400">Header: Student ID,Subject,Exam,Marks,Max Marks,Remark</span>}
                <button type="button" onClick={handleCsvImport} className="px-4 py-2 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold">
                  Import CSV Results
                </button>
              </div>
            </div>
          )}

          <BulkActionBar
            totalCount={marksList.length}
            selectedCount={selectedMarkIds.length}
            allSelected={marksList.length > 0 && selectedMarkIds.length === marksList.length}
            onToggleSelectAll={toggleSelectAllMarks}
            onClearSelection={() => setSelectedMarkIds([])}
            onBulkDelete={() => setConfirmTeacherDelete({ kind: 'marks-bulk' })}
            itemLabel="mark records"
          />

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-slate-500">
                <tr>
                  <th className="pl-4 pr-2 py-3 w-8">
                    <input
                      type="checkbox"
                      checked={marksList.length > 0 && selectedMarkIds.length === marksList.length}
                      onChange={toggleSelectAllMarks}
                      aria-label="Select all mark records"
                      className="rounded border-slate-300 dark:border-slate-600 accent-[#1E3A8A]"
                    />
                  </th>
                  <th className="px-4 py-3 font-semibold">Student</th>
                  <th className="px-4 py-3 font-semibold">Subject</th>
                  <th className="px-4 py-3 font-semibold">Exam</th>
                  <th className="px-4 py-3 text-right font-semibold">Marks</th>
                  <th className="px-4 py-3 font-semibold">Grade</th>
                  <th className="px-4 py-3 font-semibold">Remark</th>
                  <th className="px-4 py-3 text-right font-semibold">Delete</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {marksList.map((m) => (
                  <tr key={m.id}>
                    <td className="pl-4 pr-2 py-3">
                      <input
                        type="checkbox"
                        checked={selectedMarkIds.includes(m.id)}
                        onChange={() => toggleSelectMark(m.id)}
                        aria-label={`Select marks for ${m.studentName}`}
                        className="rounded border-slate-300 dark:border-slate-600 accent-[#1E3A8A]"
                      />
                    </td>
                    <td className="px-4 py-3 font-semibold">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span>{m.studentName}</span>
                        <span className="font-mono text-slate-400 font-normal">({m.studentSchoolId})</span>
                        {(() => {
                          const linked = students.find((s) => s.id === m.studentId);
                          return linked ? renderShiftBadge(linked) : null;
                        })()}
                      </div>
                    </td>
                    <td className="px-4 py-3">{m.subjectName}</td>
                    <td className="px-4 py-3">{m.examTitle}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{m.marksObtained} / {m.maxMarks}</td>
                    <td className="px-4 py-3 font-mono font-bold text-[#1E3A8A] dark:text-amber-400">{m.grade}</td>
                    <td className="px-4 py-3 text-slate-500">{m.remark}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setConfirmTeacherDelete({ kind: 'mark', id: m.id, label: `${m.studentName} (${m.subjectName})` })}
                        className="text-rose-500 hover:text-rose-700"
                        title="Delete Mark Entry"
                      >
                        <Trash2 className="w-3.5 h-3.5 inline" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'chronosphere' && (
        <ChronosphereTeacherPanel
          settings={settings}
          classes={classes}
          initialClassId={Number(selectedClassId)}
          preselectStudentId={chronoPreselectStudentId}
          onClearPreselectStudent={() => setChronoPreselectStudentId(null)}
        />
      )}
      {activeTab === 'homework' && <HomeworkAndNotesView user={user} mode="homework" classId={Number(selectedClassId)} />}
      {activeTab === 'notes' && <HomeworkAndNotesView user={user} mode="notes" classId={Number(selectedClassId)} />}
      {activeTab === 'exams' && <ExamTimetableView user={user} />}
      {activeTab === 'timetable' && <TimetableView classId={Number(selectedClassId)} user={user} classes={classes} />}
      {activeTab === 'messages' && <MessagesView user={user} />}
      {activeTab === 'notices' && <NoticeBoardView user={user} />}
      {activeTab === 'gallery' && <GalleryView user={user} />}
      {activeTab === 'mva-campus' && <MvaCampusGuideView settings={settings} />}

      {/* STUDENT DETAIL DRAWER */}
      {selectedStudent && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex justify-end">
          <div className="w-full max-w-2xl bg-white dark:bg-[#0F172A] h-full p-6 overflow-y-auto border-l border-slate-200 dark:border-slate-800 space-y-6">
            <div className="flex flex-wrap items-start justify-between pb-4 border-b border-slate-200 dark:border-slate-800 gap-2">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs text-[#1E3A8A] dark:text-amber-400">
                    {selectedStudent.schoolId} · {selectedStudent.className}
                  </span>
                  {renderShiftBadge(selectedStudent)}
                </div>
                <h3 className="text-lg font-bold mt-0.5">{selectedStudent.fullName}</h3>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPortalStudent(selectedStudent)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-indigo-300 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-800 dark:text-indigo-200 text-xs font-semibold hover:bg-indigo-100 dark:hover:bg-indigo-900/50"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Edit Details</span>
                </button>
                <button
                  type="button"
                  onClick={() => openStudentCredModal(selectedStudent)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>Set Login</span>
                </button>
                <button
                  type="button"
                  onClick={() => printStudentDossier(settings, selectedStudent)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Dossier</span>
                </button>
                <button
                  type="button"
                  onClick={() => printStudentIdCard(settings, selectedStudent)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print ID Card</span>
                </button>
                <button type="button" onClick={() => setSelectedStudent(null)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <StudentDossierCards student={selectedStudent} classHistory={studentOverview?.classHistory} compact />

            {/* Old Class & Full Academic Continuity Records */}
            <div className="rounded-xl border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/40 dark:bg-indigo-950/20 p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-[#1E3A8A] dark:text-amber-400 uppercase tracking-wider">
                  <History className="w-3.5 h-3.5" />
                  <span>Academic, Old Class &amp; Attendance Continuity Records</span>
                </div>
                {studentOverview?.classHistory?.length > 0 && (
                  <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                    Old &amp; New Homeroom Access Linked
                  </span>
                )}
              </div>

              {studentOverview?.classHistory?.length > 0 && (
                <div className="rounded-lg border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900/80 p-3 text-xs text-slate-700 dark:text-slate-300 space-y-1">
                  <div className="font-semibold text-indigo-900 dark:text-indigo-200">
                    Transferred from {studentOverview.classHistory[0].fromClassName} (Roll {studentOverview.classHistory[0].fromRollNumber}) → {studentOverview.classHistory[0].toClassName} (Roll {studentOverview.classHistory[0].toRollNumber})
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                    {studentOverview.classHistory[0].prevAttendanceRate && (
                      <span>Prior Attendance Snapshot: <strong className="font-mono text-slate-700 dark:text-slate-200">{studentOverview.classHistory[0].prevAttendanceRate}</strong></span>
                    )}
                    {studentOverview.classHistory[0].prevAvgScore && (
                      <span>Prior Avg Score Snapshot: <strong className="font-mono text-slate-700 dark:text-slate-200">{studentOverview.classHistory[0].prevAvgScore}</strong></span>
                    )}
                    <span>Reason: <strong>{studentOverview.classHistory[0].reason}</strong></span>
                  </div>
                </div>
              )}

              {/* Historical Exam Marks */}
              <div className="space-y-2">
                <div className="text-xs font-bold text-slate-600 dark:text-slate-300">
                  Recorded Exam Marks ({studentOverview?.marks?.length || 0})
                </div>
                {studentOverview?.marks?.length > 0 ? (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
                    <table className="w-full text-left text-[11px]">
                      <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 text-slate-500">
                        <tr>
                          <th className="px-3 py-2 font-semibold">Exam</th>
                          <th className="px-3 py-2 font-semibold">Subject</th>
                          <th className="px-3 py-2 text-right font-semibold">Score</th>
                          <th className="px-3 py-2 font-semibold">Grade</th>
                          <th className="px-3 py-2 font-semibold">Remark</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {studentOverview.marks.map((m: any) => (
                          <tr key={m.id}>
                            <td className="px-3 py-2">{m.examTitle}</td>
                            <td className="px-3 py-2 font-semibold">{m.subjectName}</td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums">
                              {m.marksObtained}/{m.maxMarks} ({m.percentage}%)
                            </td>
                            <td className="px-3 py-2 font-mono font-bold text-[#1E3A8A] dark:text-amber-400">{m.grade}</td>
                            <td className="px-3 py-2 text-slate-500">{m.remark || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="rounded-lg bg-white dark:bg-slate-900 p-3 text-[11px] text-slate-500">
                    No exam marks recorded yet.
                  </div>
                )}
              </div>

              {/* Historical Attendance Logs */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-600 dark:text-slate-300">
                  <span>Attendance Log History ({studentOverview?.attendance?.length || 0} entries)</span>
                  {studentOverview?.attendance?.length > 0 && (
                    <span className="font-mono text-[11px] font-normal text-slate-500">
                      Present: {studentOverview.attendance.filter((a: any) => a.status === 'Present').length} ·
                      Absent: {studentOverview.attendance.filter((a: any) => a.status === 'Absent').length} ·
                      Late: {studentOverview.attendance.filter((a: any) => a.status === 'Late').length}
                    </span>
                  )}
                </div>
                {studentOverview?.attendance?.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                    {studentOverview.attendance.slice(0, 20).map((a: any) => (
                      <span
                        key={a.id}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-mono ${
                          a.status === 'Absent'
                            ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-900'
                            : a.status === 'Late'
                              ? 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900'
                              : 'bg-white text-slate-700 border-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-700'
                        }`}
                      >
                        {a.date}: {a.status}
                      </span>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-lg bg-white dark:bg-slate-900 p-3 text-[11px] text-slate-500">
                    No attendance logs recorded yet.
                  </div>
                )}
              </div>
            </div>

            {/* Add Private Academic Remark */}
            <form onSubmit={saveRemark} className="space-y-3 border-t border-slate-200 dark:border-slate-800 pt-4">
              <div className="text-sm font-bold">Add Private Academic Remark</div>
              <div className="grid grid-cols-2 gap-2">
                <select value={remarkCat} onChange={(e) => setRemarkCat(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs">
                  <option>Academic</option>
                  <option>Progress</option>
                  <option>Behavior</option>
                </select>
                <select value={remarkPrio} onChange={(e) => setRemarkPrio(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs">
                  <option>Low Priority</option>
                  <option>Medium Priority</option>
                  <option>High Priority</option>
                </select>
              </div>
              <textarea rows={2} required value={remarkNote} onChange={(e) => setRemarkNote(e.target.value)} placeholder="Academic, progress, or behavioral note..." className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs" />
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold">
                Save Remark
              </button>
            </form>

            {/* Upload Student Performance Video */}
            <form onSubmit={savePerformanceVideo} className="space-y-3 border-t border-slate-200 dark:border-slate-800 pt-4">
              <div className="flex items-center justify-between">
                <div className="text-sm font-bold flex items-center gap-1.5">
                  <Video className="w-4 h-4 text-violet-600 dark:text-violet-400" />
                  <span>Upload Performance Video</span>
                </div>
                <span className="text-[11px] font-mono text-slate-400">Student watches &amp; downloads</span>
              </div>
              <input type="text" required value={perfTitle} onChange={(e) => setPerfTitle(e.target.value)} placeholder="Performance Title * (e.g. Annual Day Dance Performance)" className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs" />
              <textarea rows={2} value={perfDesc} onChange={(e) => setPerfDesc(e.target.value)} placeholder="Performance note or description (optional)" className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs" />
              <div>
                <input
                  type="url"
                  value={perfWebUrl}
                  onChange={(e) => setPerfWebUrl(e.target.value)}
                  placeholder="Video web link (YouTube / Google Drive / direct MP4 link)"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                />
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  Paste a web link, upload a video file below, or provide both.
                </p>
              </div>
              <LargeFileUploader
                contextTag="performance-video"
                compact
                accept="video/*"
                label="Upload Performance Video File (MP4, WebM, MOV · up to 3 GB)"
                value={perfVideo}
                onChange={setPerfVideo}
              />
              <button type="submit" disabled={!perfVideo && !perfWebUrl.trim()} className="px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold disabled:opacity-50 disabled:cursor-not-allowed">
                Publish Performance Video
              </button>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Published videos appear in this student's dedicated Performance Videos tab with playback and download.
              </p>
            </form>

            {studentOverview?.performanceVideos?.length > 0 && (
              <div className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-2">
                <div className="text-xs font-bold text-slate-500">Published Performance Videos</div>
                {studentOverview.performanceVideos.map((video: any) => (
                  <div key={video.id} className="rounded-xl bg-slate-50 dark:bg-slate-900 p-3 text-xs space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-semibold">
                          {video.title} <span className="font-mono text-[11px] text-slate-400">· {video.date}</span>
                        </div>
                        {video.description && (
                          <p className="text-slate-600 dark:text-slate-300 mt-0.5">{video.description}</p>
                        )}
                        <div className="text-[11px] text-slate-500 mt-0.5">Uploaded by {video.uploadedBy}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setConfirmTeacherDelete({ kind: 'performance-video', id: video.id, label: video.title })}
                        className="p-1 text-rose-600 hover:text-rose-700 shrink-0"
                        title="Delete Performance Video"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {video.mediaUrl && (
                      <video
                        src={resolveAttachmentHref(video.mediaUrl)}
                        controls
                        preload="metadata"
                        className="w-full max-h-56 rounded-lg bg-black"
                      />
                    )}
                    {video.webUrl && (
                      <a
                        href={video.webUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 max-w-full text-[11px] font-semibold text-violet-700 dark:text-violet-300 hover:underline"
                      >
                        <Link2 className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{video.webUrl}</span>
                      </a>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Upload Student Activity Media */}
            <form onSubmit={saveActivityReel} className="space-y-3 border-t border-slate-200 dark:border-slate-800 pt-4">
              <div className="flex items-center justify-between">
                <div className="text-sm font-bold flex items-center gap-1.5">
                  <Video className="w-4 h-4 text-[#1E3A8A] dark:text-amber-400" />
                  <span>Upload Student Activity Media</span>
                </div>
                <span className="text-[11px] font-mono text-slate-400">Up to 3 GB</span>
              </div>
              <input type="text" required value={actTitle} onChange={(e) => setActTitle(e.target.value)} placeholder="Activity Title * (e.g. Science Fair Working Model Demo)" className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs" />
              <textarea rows={2} required value={actDesc} onChange={(e) => setActDesc(e.target.value)} placeholder="Activity Description *" className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs" />
              <LargeFileUploader
                contextTag="activity-reel"
                compact
                accept="image/*,video/*,.pdf,.ppt,.pptx"
                label="Upload Photo, HD Video, or PDF (up to 3 GB)"
                value={actMedia}
                onChange={setActMedia}
              />
              <button type="submit" className="px-4 py-2 rounded-lg bg-amber-400 text-slate-950 text-xs font-semibold">
                Publish to Student Activity Reel
              </button>
            </form>

            {studentOverview?.remarks?.length > 0 && (
              <div className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-2">
                <div className="text-xs font-bold text-slate-500">Logged Teacher Remarks</div>
                {studentOverview.remarks.map((rm: any) => (
                  <div key={rm.id} className="rounded-xl bg-slate-50 dark:bg-slate-900 p-3 text-xs flex items-start justify-between gap-2">
                    <div>
                      <div className="font-semibold">{rm.category} · {rm.priority}</div>
                      <p className="text-slate-600 dark:text-slate-300 mt-0.5">{rm.note}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setConfirmTeacherDelete({ kind: 'remark', id: rm.id, label: rm.category })}
                      className="p-1 text-rose-600 hover:text-rose-700 shrink-0"
                      title="Delete Remark"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-bold text-slate-500 flex items-center gap-1.5">
                  <Cpu className="w-3.5 h-3.5 text-[#1E3A8A] dark:text-amber-400" />
                  <span>Chronosphere Performance Feedback</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const stId = selectedStudent.id;
                    setSelectedStudent(null);
                    setChronoPreselectStudentId(stId);
                    setActiveTab('chronosphere');
                  }}
                  className="text-[11px] font-semibold text-[#1E3A8A] dark:text-amber-400 hover:underline"
                >
                  + Log Chronosphere Feedback
                </button>
              </div>
              {studentOverview?.chronosphereFeedback?.length > 0 ? (
                studentOverview.chronosphereFeedback.map((cf: any) => (
                  <div key={cf.id} className="rounded-xl bg-slate-50 dark:bg-slate-900 p-3 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold">{cf.labTrack} · {cf.projectTitle}</span>
                      <span className="font-mono font-bold text-[#1E3A8A] dark:text-amber-400">
                        {cf.technicalScore}/100 ({cf.proficiencyLevel})
                      </span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-300">{cf.mentorComment}</p>
                  </div>
                ))
              ) : (
                <div className="rounded-xl bg-slate-50 dark:bg-slate-900 p-3 text-[11px] text-slate-500">
                  No Chronosphere AI/Robotics evaluations logged yet for this student.
                </div>
              )}
            </div>

            {studentOverview?.activities?.length > 0 && (
              <div className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-2">
                <div className="text-xs font-bold text-slate-500">Student Activity Reel</div>
                {studentOverview.activities.map((act: any) => (
                  <div key={act.id} className="rounded-xl bg-slate-50 dark:bg-slate-900 p-3 text-xs flex items-start justify-between gap-2">
                    <div>
                      <div className="font-semibold">{act.title} <span className="font-mono text-[11px] text-slate-400">· {act.date}</span></div>
                      <p className="text-slate-600 dark:text-slate-300 mt-0.5">{act.description}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setConfirmTeacherDelete({ kind: 'activity', id: act.id, label: act.title })}
                      className="p-1 text-rose-600 hover:text-rose-700 shrink-0"
                      title="Delete Activity"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmTeacherDelete)}
        busy={deletingItem}
        title={
          confirmTeacherDelete?.kind === 'marks-bulk'
            ? `Delete ${selectedMarkIds.length} Selected Mark Records?`
            : `Delete ${confirmTeacherDelete?.label || 'Entry'}?`
        }
        description="This record will be permanently removed from the class register."
        confirmLabel={
          confirmTeacherDelete?.kind === 'marks-bulk' ? `Delete ${selectedMarkIds.length} Marks` : 'Confirm Delete'
        }
        onConfirm={executeTeacherDelete}
        onCancel={() => !deletingItem && setConfirmTeacherDelete(null)}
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
                Managing portal login for <strong>{credModalStudent.fullName}</strong> ({credModalStudent.className}).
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
                    onClick={generateStudentPassword}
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
      {portalStudent && (
        <div className="fixed inset-0 z-40 overflow-y-auto bg-[#02081B]">
          <FamilyPortal
            user={{
              ...user,
              id: portalStudent.id,
              username: portalStudent.schoolId,
              fullName: portalStudent.fullName,
              role: 'STUDENT',
              assignedClassId: portalStudent.classId,
              assignedClassName: portalStudent.className,
              wingId: null,
              wingName: null,
              designation: `Student · ${portalStudent.className}`,
              linkedStudents: [portalStudent],
            }}
            settings={settings}
            onLogout={() => setPortalStudent(null)}
            darkMode={darkMode}
            onToggleDark={onToggleDark}
            previewStudent={portalStudent}
            previewRefreshKey={portalPreviewKey}
            onExitPreview={() => setPortalStudent(null)}
            classes={classes}
            onStudentSaved={async () => {
              const targetId = portalStudent.id;
              setCredToast({
                message: `Updated complete dossier details for ${portalStudent.fullName}.`,
              });
              await loadDashboard();
              if (selectedStudent && selectedStudent.id === targetId) {
                await openStudentDrawer(portalStudent);
              }
              const overviewRes = await apiFetch(`/api/students/${targetId}/overview`);
              if (overviewRes.ok) {
                const ov = await overviewRes.json().catch(() => null);
                if (ov?.student) {
                  setPortalStudent((prev) =>
                    prev && prev.id === targetId ? { ...prev, ...ov.student } : prev
                  );
                }
              }
              setPortalPreviewKey((k) => k + 1);
            }}
          />
        </div>
      )}
    </PortalLayout>
  );
};
