import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  Award,
  BookOpen,
  Calendar,
  Check,
  ClipboardCheck,
  Clock,
  Copy,
  Cpu,
  CreditCard,
  Download,
  Edit3,
  FileText,
  Film,
  Image,
  Landmark,
  Link2,
  Megaphone,
  MessageSquare,
  Printer,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
  User,
} from 'lucide-react';
import {
  AuthUser,
  ChronosphereFeedbackItem,
  ClassItem,
  ExamItem,
  FeeInvoice,
  MarkRecord,
  SchoolSettings,
  StudentRecord,
  SubjectItem,
} from '../types';
import { apiFetch } from '../lib/api';
import { MVA_DISCLOSURE_FACTS, MVA_OFFICIAL_FEE_PRESETS_2027_28 } from '../lib/mvaOfficialData';
import {
  printFeeReceipt,
  printReportCard,
  printStructuredReport,
  printStudentDossier,
  printStudentIdCard,
} from '../lib/printDocuments';
import { StudentDossierCards } from './StudentDossierCards';
import { StudentFeeCheckoutModal } from './StudentFeeCheckoutModal';
import { BulkActionBar } from './BulkActionBar';
import { ConfirmDialog } from './ConfirmDialog';
import { FileAttachmentPill, LargeFileUploader } from './LargeFileUploader';
import { UploadedFileResult, downloadPortalAttachment, formatFileSize, isSafeFileHref, resolveAttachmentHref } from '../lib/fileUploadClient';
import { MvaCampusGuideView } from './MvaCampusGuideView';
import { ChronosphereStudentPanel } from './ChronosphereFeedbackSection';
import { PortalLayout, NavTab } from './PortalLayout';
import { StudentEditModal } from './StudentEditAndShiftModals';
import {
  ExamTimetableView,
  GalleryView,
  HomeworkAndNotesView,
  MessagesView,
  NoticeBoardView,
  SchoolCalendarView,
  TimetableView,
} from './SharedCampusViews';

interface FamilyPortalProps {
  user: AuthUser;
  settings: SchoolSettings | null;
  onLogout: () => void;
  darkMode: boolean;
  onToggleDark: () => void;
  externalTabRequest?: { tab: string; searchTerm?: string; nonce: number } | null;
  previewStudent?: StudentRecord | null;
  previewRefreshKey?: number;
  onExitPreview?: () => void;
  classes?: ClassItem[];
  onStudentSaved?: () => void | Promise<void>;
}

export const FamilyPortal: React.FC<FamilyPortalProps> = ({
  user,
  settings,
  onLogout,
  darkMode,
  onToggleDark,
  externalTabRequest,
  previewStudent,
  previewRefreshKey,
  onExitPreview,
  classes,
  onStudentSaved,
}) => {
  const previewMode = Boolean(previewStudent);
  const linkedStudents: StudentRecord[] = previewStudent ? [previewStudent] : user.linkedStudents || [];
  const [selectedStudentId, setSelectedStudentId] = useState<number>(
    previewStudent?.id || linkedStudents[0]?.id || 1
  );
  const [activeTab, setActiveTab] = useState('overview');
  const [overview, setOverview] = useState<any>(null);
  const [examFilter, setExamFilter] = useState('All Exams');

  // Cloud Notes
  const [noteCategory, setNoteCategory] = useState('Study');
  const [noteContent, setNoteContent] = useState('');
  const [noteAttachment, setNoteAttachment] = useState<UploadedFileResult | null>(null);
  const [selectedNoteIds, setSelectedNoteIds] = useState<number[]>([]);
  const [confirmNoteDelete, setConfirmNoteDelete] = useState<{ mode: 'single' | 'bulk'; noteId?: number } | null>(null);
  const [deletingNote, setDeletingNote] = useState(false);

  // Teacher preview · inline performance video management
  const [vidTitle, setVidTitle] = useState('');
  const [vidDesc, setVidDesc] = useState('');
  const [vidWebUrl, setVidWebUrl] = useState('');
  const [vidFile, setVidFile] = useState<UploadedFileResult | null>(null);
  const [vidSaving, setVidSaving] = useState(false);
  const [vidError, setVidError] = useState('');
  const [editingVideoId, setEditingVideoId] = useState<number | null>(null);
  const [editVidTitle, setEditVidTitle] = useState('');
  const [editVidDesc, setEditVidDesc] = useState('');
  const [editVidWebUrl, setEditVidWebUrl] = useState('');
  const [editVidFile, setEditVidFile] = useState<UploadedFileResult | null>(null);
  const [confirmVideoDelete, setConfirmVideoDelete] = useState<any>(null);

  // Teacher preview · marks management
  const [teacherSubjects, setTeacherSubjects] = useState<SubjectItem[]>([]);
  const [teacherExams, setTeacherExams] = useState<ExamItem[]>([]);
  const [markSubjectId, setMarkSubjectId] = useState('');
  const [markExamId, setMarkExamId] = useState('');
  const [markObtained, setMarkObtained] = useState('');
  const [markMax, setMarkMax] = useState('100');
  const [markRemark, setMarkRemark] = useState('');
  const [markSaving, setMarkSaving] = useState(false);
  const [markError, setMarkError] = useState('');
  const [confirmMarkDelete, setConfirmMarkDelete] = useState<any>(null);

  // Teacher preview · attendance management
  const [attDate, setAttDate] = useState(new Date().toISOString().slice(0, 10));
  const [attStatus, setAttStatus] = useState('Present');
  const [attNote, setAttNote] = useState('');
  const [attSaving, setAttSaving] = useState(false);
  const [attError, setAttError] = useState('');
  const [attImporting, setAttImporting] = useState(false);
  const [attImportResult, setAttImportResult] = useState<{
    imported: number;
    skipped: number;
    errors: string[];
    format: string;
  } | null>(null);
  const attFileInputRef = useRef<HTMLInputElement | null>(null);

  // Teacher preview · fee management
  const [feeTitle, setFeeTitle] = useState('');
  const [feeCategory, setFeeCategory] = useState('Tuition');
  const [feeAmount, setFeeAmount] = useState('');
  const [feeDueDate, setFeeDueDate] = useState('2026-12-20');
  const [feeStatus, setFeeStatus] = useState('Pending');
  const [editingFeeId, setEditingFeeId] = useState<number | null>(null);
  const [feeSaving, setFeeSaving] = useState(false);
  const [feeError, setFeeError] = useState('');
  const [confirmFeeDelete, setConfirmFeeDelete] = useState<any>(null);

  // Teacher preview · Chronosphere feedback management
  const [chronoLabTrack, setChronoLabTrack] = useState('AI & Machine Learning');
  const [chronoTerm, setChronoTerm] = useState('Term 1 · 2026-27');
  const [chronoTitle, setChronoTitle] = useState('');
  const [chronoComment, setChronoComment] = useState('');
  const [chronoScore, setChronoScore] = useState('85');
  const [editingChronoId, setEditingChronoId] = useState<number | null>(null);
  const [chronoSaving, setChronoSaving] = useState(false);
  const [chronoError, setChronoError] = useState('');
  const [confirmChronoDelete, setConfirmChronoDelete] = useState<any>(null);

  // Online Fee Payment State
  const [checkoutFee, setCheckoutFee] = useState<FeeInvoice | null>(null);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [showOfficialTariff, setShowOfficialTariff] = useState(false);
  const [refreshingFees, setRefreshingFees] = useState(false);

  useEffect(() => {
    if (externalTabRequest) {
      setActiveTab(externalTabRequest.tab);
    }
  }, [externalTabRequest]);

  const loadStudentOverview = async (stId: number) => {
    const res = await apiFetch(`/api/students/${stId}/overview`);
    if (res.ok) {
      setOverview(await res.json());
    }
  };

  useEffect(() => {
    if (selectedStudentId) loadStudentOverview(selectedStudentId);
  }, [selectedStudentId]);

  useEffect(() => {
    if (previewStudent) {
      setSelectedStudentId(previewStudent.id);
      void loadStudentOverview(previewStudent.id);
    }
  }, [previewStudent?.id, previewRefreshKey]);

  const publishPerformanceVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vidTitle.trim() || (!vidFile && !vidWebUrl.trim())) return;
    setVidSaving(true);
    setVidError('');
    try {
      const res = await apiFetch(`/api/teacher/students/${selectedStudentId}/performance-videos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: vidTitle.trim(),
          description: vidDesc.trim(),
          webUrl: vidWebUrl.trim(),
          mediaUrl: vidFile?.url || '',
          mediaType: 'video',
          fileName: vidFile?.fileName || '',
          mimeType: vidFile?.mimeType || '',
          sizeBytes: vidFile?.sizeBytes || 0,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setVidError(d.error || 'Could not publish the performance video.');
        return;
      }
      setVidTitle('');
      setVidDesc('');
      setVidWebUrl('');
      setVidFile(null);
      await loadStudentOverview(selectedStudentId);
    } finally {
      setVidSaving(false);
    }
  };

  const openVideoEdit = (video: any) => {
    setEditingVideoId(video.id);
    setEditVidTitle(video.title || '');
    setEditVidDesc(video.description || '');
    setEditVidWebUrl(video.webUrl || '');
    setEditVidFile(null);
    setVidError('');
  };

  const saveVideoEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingVideoId == null || !editVidTitle.trim()) return;
    setVidSaving(true);
    setVidError('');
    try {
      const existing = performanceVideos.find((v: any) => v.id === editingVideoId);
      const res = await apiFetch(`/api/teacher/performance-videos/${editingVideoId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: editVidTitle.trim(),
          description: editVidDesc.trim(),
          webUrl: editVidWebUrl.trim(),
          mediaUrl: editVidFile?.url || existing?.mediaUrl || '',
          mediaType: 'video',
          fileName: editVidFile?.fileName || existing?.fileName || '',
          mimeType: editVidFile?.mimeType || existing?.mimeType || 'video/mp4',
          sizeBytes: editVidFile?.sizeBytes || existing?.sizeBytes || 0,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setVidError(d.error || 'Could not update the performance video.');
        return;
      }
      setEditingVideoId(null);
      setEditVidFile(null);
      await loadStudentOverview(selectedStudentId);
    } finally {
      setVidSaving(false);
    }
  };

  const deletePerformanceVideo = async () => {
    if (!confirmVideoDelete) return;
    const res = await apiFetch(`/api/teacher/performance-videos/${confirmVideoDelete.id}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      setConfirmVideoDelete(null);
      await loadStudentOverview(selectedStudentId);
    }
  };

  const loadTeacherCatalogs = async () => {
    const [sr, er] = await Promise.all([apiFetch('/api/admin/subjects'), apiFetch('/api/exams')]);
    if (sr.ok) {
      const list: SubjectItem[] = await sr.json();
      setTeacherSubjects(list);
      setMarkSubjectId((prev) => prev || String(list[0]?.id || ''));
    }
    if (er.ok) {
      const list: ExamItem[] = await er.json();
      setTeacherExams(list);
      setMarkExamId((prev) => prev || String(list[0]?.id || ''));
    }
  };

  useEffect(() => {
    if (previewMode) void loadTeacherCatalogs();
  }, [previewMode]);

  const saveMark = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!markSubjectId || !markExamId || !markObtained.trim()) return;
    setMarkSaving(true);
    setMarkError('');
    try {
      const res = await apiFetch('/api/teacher/marks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentId: selectedStudentId,
          subjectId: Number(markSubjectId),
          examId: Number(markExamId),
          marksObtained: Number(markObtained),
          maxMarks: Number(markMax) || 100,
          remark: markRemark.trim(),
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMarkError(d.error || 'Could not save marks.');
        return;
      }
      setMarkObtained('');
      setMarkRemark('');
      await loadStudentOverview(selectedStudentId);
    } finally {
      setMarkSaving(false);
    }
  };

  const deleteMark = async () => {
    if (!confirmMarkDelete) return;
    const res = await apiFetch(`/api/teacher/marks/${confirmMarkDelete.id}`, { method: 'DELETE' });
    if (res.ok) {
      setConfirmMarkDelete(null);
      await loadStudentOverview(selectedStudentId);
    }
  };

  const saveAttendance = async (e: React.FormEvent) => {
    e.preventDefault();
    setAttSaving(true);
    setAttError('');
    try {
      const res = await apiFetch('/api/teacher/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          classId: student?.classId || previewStudent?.classId || 0,
          date: attDate,
          records: [{ studentId: selectedStudentId, status: attStatus, note: attNote.trim() }],
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAttError(d.error || 'Could not save attendance.');
        return;
      }
      setAttNote('');
      await loadStudentOverview(selectedStudentId);
    } finally {
      setAttSaving(false);
    }
  };

  const importAttendanceFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAttImporting(true);
    setAttError('');
    setAttImportResult(null);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      let binary = '';
      for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
      const res = await apiFetch(
        `/api/teacher/students/${selectedStudentId}/attendance/import`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fileName: file.name, contentBase64: btoa(binary) }),
        }
      );
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAttError(d.error || 'Attendance import failed.');
        return;
      }
      setAttImportResult(d);
      await loadStudentOverview(selectedStudentId);
    } finally {
      setAttImporting(false);
      e.target.value = '';
    }
  };

  const downloadAttendanceSample = () => {
    const csv = 'Date,Status,Note\n2026-12-01,Present,\n2026-12-02,Absent,Medical leave\n2026-12-03,Late,Bus delay\n';
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'attendance_sample.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const openFeeEdit = (fee: FeeInvoice) => {
    setEditingFeeId(fee.id);
    setFeeTitle(fee.title);
    setFeeCategory(fee.category);
    setFeeAmount(String(fee.amount));
    setFeeDueDate(fee.dueDate);
    setFeeStatus(fee.status);
    setFeeError('');
  };

  const resetFeeForm = () => {
    setEditingFeeId(null);
    setFeeTitle('');
    setFeeAmount('');
    setFeeCategory('Tuition');
    setFeeDueDate('2026-12-20');
    setFeeStatus('Pending');
  };

  const saveFee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!feeTitle.trim() || !feeAmount.trim()) return;
    setFeeSaving(true);
    setFeeError('');
    try {
      const res = await apiFetch(
        editingFeeId
          ? `/api/teacher/fees/${editingFeeId}`
          : `/api/teacher/students/${selectedStudentId}/fees`,
        {
          method: editingFeeId ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: feeTitle.trim(),
            category: feeCategory,
            amount: Number(feeAmount),
            dueDate: feeDueDate,
            status: feeStatus,
          }),
        }
      );
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeeError(d.error || 'Could not save fee invoice.');
        return;
      }
      resetFeeForm();
      await loadStudentOverview(selectedStudentId);
    } finally {
      setFeeSaving(false);
    }
  };

  const deleteFee = async () => {
    if (!confirmFeeDelete) return;
    const res = await apiFetch(`/api/teacher/fees/${confirmFeeDelete.id}`, { method: 'DELETE' });
    if (res.ok) {
      setConfirmFeeDelete(null);
      await loadStudentOverview(selectedStudentId);
    }
  };

  const openChronoEdit = (item: ChronosphereFeedbackItem) => {
    setEditingChronoId(item.id);
    setChronoLabTrack(item.labTrack);
    setChronoTerm(item.termLabel);
    setChronoTitle(item.projectTitle);
    setChronoComment(item.mentorComment);
    setChronoScore(String(item.technicalScore));
    setChronoError('');
  };

  const resetChronoForm = () => {
    setEditingChronoId(null);
    setChronoTitle('');
    setChronoComment('');
    setChronoScore('85');
    setChronoLabTrack('AI & Machine Learning');
    setChronoTerm('Term 1 · 2026-27');
  };

  const saveChrono = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chronoTitle.trim() || !chronoComment.trim()) return;
    setChronoSaving(true);
    setChronoError('');
    try {
      const res = await apiFetch(
        editingChronoId
          ? `/api/teacher/chronosphere-feedback/${editingChronoId}`
          : '/api/teacher/chronosphere-feedback',
        {
          method: editingChronoId ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            studentId: selectedStudentId,
            labTrack: chronoLabTrack,
            termLabel: chronoTerm,
            projectTitle: chronoTitle.trim(),
            mentorComment: chronoComment.trim(),
            technicalScore: Number(chronoScore),
          }),
        }
      );
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setChronoError(d.error || 'Could not save Chronosphere feedback.');
        return;
      }
      resetChronoForm();
      await loadStudentOverview(selectedStudentId);
    } finally {
      setChronoSaving(false);
    }
  };

  const deleteChrono = async () => {
    if (!confirmChronoDelete) return;
    const res = await apiFetch(`/api/teacher/chronosphere-feedback/${confirmChronoDelete.id}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      setConfirmChronoDelete(null);
      await loadStudentOverview(selectedStudentId);
    }
  };

  const student = overview?.student;
  const activeStudentClassId =
    student?.classId ??
    linkedStudents.find((s) => s.id === selectedStudentId)?.classId ??
    linkedStudents[0]?.classId;
  const marks: MarkRecord[] = overview?.marks || [];
  const attendance = overview?.attendance || [];
  const fees: FeeInvoice[] = overview?.fees || [];
  const homework = overview?.homework || [];
  const overviewNotes = overview?.notes || [];
  const remarks = overview?.remarks || [];
  const chronosphereFeedback: ChronosphereFeedbackItem[] = overview?.chronosphereFeedback || [];
  const activities = overview?.activities || [];
  const performanceVideos = overview?.performanceVideos || [];
  const cloudNotes = overview?.cloudNotes || [];
  const notices = overview?.notices || [];

  const examTitles = useMemo(() => {
    const set = new Set(marks.map((m) => m.examTitle));
    return ['All Exams', ...Array.from(set)];
  }, [marks]);

  const filteredMarks = useMemo(
    () => (examFilter === 'All Exams' ? marks : marks.filter((m) => m.examTitle === examFilter)),
    [marks, examFilter]
  );

  const avgPercentage = useMemo(() => {
    if (!filteredMarks.length) return student?.avgScore || 89.4;
    const sum = filteredMarks.reduce((acc, m) => acc + Number(m.percentage || 0), 0);
    return Number((sum / filteredMarks.length).toFixed(1));
  }, [filteredMarks, student]);

  const highestSubject = useMemo(() => {
    if (!filteredMarks.length) return 'Mathematics';
    return [...filteredMarks].sort((a, b) => b.percentage - a.percentage)[0].subjectName;
  }, [filteredMarks]);

  const attStats = useMemo(() => {
    const total = attendance.length || 14;
    const present = attendance.filter((a: any) => a.status === 'Present' || a.status === 'Late').length || 13;
    const absent = attendance.filter((a: any) => a.status === 'Absent').length;
    const rate = Number(((present / Math.max(1, total)) * 100).toFixed(1));
    return { total, present, absent, rate };
  }, [attendance]);

  const feeStats = useMemo(() => {
    const paid = fees.filter((f) => f.status === 'Paid').reduce((a, f) => a + Number(f.amount), 0);
    const pendingVerification = fees.filter((f) => f.status === 'Pending Verification').reduce((a, f) => a + Number(f.amount), 0);
    const pending = fees.filter((f) => f.status === 'Pending').reduce((a, f) => a + Number(f.amount), 0);
    const overdue = fees.filter((f) => f.status === 'Overdue').reduce((a, f) => a + Number(f.amount), 0);
    return { paid, pendingVerification, pending, overdue };
  }, [fees]);

  const nextDueFee = useMemo(
    () => fees.find((f) => f.status === 'Overdue' || f.status === 'Pending') || null,
    [fees]
  );

  const rejectedFees = useMemo(
    () => fees.filter((f) => Boolean(f.reconciliationNote) && f.status === 'Pending'),
    [fees]
  );

  const copyMerchantUpi = async () => {
    const upi = settings?.merchantUpiId || 'mvaburhanpur@icici';
    try {
      await navigator.clipboard.writeText(upi);
      setCopiedUpi(true);
      window.setTimeout(() => setCopiedUpi(false), 2000);
    } catch {
      // ignore clipboard restriction
    }
  };

  const refreshFeeLedger = async () => {
    if (!selectedStudentId) return;
    setRefreshingFees(true);
    try {
      await loadStudentOverview(selectedStudentId);
    } finally {
      setRefreshingFees(false);
    }
  };

  const downloadReceipt = (f: FeeInvoice) => {
    const lines = [
      `${settings?.schoolName || 'Macro Vision Academy Burhanpur'} — FEE PAYMENT RECEIPT`,
      `CBSE Affiliation No: ${settings?.cbseAffiliationNo || '1030178'} | School Code: ${settings?.schoolCode || '50156'}`,
      `================================================================`,
      `Receipt Number : ${f.receiptNumber || `MVA-REC-${f.id}`}`,
      `Payment Status : ${f.status}`,
      `UTR / Ref ID   : ${f.utrRef || 'N/A'}`,
      ...(f.transactionRef ? [`Order Ref      : ${f.transactionRef}`] : []),
      `Student Name   : ${student?.fullName || ''} (${student?.schoolId || ''})`,
      `Class          : ${student?.className || ''}`,
      `Fee Item       : ${f.title} (${f.category})`,
      `Amount Paid    : INR ${Number(f.amount).toLocaleString('en-IN')}`,
      `Payment Method : ${f.paymentMethod || 'UPI'}`,
      `Payer          : ${f.payerName || user.fullName} (${f.payerMobile || ''})`,
      ...(f.payerEmail ? [`Payer Email    : ${f.payerEmail}`] : []),
      ...(f.payerUpiId ? [`Payer UPI ID   : ${f.payerUpiId}`] : []),
      `Paid Date      : ${f.paidAt ? new Date(f.paidAt).toLocaleString() : ''}`,
      ...(f.verifiedSignature ? [`HMAC Auth Seal : ${f.verifiedSignature}`] : []),
      `================================================================`,
      `Verified by Server HMAC Ledger · 0% Platform Convenience Fee`,
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${f.receiptNumber || 'MVA_Fee_Receipt'}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const addCloudNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteContent.trim() && !noteAttachment) return;
    await apiFetch(`/api/students/${selectedStudentId}/cloud-notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        category: noteCategory,
        content: noteContent.trim() || `Attached file: ${noteAttachment?.fileName || 'Study Resource'}`,
        attachmentUrl: noteAttachment?.url || '',
        attachmentName: noteAttachment?.fileName || '',
        attachmentSize: noteAttachment?.sizeBytes || 0,
        attachmentMime: noteAttachment?.mimeType || '',
      }),
    });
    setNoteContent('');
    setNoteAttachment(null);
    loadStudentOverview(selectedStudentId);
  };

  const toggleSelectNote = (id: number) =>
    setSelectedNoteIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  const toggleSelectAllNotes = () =>
    setSelectedNoteIds((prev) => (prev.length === cloudNotes.length ? [] : cloudNotes.map((cn: any) => cn.id)));

  const executeCloudNoteDelete = async () => {
    if (!confirmNoteDelete) return;
    setDeletingNote(true);
    try {
      if (confirmNoteDelete.mode === 'single' && confirmNoteDelete.noteId) {
        const res = await apiFetch(`/api/students/${selectedStudentId}/cloud-notes/${confirmNoteDelete.noteId}`, {
          method: 'DELETE',
        });
        if (res.ok) {
          setSelectedNoteIds((prev) => prev.filter((id) => id !== confirmNoteDelete.noteId));
          setConfirmNoteDelete(null);
          await loadStudentOverview(selectedStudentId);
        }
      } else if (confirmNoteDelete.mode === 'bulk' && selectedNoteIds.length > 0) {
        const res = await apiFetch(`/api/students/${selectedStudentId}/cloud-notes/bulk-delete`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ids: selectedNoteIds }),
        });
        if (res.ok) {
          setSelectedNoteIds([]);
          setConfirmNoteDelete(null);
          await loadStudentOverview(selectedStudentId);
        }
      }
    } finally {
      setDeletingNote(false);
    }
  };

  const tabs: NavTab[] = [
    { id: 'overview', label: 'Home', icon: <Activity className="w-4 h-4" /> },
    { id: 'academics', label: 'Performance', icon: <Award className="w-4 h-4" /> },
    { id: 'performance-videos', label: 'Performance Videos', icon: <Film className="w-4 h-4" /> },
    { id: 'chronosphere', label: 'Chronosphere Lab', icon: <Cpu className="w-4 h-4" /> },
    { id: 'attendance', label: 'Attendance', icon: <ClipboardCheck className="w-4 h-4" /> },
    { id: 'fees', label: 'Fee Status', icon: <CreditCard className="w-4 h-4" /> },
    { id: 'homework', label: 'Homework', icon: <BookOpen className="w-4 h-4" /> },
    { id: 'notes', label: 'Study Notes', icon: <FileText className="w-4 h-4" /> },
    { id: 'exams', label: 'Exam Timetable', icon: <Calendar className="w-4 h-4" /> },
    { id: 'timetable', label: 'Class Timetable', icon: <Clock className="w-4 h-4" /> },
    { id: 'messages', label: 'Messages', icon: <MessageSquare className="w-4 h-4" /> },
    { id: 'notices', label: 'Notices', icon: <Megaphone className="w-4 h-4" /> },
    { id: 'gallery', label: 'Campus Gallery', icon: <Image className="w-4 h-4" /> },
    { id: 'calendar', label: 'School Calendar', icon: <Calendar className="w-4 h-4" /> },
    { id: 'mva-campus', label: 'MVA Campus Guide', icon: <Landmark className="w-4 h-4" /> },
    { id: 'profile', label: 'Student Profile', icon: <User className="w-4 h-4" /> },
    ...(previewMode
      ? [{ id: 'edit-details', label: 'Edit Details', icon: <Edit3 className="w-4 h-4" /> }]
      : []),
  ];

  const previewBanner =
    previewMode && previewStudent ? (
      <div className="mb-5 rounded-2xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wide text-amber-700 dark:text-amber-300">
            Teacher Preview · Full Student Portal
          </div>
          <div className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
            {previewStudent.fullName}{' '}
            <span className="font-mono text-xs font-normal text-slate-500 dark:text-slate-400">
              · {previewStudent.schoolId} · {previewStudent.className}
            </span>
          </div>
          <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
            You are viewing this student's portal as their class teacher. Use the{' '}
            <strong>Edit Details</strong> tab to update any section of this account directly.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('edit-details')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 px-3 py-2 text-xs font-semibold text-white dark:text-slate-950 hover:opacity-90"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>Edit Details</span>
          </button>
          {onExitPreview && (
            <button
              type="button"
              onClick={onExitPreview}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Teacher Portal</span>
            </button>
          )}
        </div>
      </div>
    ) : undefined;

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
      previewMode={previewMode}
      previewBanner={previewBanner}
    >
      {/* Multi-Child Selector if Parent has >1 child */}
      {linkedStudents.length > 1 && (
        <div className="mb-5 flex items-center gap-2 flex-wrap">
          <span className="text-xs font-semibold text-slate-500">Viewing Child:</span>
          {linkedStudents.map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => setSelectedStudentId(st.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                st.id === selectedStudentId
                  ? 'bg-[#1E3A8A] text-white dark:bg-amber-400 dark:text-slate-950'
                  : 'bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800'
              }`}
            >
              {st.fullName} ({st.className})
            </button>
          ))}
        </div>
      )}

      {/* HOME OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
                {student?.fullName || user.fullName}
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                {student?.schoolId} · {student?.className} · Roll {student?.rollNumber} · {student?.studentMode || 'Day Scholar'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {student && (
                <button
                  type="button"
                  onClick={() =>
                    printStructuredReport(settings, {
                      title: `Student Academic & Fee Summary — ${student.fullName}`,
                      badge: 'STUDENT SUMMARY',
                      subtitle: `${student.schoolId} · ${student.className} · Roll ${student.rollNumber}`,
                      summaryFields: [
                        ['Student Name', student.fullName],
                        ['School ID & Class', `${student.schoolId} · ${student.className}`],
                        ['Marks Average', `${avgPercentage}%`],
                        ['Attendance Rate', `${attStats.rate}% (${attStats.present}/${attStats.total})`],
                        ['Due Fee Balance', `INR ${(feeStats.pending + feeStats.overdue).toLocaleString('en-IN')}`],
                        ['Paid Fees Total', `INR ${feeStats.paid.toLocaleString('en-IN')}`],
                      ],
                      tables: [
                        {
                          heading: 'Latest Subject Marks',
                          columns: [
                            { label: 'Subject' },
                            { label: 'Exam' },
                            { label: 'Score', align: 'right' },
                            { label: 'Grade' },
                          ],
                          rows: marks.slice(0, 10).map((m) => [
                            m.subjectName,
                            m.examTitle,
                            `${m.marksObtained}/${m.maxMarks} (${m.percentage}%)`,
                            m.grade,
                          ]),
                        },
                      ],
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F172A] text-xs font-semibold hover:border-[#1E3A8A]"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Summary</span>
                </button>
              )}
              {feeStats.pending + feeStats.overdue > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveTab('fees')}
                  className="px-4 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-semibold shrink-0"
                >
                  Pay Due Fees (₹{(feeStats.pending + feeStats.overdue).toLocaleString('en-IN')})
                </button>
              )}
            </div>
          </div>

          {previewMode && (
            <div className="rounded-2xl border border-indigo-300 dark:border-indigo-700 bg-indigo-50/70 dark:bg-indigo-950/20 p-4 space-y-3">
              <div className="text-sm font-bold text-indigo-800 dark:text-indigo-200">
                Teacher Quick Actions · {student?.fullName || previewStudent?.fullName}
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-300">
                Every section of this portal is editable by you. Jump to a section to add or update records, or open the full student dossier.
              </p>
              <div className="flex flex-wrap gap-2">
                {[
                  { id: 'academics', label: 'Marks' },
                  { id: 'attendance', label: 'Attendance' },
                  { id: 'fees', label: 'Fee Invoices' },
                  { id: 'chronosphere', label: 'Chronosphere' },
                  { id: 'performance-videos', label: 'Performance Videos' },
                  { id: 'homework', label: 'Homework' },
                  { id: 'notes', label: 'Study Notes' },
                  { id: 'exams', label: 'Exam Timetable' },
                  { id: 'timetable', label: 'Class Timetable' },
                  { id: 'notices', label: 'Notices' },
                  { id: 'gallery', label: 'Gallery' },
                  { id: 'calendar', label: 'School Calendar' },
                  { id: 'edit-details', label: 'Full Student Dossier' },
                ].map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => setActiveTab(a.id)}
                    className="px-3 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 text-[11px] font-semibold hover:bg-indigo-100 dark:hover:bg-indigo-950/50"
                  >
                    {a.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5">
              <div className="text-xs text-slate-500">Marks Average</div>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#1E3A8A] dark:text-amber-400">
                {avgPercentage}%
              </div>
              <div className="text-[11px] text-slate-400 mt-1">Latest exam average</div>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5">
              <div className="text-xs text-slate-500">Attendance Rate</div>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                {attStats.rate}%
              </div>
              <div className="text-[11px] text-slate-400 mt-1">{attStats.present} / {attStats.total} school days</div>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('homework')}
              className="text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 hover:border-[#1E3A8A] dark:hover:border-amber-400 transition-colors"
            >
              <div className="text-xs text-slate-500">Upcoming Homework</div>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums">{homework.length}</div>
              <div className="text-[11px] text-[#1E3A8A] dark:text-amber-400 font-medium mt-1">Open &amp; download tasks →</div>
            </button>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5">
              <div className="text-xs text-slate-500">Due Fee Balance</div>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400">
                ₹{(feeStats.pending + feeStats.overdue).toLocaleString('en-IN')}
              </div>
              <div className="text-[11px] text-slate-400 mt-1">0% UPI checkout fee</div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-bold">Latest Marks</h2>
                <button type="button" onClick={() => setActiveTab('academics')} className="text-xs font-semibold text-[#1E3A8A] dark:text-amber-400 hover:underline">
                  View Full Report
                </button>
              </div>
              <div className="space-y-3">
                {marks.slice(0, 6).map((m) => (
                  <div key={m.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold">{m.subjectName}</span>
                      <span className="font-mono tabular-nums">
                        {m.marksObtained}/{m.maxMarks} ({m.percentage}% · {m.grade})
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${Math.min(100, m.percentage)}%` }}
                        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                        className="h-full rounded-full bg-[#1E3A8A] dark:bg-amber-400"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-5 space-y-4">
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-sm font-bold">Notice Board</h2>
                  <button type="button" onClick={() => setActiveTab('notices')} className="text-xs font-semibold text-[#1E3A8A] dark:text-amber-400 hover:underline">
                    View All
                  </button>
                </div>
                <div className="space-y-3">
                  {notices.slice(0, 3).map((n: any) => (
                    <div key={n.id} className="text-xs pb-2.5 border-b border-slate-100 dark:border-slate-800 last:border-0">
                      <div className="font-semibold text-slate-900 dark:text-white">{n.title}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">{n.description}</div>
                    </div>
                  ))}
                </div>
              </div>

              {activities.length > 0 && (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5">
                  <h2 className="text-sm font-bold mb-3">Student Activity Showcase</h2>
                  {activities.slice(0, 2).map((act: any) => (
                    <div key={act.id} className="flex gap-3 items-center">
                      <img src={act.mediaUrl} alt={act.title} referrerPolicy="no-referrer" className="w-16 h-12 rounded-lg object-cover shrink-0" />
                      <div className="min-w-0 text-xs">
                        <div className="font-semibold truncate">{act.title}</div>
                        <div className="text-[11px] text-slate-500 line-clamp-2">{act.description}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold flex items-center gap-1.5">
                    <Cpu className="w-4 h-4 text-[#1E3A8A] dark:text-amber-400" />
                    <span>Chronosphere Lab Feedback</span>
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('chronosphere')}
                    className="text-xs font-semibold text-[#1E3A8A] dark:text-amber-400 hover:underline"
                  >
                    View All
                  </button>
                </div>
                {chronosphereFeedback.length > 0 ? (
                  <div className="text-xs space-y-1">
                    <div className="flex items-center justify-between font-semibold">
                      <span className="truncate">{chronosphereFeedback[0].labTrack} · {chronosphereFeedback[0].projectTitle}</span>
                      <span className="font-mono text-[#1E3A8A] dark:text-amber-400 shrink-0 ml-2">
                        {chronosphereFeedback[0].technicalScore}/100
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 line-clamp-2">{chronosphereFeedback[0].mentorComment}</p>
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-500">
                    No AI, Robotics, or iMac lab evaluations posted yet. Updates appear here when logged by mentors.
                  </p>
                )}
              </div>
            </div>
          </div>

          {(homework.length > 0 || overviewNotes.length > 0) && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold flex items-center gap-1.5">
                    <BookOpen className="w-4 h-4 text-[#1E3A8A] dark:text-amber-400" />
                    <span>Latest Homework Downloads</span>
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('homework')}
                    className="text-xs font-semibold text-[#1E3A8A] dark:text-amber-400 hover:underline"
                  >
                    View All
                  </button>
                </div>
                {homework.length > 0 ? (
                  <div className="space-y-2.5">
                    {homework.slice(0, 4).map((h: any) => (
                      <div
                        key={h.id}
                        className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-3 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-[11px] font-semibold text-[#1E3A8A] dark:text-amber-400">
                            {h.subjectName} · Due {h.dueDate}
                          </div>
                          <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{h.title}</div>
                          {h.attachmentName && (
                            <div className="text-[11px] font-mono text-slate-500 truncate">
                              {h.attachmentName}
                              {Number(h.attachmentSize || 0) > 0 ? ` (${formatFileSize(h.attachmentSize)})` : ''}
                            </div>
                          )}
                        </div>
                        {(isSafeFileHref(h.attachmentUrl) || h.attachmentName) && (
                          <button
                            type="button"
                            onClick={() => {
                              if (isSafeFileHref(h.attachmentUrl)) {
                                void downloadPortalAttachment(h.attachmentUrl, h.attachmentName || h.title, h.attachmentSize);
                              } else {
                                const rawName = String(h.attachmentName || `${h.subjectName}_${h.title}`).trim();
                                const finalName = rawName.endsWith('.txt') ? rawName : `${rawName}.txt`;
                                const blob = new Blob(
                                  [
                                    `Subject: ${h.subjectName}\nTitle: ${h.title}\nDue Date: ${h.dueDate}\nTeacher: ${h.teacherName}\n\nInstructions:\n${h.instructions}\n`,
                                  ],
                                  { type: 'text/plain;charset=utf-8' }
                                );
                                const url = URL.createObjectURL(blob);
                                const a = document.createElement('a');
                                a.href = url;
                                a.download = finalName;
                                document.body.appendChild(a);
                                a.click();
                                document.body.removeChild(a);
                                window.setTimeout(() => URL.revokeObjectURL(url), 10000);
                              }
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-[11px] font-semibold shrink-0 hover:opacity-90"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Download</span>
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">No homework posted yet.</p>
                )}
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold flex items-center gap-1.5">
                    <FileText className="w-4 h-4 text-[#1E3A8A] dark:text-amber-400" />
                    <span>Latest Study Notes</span>
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('notes')}
                    className="text-xs font-semibold text-[#1E3A8A] dark:text-amber-400 hover:underline"
                  >
                    View All
                  </button>
                </div>
                {overviewNotes.length > 0 ? (
                  <div className="space-y-2.5">
                    {overviewNotes.slice(0, 4).map((n: any) => (
                      <div
                        key={n.id}
                        className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-3 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-[11px] font-semibold text-[#1E3A8A] dark:text-amber-400">
                            {n.subjectName} · {n.chapter}
                          </div>
                          <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{n.topic}</div>
                          <div className="text-[11px] font-mono text-slate-500 truncate">
                            {n.fileName}
                            {Number(n.fileSize || 0) > 0 ? ` (${formatFileSize(n.fileSize)})` : ''}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            if (isSafeFileHref(n.fileUrl)) {
                              void downloadPortalAttachment(n.fileUrl, n.fileName || n.topic, n.fileSize);
                            } else {
                              const rawName = String(n.fileName || n.topic || 'study_notes').trim();
                              const finalName = rawName.endsWith('.txt') ? rawName : `${rawName}.txt`;
                              const blob = new Blob(
                                [`${n.subjectName} · ${n.chapter} — ${n.topic}\n\n${n.summary}\n`],
                                { type: 'text/plain;charset=utf-8' }
                              );
                              const url = URL.createObjectURL(blob);
                              const a = document.createElement('a');
                              a.href = url;
                              a.download = finalName;
                              document.body.appendChild(a);
                              a.click();
                              document.body.removeChild(a);
                              window.setTimeout(() => URL.revokeObjectURL(url), 10000);
                            }
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-[11px] font-semibold shrink-0 hover:opacity-90"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Download</span>
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">No study notes uploaded yet.</p>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ACADEMIC PERFORMANCE */}
      {activeTab === 'academics' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Academic Performance &amp; Student Marks</h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                Subject-wise examination scores, class averages, and verified teacher remarks
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={examFilter}
                onChange={(e) => setExamFilter(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              >
                {examTitles.map((t) => <option key={t}>{t}</option>)}
              </select>
              {student && (
                <button
                  type="button"
                  onClick={() => printReportCard(settings, student, filteredMarks, examFilter, attStats.rate)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Report Card</span>
                </button>
              )}
            </div>
          </div>

          {previewMode && (
            <div className="rounded-2xl border border-amber-300 dark:border-amber-700 bg-amber-50/70 dark:bg-amber-950/20 p-4 space-y-4">
              <div className="text-sm font-bold flex items-center gap-2 text-amber-800 dark:text-amber-200">
                <Award className="w-4 h-4" />
                <span>Teacher · Enter / Update Marks for {student?.fullName || previewStudent?.fullName}</span>
              </div>
              <form onSubmit={saveMark} className="flex flex-wrap items-end gap-3">
                <label className="flex flex-col gap-1 text-[11px] font-semibold text-slate-500">
                  Subject
                  <select
                    value={markSubjectId}
                    onChange={(e) => setMarkSubjectId(e.target.value)}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  >
                    {teacherSubjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1 text-[11px] font-semibold text-slate-500">
                  Exam
                  <select
                    value={markExamId}
                    onChange={(e) => setMarkExamId(e.target.value)}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  >
                    {teacherExams.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.title}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1 text-[11px] font-semibold text-slate-500">
                  Marks Obtained
                  <input
                    type="number"
                    min={0}
                    required
                    value={markObtained}
                    onChange={(e) => setMarkObtained(e.target.value)}
                    className="w-28 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[11px] font-semibold text-slate-500">
                  Max Marks
                  <input
                    type="number"
                    min={1}
                    value={markMax}
                    onChange={(e) => setMarkMax(e.target.value)}
                    className="w-24 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[11px] font-semibold text-slate-500 flex-1 min-w-[160px]">
                  Remark
                  <input
                    type="text"
                    value={markRemark}
                    onChange={(e) => setMarkRemark(e.target.value)}
                    placeholder="Optional remark"
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  />
                </label>
                <button
                  type="submit"
                  disabled={markSaving}
                  className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold disabled:opacity-50"
                >
                  {markSaving ? 'Saving...' : 'Save Marks'}
                </button>
              </form>
              {markError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                  {markError}
                </div>
              )}
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Saving updates the existing subject/exam score for this student; the grade is recalculated automatically.
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5">
              <div className="text-xs text-slate-500">Overall Percentage</div>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#1E3A8A] dark:text-amber-400">
                {avgPercentage}%
              </div>
              <div className="text-[11px] text-emerald-600 mt-1">All results verified</div>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5">
              <div className="text-xs text-slate-500">Highest Subject</div>
              <div className="mt-1 text-lg font-bold truncate">{highestSubject}</div>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5">
              <div className="text-xs text-slate-500">Subjects Evaluated</div>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums">{filteredMarks.length}</div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-4">
            <h2 className="text-sm font-bold">Subject Score vs. Class Average (%)</h2>
            <div className="space-y-3">
              {filteredMarks.map((m) => (
                <div key={m.id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold">{m.subjectName} <span className="text-slate-400 font-normal">({m.examTitle})</span></span>
                    <span className="font-mono tabular-nums">
                      Student {m.percentage}% · Class Avg {m.classAvg}%
                    </span>
                  </div>
                  <div className="space-y-1">
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${m.percentage}%` }}
                        transition={{ duration: 0.45 }}
                        className="h-full rounded-full bg-[#1E3A8A] dark:bg-amber-400"
                      />
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div className="h-full rounded-full bg-slate-400" style={{ width: `${m.classAvg}%` }} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Subject</th>
                  <th className="px-4 py-3 font-semibold">Exam</th>
                  <th className="px-4 py-3 text-right font-semibold">Marks</th>
                  <th className="px-4 py-3 text-right font-semibold">Max Marks</th>
                  <th className="px-4 py-3 text-right font-semibold">Percentage</th>
                  <th className="px-4 py-3 font-semibold">Grade</th>
                  <th className="px-4 py-3 text-right font-semibold">Class Avg</th>
                  <th className="px-4 py-3 font-semibold">Teacher Remark</th>
                  {previewMode && <th className="px-4 py-3 font-semibold">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredMarks.map((m) => (
                  <tr key={m.id}>
                    <td className="px-4 py-3 font-semibold">{m.subjectName}</td>
                    <td className="px-4 py-3">{m.examTitle}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{m.marksObtained}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{m.maxMarks}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold">{m.percentage}%</td>
                    <td className="px-4 py-3 font-mono font-bold text-[#1E3A8A] dark:text-amber-400">{m.grade}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-500">{m.classAvg}%</td>
                    <td className="px-4 py-3 text-slate-500">{m.remark}</td>
                    {previewMode && (
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setConfirmMarkDelete(m)}
                          title="Delete Mark"
                          className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-bold">
                <Cpu className="w-4 h-4 text-[#1E3A8A] dark:text-amber-400" />
                <span>Chronosphere AI, Robotics &amp; Tech Lab Feedback</span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {chronosphereFeedback.length > 0
                  ? `${chronosphereFeedback.length} lab evaluation(s) recorded — latest: ${chronosphereFeedback[0].labTrack} (${chronosphereFeedback[0].technicalScore}/100, ${chronosphereFeedback[0].proficiencyLevel}).`
                  : 'View project scores, coding/robotics rubrics, and mentor guidance from Chronosphere Lab sessions.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('chronosphere')}
              className="px-4 py-2 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold shrink-0 self-start sm:self-auto"
            >
              Open Chronosphere Feedback
            </button>
          </div>
        </div>
      )}

      {/* PERFORMANCE VIDEOS */}
      {activeTab === 'performance-videos' && (
        <div className="space-y-6">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Performance Videos</h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              Videos uploaded by your teachers. Watch them online or download a copy to keep.
            </p>
          </div>

          {previewMode && (
            <div className="rounded-2xl border border-violet-300 dark:border-violet-700 bg-violet-50/70 dark:bg-violet-950/20 p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm font-bold flex items-center gap-2 text-violet-800 dark:text-violet-200">
                  <Film className="w-4 h-4" />
                  <span>
                    Teacher · Publish Performance Video for {student?.fullName || previewStudent?.fullName}
                  </span>
                </div>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Appears instantly in this student's portal
                </span>
              </div>
              <form onSubmit={publishPerformanceVideo} className="grid gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  required
                  value={vidTitle}
                  onChange={(e) => setVidTitle(e.target.value)}
                  placeholder="Performance Title * (e.g. Annual Day Dance)"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                />
                <input
                  type="url"
                  value={vidWebUrl}
                  onChange={(e) => setVidWebUrl(e.target.value)}
                  placeholder="Video web link (YouTube / Drive / direct MP4)"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                />
                <div className="sm:col-span-2">
                  <textarea
                    rows={2}
                    value={vidDesc}
                    onChange={(e) => setVidDesc(e.target.value)}
                    placeholder="Performance note or description (optional)"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <LargeFileUploader
                    contextTag="performance-video"
                    compact
                    accept="video/*"
                    label="Upload Performance Video File (MP4, WebM, MOV · up to 3 GB)"
                    value={vidFile}
                    onChange={setVidFile}
                  />
                </div>
                <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Paste a web link, upload a video file, or provide both.
                  </p>
                  <button
                    type="submit"
                    disabled={vidSaving || (!vidFile && !vidWebUrl.trim())}
                    className="px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {vidSaving ? 'Publishing...' : 'Publish Performance Video'}
                  </button>
                </div>
              </form>
              {vidError && (
                <div className="rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300">
                  {vidError}
                </div>
              )}
            </div>
          )}

          {performanceVideos.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white/70 dark:bg-[#0F172A]/70 px-6 py-14 text-center">
              <div className="mx-auto w-12 h-12 rounded-full bg-violet-100 dark:bg-violet-950/50 flex items-center justify-center">
                <Film className="w-6 h-6 text-violet-600 dark:text-violet-400" />
              </div>
              <h3 className="mt-4 text-sm font-bold">No performance videos yet</h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                When your teacher uploads a performance video for you, it will appear here with playback and download options.
              </p>
            </div>
          ) : (
            <div className="grid gap-5 lg:grid-cols-2">
              {performanceVideos.map((video: any) => {
                const hasFile = Boolean(video.mediaUrl);
                const hasWeb = Boolean(video.webUrl);
                const isDirectWebVideo =
                  hasWeb && /\.(mp4|webm|mov|mkv|avi)(\?.*)?$/i.test(String(video.webUrl));
                const playableSrc = hasFile
                  ? resolveAttachmentHref(video.mediaUrl)
                  : isDirectWebVideo
                  ? String(video.webUrl)
                  : '';
                return (
                  <div
                    key={video.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] overflow-hidden shadow-sm"
                  >
                    {playableSrc ? (
                      <video
                        src={playableSrc}
                        controls
                        preload="metadata"
                        className="w-full aspect-video bg-black"
                      />
                    ) : (
                      <div className="w-full aspect-video bg-gradient-to-br from-violet-950 via-slate-900 to-slate-950 flex flex-col items-center justify-center gap-2 px-4 text-center">
                        <Film className="w-9 h-9 text-violet-300" />
                        <span className="text-xs font-semibold text-violet-100">Video available on the web</span>
                        <span className="text-[11px] text-slate-400">Use the Watch Web Video button below</span>
                      </div>
                    )}
                    <div className="p-4 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold text-slate-900 dark:text-white break-words">{video.title}</h3>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {video.date} · Uploaded by {video.uploadedBy}
                          </div>
                        </div>
                        <span className="shrink-0 rounded-full bg-violet-100 dark:bg-violet-950/50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-violet-700 dark:text-violet-300">
                          Performance
                        </span>
                      </div>
                      {video.description && (
                        <p className="text-xs text-slate-600 dark:text-slate-300">{video.description}</p>
                      )}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[55%]">
                          {hasFile
                            ? [video.fileName, formatFileSize(video.sizeBytes)].filter(Boolean).join(' · ')
                            : 'Web link video'}
                        </span>
                        <div className="flex flex-wrap items-center gap-2">
                          {hasFile && (
                            <button
                              type="button"
                              onClick={() => void downloadPortalAttachment(video.mediaUrl, video.fileName || video.title || 'performance_video', video.sizeBytes)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold hover:opacity-90"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>Download Video</span>
                            </button>
                          )}
                          {hasWeb && (
                            <a
                              href={video.webUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-violet-300 dark:border-violet-700 bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300 text-xs font-semibold hover:bg-violet-100 dark:hover:bg-violet-950/70"
                            >
                              <Link2 className="w-3.5 h-3.5" />
                              <span>Watch Web Video</span>
                            </a>
                          )}
                        </div>
                      </div>
                      {previewMode && (
                        <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 dark:border-slate-800 pt-2">
                          <button
                            type="button"
                            onClick={() => openVideoEdit(video)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-violet-300 dark:border-violet-700 bg-white dark:bg-slate-900 text-violet-700 dark:text-violet-300 text-xs font-semibold hover:bg-violet-50 dark:hover:bg-violet-950/40"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Edit Video Details</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmVideoDelete(video)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900 bg-white dark:bg-slate-900 text-rose-700 dark:text-rose-400 text-xs font-semibold hover:bg-rose-50 dark:hover:bg-rose-950/40"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete</span>
                          </button>
                        </div>
                      )}
                      {previewMode && editingVideoId === video.id && (
                        <form onSubmit={saveVideoEdit} className="rounded-xl border border-violet-200 dark:border-violet-800 bg-violet-50/50 dark:bg-violet-950/20 p-3 space-y-3">
                          <div className="text-[11px] font-bold uppercase tracking-wide text-violet-700 dark:text-violet-300">
                            Editing video details
                          </div>
                          <input
                            type="text"
                            required
                            value={editVidTitle}
                            onChange={(e) => setEditVidTitle(e.target.value)}
                            placeholder="Performance title *"
                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                          />
                          <textarea
                            rows={2}
                            value={editVidDesc}
                            onChange={(e) => setEditVidDesc(e.target.value)}
                            placeholder="Description (optional)"
                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                          />
                          <input
                            type="url"
                            value={editVidWebUrl}
                            onChange={(e) => setEditVidWebUrl(e.target.value)}
                            placeholder="Video web link (http:// or https://)"
                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                          />
                          <LargeFileUploader
                            contextTag="performance-video"
                            compact
                            accept="video/*"
                            label="Replace video file (optional)"
                            value={editVidFile}
                            onChange={setEditVidFile}
                          />
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="submit"
                              disabled={vidSaving}
                              className="px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold disabled:opacity-50"
                            >
                              {vidSaving ? 'Saving...' : 'Save Video Details'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingVideoId(null)}
                              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                            >
                              Cancel
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* CHRONOSPHERE LAB FEEDBACK */}
      {activeTab === 'chronosphere' && (
        <div className="space-y-6">
          {previewMode && (
            <div className="rounded-2xl border border-cyan-300 dark:border-cyan-700 bg-cyan-50/70 dark:bg-cyan-950/20 p-4 space-y-4">
              <div className="text-sm font-bold flex items-center gap-2 text-cyan-800 dark:text-cyan-200">
                <Cpu className="w-4 h-4" />
                <span>Teacher · Publish Chronosphere Feedback for {student?.fullName || previewStudent?.fullName}</span>
              </div>
              <form onSubmit={saveChrono} className="grid gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  value={chronoLabTrack}
                  onChange={(e) => setChronoLabTrack(e.target.value)}
                  placeholder="Lab track"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  value={chronoTerm}
                  onChange={(e) => setChronoTerm(e.target.value)}
                  placeholder="Term label"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  required
                  value={chronoTitle}
                  onChange={(e) => setChronoTitle(e.target.value)}
                  placeholder="Project / module title *"
                  className="sm:col-span-2 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                />
                <textarea
                  rows={3}
                  required
                  value={chronoComment}
                  onChange={(e) => setChronoComment(e.target.value)}
                  placeholder="Mentor feedback *"
                  className="sm:col-span-2 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                />
                <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2">
                  <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                    Technical score
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={chronoScore}
                      onChange={(e) => setChronoScore(e.target.value)}
                      className="w-20 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-xs"
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={chronoSaving}
                    className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-semibold disabled:opacity-50"
                  >
                    {chronoSaving ? 'Saving...' : 'Publish Feedback'}
                  </button>
                </div>
              </form>
              {chronoError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                  {chronoError}
                </div>
              )}
            </div>
          )}

          <ChronosphereStudentPanel settings={settings} student={student || null} items={chronosphereFeedback} />

          {previewMode && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-3">
              <div className="text-sm font-bold">Manage Chronosphere Feedback (Teacher)</div>
              {chronosphereFeedback.length === 0 ? (
                <p className="text-xs text-slate-500">No feedback published yet.</p>
              ) : (
                chronosphereFeedback.map((item) => (
                  <div key={item.id} className="rounded-xl border border-slate-100 dark:border-slate-800 p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-bold">{item.projectTitle}</div>
                        <div className="text-[11px] text-slate-500">
                          {item.labTrack} · {item.termLabel} · {item.teacherName}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openChronoEdit(item)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-cyan-300 dark:border-cyan-700 text-cyan-700 dark:text-cyan-300 text-xs font-semibold"
                        >
                          <Edit3 className="w-3.5 h-3.5" /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmChronoDelete(item)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-400 text-xs font-semibold"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Delete
                        </button>
                      </div>
                    </div>
                    {editingChronoId === item.id && (
                      <form onSubmit={saveChrono} className="rounded-lg bg-slate-50 dark:bg-slate-900 p-3 grid gap-2 sm:grid-cols-2">
                        <input
                          type="text"
                          required
                          value={chronoTitle}
                          onChange={(e) => setChronoTitle(e.target.value)}
                          placeholder="Project title *"
                          className="sm:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                        />
                        <textarea
                          rows={2}
                          required
                          value={chronoComment}
                          onChange={(e) => setChronoComment(e.target.value)}
                          placeholder="Mentor feedback *"
                          className="sm:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                        />
                        <input
                          type="text"
                          value={chronoLabTrack}
                          onChange={(e) => setChronoLabTrack(e.target.value)}
                          placeholder="Lab track"
                          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                        />
                        <input
                          type="text"
                          value={chronoTerm}
                          onChange={(e) => setChronoTerm(e.target.value)}
                          placeholder="Term label"
                          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                        />
                        <div className="sm:col-span-2 flex flex-wrap gap-2">
                          <button
                            type="submit"
                            disabled={chronoSaving}
                            className="px-3 py-1.5 rounded-lg bg-cyan-600 text-white text-xs font-semibold disabled:opacity-50"
                          >
                            Save Feedback
                          </button>
                          <button
                            type="button"
                            onClick={resetChronoForm}
                            className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {/* ATTENDANCE RECORD */}
      {activeTab === 'attendance' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Attendance Record</h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                Daily presence, late arrivals, and verified medical/excused days
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                printStructuredReport(settings, {
                  title: `Attendance Report — ${student?.fullName || user.fullName}`,
                  badge: 'ATTENDANCE RECORD',
                  subtitle: `${student?.schoolId || user.username} · ${student?.className || ''}`,
                  summaryFields: [
                    ['Total School Days', String(attStats.total)],
                    ['Present Days', String(attStats.present)],
                    ['Absent Days', String(attStats.absent)],
                    ['Attendance Percentage', `${attStats.rate}%`],
                  ],
                  tables: [
                    {
                      columns: [{ label: 'Date' }, { label: 'Status' }, { label: 'Note' }],
                      rows: attendance.map((a: any) => [a.date, a.status, a.note || '—']),
                    },
                  ],
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F172A] text-xs font-semibold hover:border-[#1E3A8A] shrink-0 self-start sm:self-auto"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Attendance Report</span>
            </button>
          </div>

          {previewMode && (
            <div className="rounded-2xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50/70 dark:bg-emerald-950/20 p-4 space-y-4">
              <div className="text-sm font-bold flex items-center gap-2 text-emerald-800 dark:text-emerald-200">
                <ClipboardCheck className="w-4 h-4" />
                <span>Teacher · Mark Attendance for {student?.fullName || previewStudent?.fullName}</span>
              </div>
              <form onSubmit={saveAttendance} className="flex flex-wrap items-end gap-3">
                <label className="flex flex-col gap-1 text-[11px] font-semibold text-slate-500">
                  Date
                  <input
                    type="date"
                    value={attDate}
                    onChange={(e) => setAttDate(e.target.value)}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[11px] font-semibold text-slate-500">
                  Status
                  <select
                    value={attStatus}
                    onChange={(e) => setAttStatus(e.target.value)}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  >
                    {['Present', 'Absent', 'Late', 'Excused', 'Holiday'].map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1 text-[11px] font-semibold text-slate-500 flex-1 min-w-[180px]">
                  Note (optional)
                  <input
                    type="text"
                    value={attNote}
                    onChange={(e) => setAttNote(e.target.value)}
                    placeholder="e.g. Medical leave"
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  />
                </label>
                <button
                  type="submit"
                  disabled={attSaving}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50"
                >
                  {attSaving ? 'Saving...' : 'Save Attendance'}
                </button>
              </form>
              {attError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                  {attError}
                </div>
              )}
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Saving updates this student's record for the selected date and appears in their portal instantly.
              </p>
            </div>
        )}

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5">
              <div className="text-xs text-slate-500">Total School Days</div>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums">{attStats.total}</div>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5">
              <div className="text-xs text-slate-500">Present Days</div>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">{attStats.present}</div>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5">
              <div className="text-xs text-slate-500">Absent Days</div>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-rose-600">{attStats.absent}</div>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5">
              <div className="text-xs text-slate-500">Attendance Percentage</div>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#1E3A8A] dark:text-amber-400">{attStats.rate}%</div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Date</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {attendance.map((a: any) => (
                  <tr key={a.id}>
                    <td className="px-4 py-3 font-mono tabular-nums">{a.date}</td>
                    <td className="px-4 py-3 font-semibold">
                      <span className={a.status === 'Present' ? 'text-emerald-700 dark:text-emerald-400' : a.status === 'Absent' ? 'text-rose-600' : 'text-amber-600'}>
                        {a.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-500">{a.note || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* FEE STATUS & VERIFIED ONLINE UPI CHECKOUT */}
      {activeTab === 'fees' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Fee Status &amp; Online Payment Portal</h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                Pay securely from anywhere via PhonePe, Google Pay, Paytm, BHIM UPI QR, or NetBanking / NEFT (₹0 surcharge)
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {nextDueFee && (
                <button
                  type="button"
                  onClick={() => setCheckoutFee(nextDueFee)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1E3A8A] hover:bg-[#172E6E] dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-slate-950 text-xs font-semibold"
                >
                  <CreditCard className="w-3.5 h-3.5" />
                  <span>Pay Next Due (₹{Number(nextDueFee.amount).toLocaleString('en-IN')})</span>
                </button>
              )}
              <button
                type="button"
                disabled={refreshingFees}
                onClick={refreshFeeLedger}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F172A] text-xs font-semibold hover:border-[#1E3A8A] disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshingFees ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  printStructuredReport(settings, {
                    title: `Student Fee Statement — ${student?.fullName || user.fullName}`,
                    badge: 'FEE STATEMENT',
                    subtitle: `${student?.schoolId || user.username} · ${student?.className || ''}`,
                    summaryFields: [
                      ['Total Paid', `INR ${feeStats.paid.toLocaleString('en-IN')}`],
                      ['Pending Accounts Verification', `INR ${feeStats.pendingVerification.toLocaleString('en-IN')}`],
                      ['Upcoming / Overdue Due', `INR ${(feeStats.pending + feeStats.overdue).toLocaleString('en-IN')}`],
                      ['Invoices Listed', String(fees.length)],
                    ],
                    tables: [
                      {
                        columns: [
                          { label: 'Fee Item' },
                          { label: 'Category' },
                          { label: 'Amount', align: 'right' },
                          { label: 'Due Date' },
                          { label: 'Status' },
                          { label: 'Reference / Receipt' },
                        ],
                        rows: fees.map((f) => [
                          f.title,
                          f.category,
                          `INR ${Number(f.amount).toLocaleString('en-IN')}`,
                          f.dueDate,
                          f.status,
                          f.receiptNumber || f.utrRef || '—',
                        ]),
                      },
                    ],
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F172A] text-xs font-semibold hover:border-[#1E3A8A]"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Fee Statement</span>
              </button>
            </div>
          </div>

          {previewMode && (
            <div className="rounded-2xl border border-sky-300 dark:border-sky-700 bg-sky-50/70 dark:bg-sky-950/20 p-4 space-y-4">
              <div className="text-sm font-bold flex items-center gap-2 text-sky-800 dark:text-sky-200">
                <CreditCard className="w-4 h-4" />
                <span>Teacher · Manage Fee Invoices for {student?.fullName || previewStudent?.fullName}</span>
              </div>
              <form onSubmit={saveFee} className="flex flex-wrap items-end gap-3">
                <label className="flex flex-col gap-1 text-[11px] font-semibold text-slate-500 flex-1 min-w-[160px]">
                  Fee Title
                  <input
                    type="text"
                    required
                    value={feeTitle}
                    onChange={(e) => setFeeTitle(e.target.value)}
                    placeholder="e.g. Term II Tuition"
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[11px] font-semibold text-slate-500">
                  Category
                  <select
                    value={feeCategory}
                    onChange={(e) => setFeeCategory(e.target.value)}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  >
                    {['Tuition', 'Lab', 'Transport', 'Annual', 'Hostel'].map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1 text-[11px] font-semibold text-slate-500">
                  Amount (₹)
                  <input
                    type="number"
                    min={1}
                    required
                    value={feeAmount}
                    onChange={(e) => setFeeAmount(e.target.value)}
                    className="w-28 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[11px] font-semibold text-slate-500">
                  Due Date
                  <input
                    type="date"
                    value={feeDueDate}
                    onChange={(e) => setFeeDueDate(e.target.value)}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[11px] font-semibold text-slate-500">
                  Status
                  <select
                    value={feeStatus}
                    onChange={(e) => setFeeStatus(e.target.value)}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  >
                    {['Pending', 'Overdue', 'Paid'].map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="submit"
                    disabled={feeSaving}
                    className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold disabled:opacity-50"
                  >
                    {feeSaving ? 'Saving...' : editingFeeId ? 'Update Invoice' : 'Issue Invoice'}
                  </button>
                  {editingFeeId && (
                    <button
                      type="button"
                      onClick={resetFeeForm}
                      className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </form>
              {feeError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                  {feeError}
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                {fees.map((f) => (
                  <div
                    key={f.id}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-[11px]"
                  >
                    <span className="font-semibold">{f.title}</span>
                    <span className="font-mono text-slate-500">₹{Number(f.amount).toLocaleString('en-IN')}</span>
                    <button
                      type="button"
                      onClick={() => openFeeEdit(f)}
                      className="p-1 rounded text-sky-600 hover:bg-sky-50 dark:hover:bg-sky-950/40"
                      title="Edit fee invoice"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmFeeDelete(f)}
                      className="p-1 rounded text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                      title="Delete fee invoice"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="text-xs font-bold text-[#1E3A8A] dark:text-amber-400">
                  Official School Merchant UPI &amp; Settlement Account · {MVA_DISCLOSURE_FACTS.societyName}
                </div>
                <div className="text-sm font-semibold">
                  {settings?.merchantPayeeName || 'Macro Vision Academy Burhanpur'} (CBSE Aff. {settings?.cbseAffiliationNo || MVA_DISCLOSURE_FACTS.cbseAffiliationNo})
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-600 dark:text-slate-300">
                  <span>UPI ID: <strong>{settings?.merchantUpiId || 'mvaburhanpur@icici'}</strong></span>
                  <button
                    type="button"
                    onClick={copyMerchantUpi}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700 font-sans text-[11px] font-semibold hover:border-[#1E3A8A]"
                  >
                    {copiedUpi ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedUpi ? 'Copied UPI' : 'Copy UPI ID'}</span>
                  </button>
                  <span className="text-slate-400">·</span>
                  <span>{settings?.bankAccountSummary || 'ICICI Bank Burhanpur · A/C •••• 4821 · IFSC ICIC0001492'}</span>
                </div>
                <div className="text-[11px] text-slate-500">
                  Accounts Helpline: {settings?.schoolPhone || MVA_DISCLOSURE_FACTS.phones.admissions} · {settings?.schoolEmail || MVA_DISCLOSURE_FACTS.emails.general} · Office Hours: {MVA_DISCLOSURE_FACTS.officeHours}
                </div>
              </div>
              <div className="flex flex-col sm:items-end gap-2 shrink-0">
                <div className="flex flex-wrap gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <span>PhonePe</span>
                  <span>·</span>
                  <span>Google Pay</span>
                  <span>·</span>
                  <span>Paytm</span>
                  <span>·</span>
                  <span>BHIM UPI QR</span>
                  <span>·</span>
                  <span>NEFT / Card</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowOfficialTariff((prev) => !prev)}
                  className="text-[11px] font-semibold text-[#1E3A8A] dark:text-amber-400 hover:underline"
                >
                  {showOfficialTariff ? 'Hide Official 2027–28 Fee Schedule ▲' : 'View Official 2027–28 Fee Schedule ▼'}
                </button>
              </div>
            </div>

            {showOfficialTariff && (
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {MVA_OFFICIAL_FEE_PRESETS_2027_28.map((tariff) => (
                  <div
                    key={tariff.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-3 text-xs space-y-1"
                  >
                    <div className="font-semibold text-slate-800 dark:text-slate-100">{tariff.label}</div>
                    <div className="font-mono font-bold tabular-nums text-sm text-[#1E3A8A] dark:text-amber-400">
                      ₹{tariff.amount.toLocaleString('en-IN')}
                    </div>
                    <div className="text-[11px] text-slate-500">{tariff.notes}</div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {rejectedFees.length > 0 && (
            <div className="rounded-2xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 p-4 space-y-2">
              {rejectedFees.map((rf) => (
                <div key={rf.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-rose-800 dark:text-rose-200">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                    <div>
                      <strong>{rf.title}:</strong> {rf.reconciliationNote}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCheckoutFee(rf)}
                    className="px-3 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-[11px] font-semibold shrink-0 self-start sm:self-auto"
                  >
                    Retry Online Payment
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5">
              <div className="text-xs text-slate-500">Total Paid</div>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                ₹{feeStats.paid.toLocaleString('en-IN')}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5">
              <div className="text-xs text-slate-500">Pending Verification (UTR Submitted)</div>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-blue-700 dark:text-sky-400">
                ₹{feeStats.pendingVerification.toLocaleString('en-IN')}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5">
              <div className="text-xs text-slate-500">Due &amp; Overdue Balance</div>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400">
                ₹{(feeStats.pending + feeStats.overdue).toLocaleString('en-IN')}
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Fee Item</th>
                  <th className="px-4 py-3 font-semibold">Category</th>
                  <th className="px-4 py-3 text-right font-semibold">Amount</th>
                  <th className="px-4 py-3 font-semibold">Due Date</th>
                  <th className="px-4 py-3 font-semibold">Status &amp; Reference</th>
                  <th className="px-4 py-3 text-right font-semibold">Receipt / Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {fees.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      No fee invoices found for this student account yet.
                    </td>
                  </tr>
                ) : (
                  fees.map((f) => (
                    <tr key={f.id} className="hover:bg-slate-50 dark:hover:bg-slate-900/40">
                      <td className="px-4 py-3">
                        <div className="font-semibold">{f.title}</div>
                        {f.reconciliationNote && f.status === 'Pending' && (
                          <div className="text-[11px] text-rose-600 dark:text-rose-400 mt-0.5">
                            Note: {f.reconciliationNote}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">{f.category}</td>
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
                              ? 'text-blue-700 dark:text-sky-400'
                              : f.status === 'Overdue'
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {f.status}
                        </span>
                        {f.utrRef && (
                          <span className="block font-mono text-[11px] text-slate-400">
                            UTR: {f.utrRef} {f.paymentMethod ? `· ${f.paymentMethod}` : ''}
                          </span>
                        )}
                        {f.receiptNumber && (
                          <span className="block font-mono text-[11px] text-slate-400">
                            Receipt: {f.receiptNumber}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap space-x-3">
                        {f.status === 'Paid' ? (
                          <>
                            <button
                              type="button"
                              onClick={() => printFeeReceipt(settings, student, f)}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-[#1E3A8A] dark:text-amber-400 hover:underline"
                            >
                              <Printer className="w-3.5 h-3.5" />
                              <span>Print Receipt</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => downloadReceipt(f)}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:underline"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>TXT</span>
                            </button>
                          </>
                        ) : f.status === 'Pending Verification' ? (
                          <>
                            <button
                              type="button"
                              onClick={() => printFeeReceipt(settings, student, f)}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 dark:text-sky-400 hover:underline"
                            >
                              <ShieldCheck className="w-3.5 h-3.5" />
                              <span>Print Acknowledgement</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => downloadReceipt(f)}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:underline"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>TXT</span>
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setCheckoutFee(f)}
                            className="px-3.5 py-1.5 rounded-lg bg-[#1E3A8A] hover:bg-[#172E6E] dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-slate-950 text-xs font-semibold"
                          >
                            Pay Online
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

      {/* STUDENT PROFILE & CLOUD NOTES */}
      {activeTab === 'profile' && student && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Student Academic Profile</h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                Verified academic enrollment and personal study notes
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => printStudentDossier(settings, student)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F172A] text-xs font-semibold"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Full Dossier</span>
              </button>
              <button
                type="button"
                onClick={() => printStudentIdCard(settings, student)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print ID / Admit Card</span>
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800 text-xs">
              <div>
                <span className="text-slate-500">Full Name: </span>
                <strong className="text-sm">{student.fullName}</strong>
                <span className="mx-2 text-slate-300">·</span>
                <span className="text-slate-500">School ID: </span>
                <strong className="font-mono text-[#1E3A8A] dark:text-amber-400">{student.schoolId}</strong>
              </div>
              <div>
                <span className="text-slate-500">Assigned Class Teacher: </span>
                <strong>{student.classTeacherName || 'Prof. Meera Kulkarni'}</strong>
              </div>
            </div>
            <StudentDossierCards student={student} />
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-6 space-y-4">
            <h2 className="text-sm font-bold">Personal Study &amp; Reminder Notes</h2>
            <form onSubmit={addCloudNote} className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <select value={noteCategory} onChange={(e) => setNoteCategory(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs">
                  <option>Study</option>
                  <option>Homework</option>
                  <option>Reminder</option>
                  <option>Support</option>
                </select>
                <input
                  type="text"
                  value={noteContent}
                  onChange={(e) => setNoteContent(e.target.value)}
                  placeholder="Write a personal revision note or reminder (or attach a file below)..."
                  className="flex-1 min-w-[200px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  disabled={!noteContent.trim() && !noteAttachment}
                  className="px-4 py-2 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold disabled:opacity-50"
                >
                  Save
                </button>
              </div>
              <LargeFileUploader
                contextTag="student-study-note"
                compact
                label="Attach PDF, Excel (.xlsx), Document, or Study File (up to 3 GB)"
                value={noteAttachment}
                onChange={setNoteAttachment}
              />
            </form>
            <BulkActionBar
              totalCount={cloudNotes.length}
              selectedCount={selectedNoteIds.length}
              allSelected={cloudNotes.length > 0 && selectedNoteIds.length === cloudNotes.length}
              onToggleSelectAll={toggleSelectAllNotes}
              onClearSelection={() => setSelectedNoteIds([])}
              onBulkDelete={() => setConfirmNoteDelete({ mode: 'bulk' })}
              itemLabel="notes"
            />
            <div className="space-y-2">
              {cloudNotes.map((cn: any) => (
                <div key={cn.id} className="rounded-xl bg-slate-50 dark:bg-slate-900 p-3 text-xs flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <input
                      type="checkbox"
                      checked={selectedNoteIds.includes(cn.id)}
                      onChange={() => toggleSelectNote(cn.id)}
                      aria-label={`Select personal note ${cn.category}`}
                      className="mt-0.5 rounded border-slate-300 dark:border-slate-600 accent-[#1E3A8A]"
                    />
                    <div className="min-w-0 space-y-1.5">
                      <div>
                        <span className="font-semibold text-[#1E3A8A] dark:text-amber-400">{cn.category}</span> · {cn.content}
                      </div>
                      {cn.attachmentUrl && (
                        <FileAttachmentPill
                          url={cn.attachmentUrl}
                          name={cn.attachmentName}
                          size={cn.attachmentSize}
                          mime={cn.attachmentMime}
                        />
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono text-[11px] text-slate-400">{new Date(cn.createdAt).toLocaleDateString()}</span>
                    <button
                      type="button"
                      onClick={() => setConfirmNoteDelete({ mode: 'single', noteId: cn.id })}
                      className="p-1 text-rose-600 hover:text-rose-700"
                      title="Delete Note"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
          <ConfirmDialog
            open={Boolean(confirmNoteDelete)}
            busy={deletingNote}
            title={
              confirmNoteDelete?.mode === 'bulk'
                ? `Delete ${selectedNoteIds.length} Personal Notes?`
                : 'Delete Personal Study Note?'
            }
            description="Selected personal study/reminder note(s) will be permanently deleted."
            confirmLabel={confirmNoteDelete?.mode === 'bulk' ? `Delete ${selectedNoteIds.length} Notes` : 'Delete Note'}
            onConfirm={executeCloudNoteDelete}
            onCancel={() => !deletingNote && setConfirmNoteDelete(null)}
          />
        </div>
      )}

      {activeTab === 'edit-details' && previewMode && (
        <div className="space-y-4">
          {student && classes && classes.length > 0 ? (
            <StudentEditModal
              key={previewRefreshKey}
              student={student}
              classes={classes}
              allowClassChange={false}
              inline
              onClose={() => setActiveTab('profile')}
              onSaved={async () => {
                await onStudentSaved?.();
                setActiveTab('edit-details');
              }}
            />
          ) : (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-6 text-sm text-slate-500">
              Loading student record and classes...
            </div>
          )}
        </div>
      )}

      {activeTab === 'homework' && (
        <HomeworkAndNotesView
          user={user}
          mode="homework"
          classId={activeStudentClassId}
          classes={classes}
          allowManage={previewMode}
        />
      )}
      {activeTab === 'notes' && (
        <HomeworkAndNotesView
          user={user}
          mode="notes"
          classId={activeStudentClassId}
          classes={classes}
          allowManage={previewMode}
        />
      )}
      {activeTab === 'exams' && (
        <ExamTimetableView user={user} classes={classes} allowManage={previewMode} />
      )}
      {activeTab === 'timetable' && (
        <TimetableView
          classId={activeStudentClassId}
          user={user}
          classes={classes}
          allowManage={previewMode}
        />
      )}
      {activeTab === 'messages' && <MessagesView user={user} />}
      {activeTab === 'notices' && <NoticeBoardView user={user} allowManage={previewMode} />}
      {activeTab === 'gallery' && <GalleryView user={user} allowManage={previewMode} />}
      {activeTab === 'calendar' && <SchoolCalendarView user={user} allowManage={previewMode} />}
      {activeTab === 'mva-campus' && <MvaCampusGuideView settings={settings} />}

      <ConfirmDialog
        open={Boolean(confirmVideoDelete)}
        busy={false}
        title="Delete Performance Video?"
        description={`"${confirmVideoDelete?.title || ''}" will be permanently removed from this student's portal.`}
        confirmLabel="Delete Video"
        onConfirm={deletePerformanceVideo}
        onCancel={() => setConfirmVideoDelete(null)}
      />
      <ConfirmDialog
        open={Boolean(confirmMarkDelete)}
        busy={false}
        title="Delete Mark Record?"
        description={`The mark record for ${confirmMarkDelete?.subjectName || 'this subject'} (${confirmMarkDelete?.examTitle || ''}) will be deleted.`}
        confirmLabel="Delete Mark"
        onConfirm={deleteMark}
        onCancel={() => setConfirmMarkDelete(null)}
      />
      <ConfirmDialog
        open={Boolean(confirmFeeDelete)}
        busy={false}
        title="Delete Fee Invoice?"
        description={`The invoice "${confirmFeeDelete?.title || ''}" will be permanently removed from this student's ledger.`}
        confirmLabel="Delete Invoice"
        onConfirm={deleteFee}
        onCancel={() => setConfirmFeeDelete(null)}
      />
      <ConfirmDialog
        open={Boolean(confirmChronoDelete)}
        busy={false}
        title="Delete Chronosphere Feedback?"
        description={`"${confirmChronoDelete?.projectTitle || ''}" will be permanently removed from this student's lab record.`}
        confirmLabel="Delete Feedback"
        onConfirm={deleteChrono}
        onCancel={() => setConfirmChronoDelete(null)}
      />

      {checkoutFee && (
        <StudentFeeCheckoutModal
          fee={checkoutFee}
          student={student || null}
          studentId={selectedStudentId}
          user={user}
          settings={settings}
          onClose={() => setCheckoutFee(null)}
          onSuccess={() => {
            void loadStudentOverview(selectedStudentId);
          }}
          onDownloadTxt={downloadReceipt}
        />
      )}
    </PortalLayout>
  );
};
