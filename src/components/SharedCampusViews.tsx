import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Calendar as CalendarIcon,
  Check,
  CheckCheck,
  Clock,
  Download,
  FileText,
  Image as ImageIcon,
  Megaphone,
  MessageSquare,
  Pencil,
  Pin,
  Plus,
  Printer,
  Reply,
  Search,
  Send,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  AuthUser,
  ClassItem,
  EventItem,
  ExamItem,
  GalleryItem,
  HomeworkItem,
  MessageContact,
  MessageItem,
  NoticeItem,
  StudyNoteItem,
  SubjectItem,
  TimetableRow,
} from '../types';
import { apiFetch } from '../lib/api';
import { downloadPortalAttachment, formatFileSize, isSafeFileHref, UploadedFileResult } from '../lib/fileUploadClient';
import { printStructuredReport } from '../lib/printDocuments';
import { BulkActionBar } from './BulkActionBar';
import { ConfirmDialog } from './ConfirmDialog';
import { FileAttachmentPill, LargeFileUploader } from './LargeFileUploader';

export const NoticeBoardView: React.FC<{ user: AuthUser; allowManage?: boolean }> = ({ user, allowManage = false }) => {
  const [notices, setNotices] = useState<NoticeItem[]>([]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<NoticeItem['category']>('Announcement');
  const [priority, setPriority] = useState<NoticeItem['priority']>('Normal');
  const [audience, setAudience] = useState<NoticeItem['audience']>('All Users');
  const [attachedFile, setAttachedFile] = useState<UploadedFileResult | null>(null);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [confirmState, setConfirmState] = useState<{ mode: 'single' | 'bulk'; item?: NoticeItem } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [editingNotice, setEditingNotice] = useState<NoticeItem | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editCategory, setEditCategory] = useState<NoticeItem['category']>('Announcement');
  const [editPriority, setEditPriority] = useState<NoticeItem['priority']>('Normal');
  const [editAudience, setEditAudience] = useState<NoticeItem['audience']>('All Users');
  const [editAttachedFile, setEditAttachedFile] = useState<UploadedFileResult | null>(null);
  const [editUploading, setEditUploading] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState('');

  const canPublish =
    allowManage || user.role === 'ADMIN' || user.role === 'WING_HEAD' || user.role === 'TEACHER';
  const canPin = user.role === 'ADMIN' || user.role === 'WING_HEAD';

  const load = async () => {
    const res = await apiFetch('/api/notices');
    if (res.ok) setNotices(await res.json());
  };
  useEffect(() => {
    load();
  }, []);

  const publish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim() || uploadingFile) return;
    await apiFetch('/api/teacher/notices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title,
        description,
        category,
        priority,
        audience,
        attachmentName: attachedFile?.fileName || '',
        attachmentUrl: attachedFile?.url || '',
        attachmentSize: attachedFile?.sizeBytes || 0,
        attachmentMime: attachedFile?.mimeType || '',
      }),
    });
    setTitle('');
    setDescription('');
    setAttachedFile(null);
    load();
  };

  const openEditNotice = (n: NoticeItem) => {
    setEditingNotice(n);
    setEditTitle(n.title);
    setEditDescription(n.description);
    setEditCategory(n.category);
    setEditPriority(n.priority);
    setEditAudience(n.audience);
    setEditAttachedFile(
      n.attachmentName && n.attachmentUrl
        ? {
            fileName: n.attachmentName,
            storedName: n.attachmentName,
            url: n.attachmentUrl,
            sizeBytes: Number(n.attachmentSize || 0),
            mimeType: n.attachmentMime || '',
            mediaType: 'document',
          }
        : null
    );
    setEditError('');
  };

  const saveEditNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingNotice || editUploading) return;
    setSavingEdit(true);
    setEditError('');
    try {
      const res = await apiFetch(`/api/admin/notices/${editingNotice.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: editTitle,
          description: editDescription,
          category: editCategory,
          priority: editPriority,
          audience: editAudience,
          attachmentName: editAttachedFile?.fileName || '',
          attachmentUrl: editAttachedFile?.url || '',
          attachmentSize: editAttachedFile?.sizeBytes || 0,
          attachmentMime: editAttachedFile?.mimeType || '',
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setEditError(d.error || 'Could not update notice.');
        return;
      }
      setEditingNotice(null);
      await load();
    } finally {
      setSavingEdit(false);
    }
  };

  const togglePin = async (n: NoticeItem) => {
    await apiFetch(`/api/admin/notices/${n.id}/pin`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pinned: !n.pinned }),
    });
    load();
  };

  const toggleSelect = (id: number) =>
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const toggleSelectAll = () =>
    setSelectedIds((prev) => (prev.length === notices.length ? [] : notices.map((n) => n.id)));

  const executeDelete = async () => {
    if (!confirmState) return;
    setDeleting(true);
    try {
      if (confirmState.mode === 'single' && confirmState.item) {
        const res = await apiFetch(`/api/admin/notices/${confirmState.item.id}`, { method: 'DELETE' });
        if (res.ok) {
          setSelectedIds((prev) => prev.filter((id) => id !== confirmState.item!.id));
          setConfirmState(null);
          await load();
        }
      } else if (confirmState.mode === 'bulk' && selectedIds.length > 0) {
        const res = await apiFetch('/api/admin/notices/bulk-delete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ids: selectedIds }),
        });
        if (res.ok) {
          setSelectedIds([]);
          setConfirmState(null);
          await load();
        }
      }
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">School Notice Board</h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Official school circulars, exam alerts, PTM schedules, and campus updates
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            printStructuredReport(null, {
              title: 'School Notice Board & Circulars',
              badge: 'OFFICIAL CIRCULARS',
              subtitle: `Total Notices: ${notices.length}`,
              tables: [
                {
                  columns: [
                    { label: 'Title & Category' },
                    { label: 'Priority / Audience' },
                    { label: 'Details' },
                    { label: 'Published' },
                  ],
                  rows: notices.map((n) => [
                    `${n.title} (${n.category})`,
                    `${n.priority} · ${n.audience}`,
                    n.description,
                    `${n.authorName} · ${new Date(n.createdAt).toLocaleDateString()}`,
                  ]),
                },
              ],
            })
          }
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F172A] text-xs font-semibold hover:border-[#1E3A8A] shrink-0 self-start sm:self-auto"
        >
          <Printer className="w-3.5 h-3.5" />
          <span>Print Circulars</span>
        </button>
      </div>

      {canPublish && (
        <form
          onSubmit={publish}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-4"
        >
          <div className="flex items-center gap-2 text-sm font-bold">
            <Megaphone className="w-4 h-4 text-[#1E3A8A] dark:text-amber-400" />
            <span>Publish School Notice</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Notice Title *"
              className="md:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as any)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            >
              <option>Announcement</option>
              <option>PTM</option>
              <option>Exam</option>
              <option>Event</option>
              <option>Emergency</option>
            </select>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as any)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-2 text-xs"
              >
                <option>Normal</option>
                <option>Important</option>
                <option>Urgent</option>
              </select>
              <select
                value={audience}
                onChange={(e) => setAudience(e.target.value as any)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-2 text-xs"
              >
                <option>All Users</option>
                <option>Parents</option>
                <option>Students</option>
                <option>Teachers</option>
              </select>
            </div>
          </div>
          <textarea
            rows={2}
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Description *"
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
          />
          <LargeFileUploader
            contextTag="notice-circular"
            value={attachedFile}
            onChange={setAttachedFile}
            onUploadingChange={setUploadingFile}
            compact
            label="Attach Circular / Schedule (Optional — PDF, XLSX, DOCX, Images, ZIP up to 3 GB)"
          />
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={uploadingFile}
              className="px-4 py-2 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold disabled:opacity-60"
            >
              {uploadingFile ? 'Uploading Attachment...' : 'Publish & Notify'}
            </button>
          </div>
        </form>
      )}

      {canPublish && (
        <BulkActionBar
          totalCount={notices.length}
          selectedCount={selectedIds.length}
          allSelected={notices.length > 0 && selectedIds.length === notices.length}
          onToggleSelectAll={toggleSelectAll}
          onClearSelection={() => setSelectedIds([])}
          onBulkDelete={() => setConfirmState({ mode: 'bulk' })}
          itemLabel="notices"
        />
      )}

      <div className="grid grid-cols-1 gap-4">
        {notices.map((n) => (
          <div
            key={n.id}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
          >
            <div className="flex items-start gap-3 min-w-0">
              {canPublish && (
                <input
                  type="checkbox"
                  checked={selectedIds.includes(n.id)}
                  onChange={() => toggleSelect(n.id)}
                  aria-label={`Select notice ${n.title}`}
                  className="mt-1 rounded border-slate-300 dark:border-slate-600 accent-[#1E3A8A]"
                />
              )}
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-semibold text-[#1E3A8A] dark:text-amber-400">{n.category}</span>
                  <span aria-hidden="true">·</span>
                  <span>{n.priority}</span>
                  <span aria-hidden="true">·</span>
                  <span>Audience: {n.audience}</span>
                  {n.pinned && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-emerald-700 dark:text-emerald-400">Pinned</span>
                    </>
                  )}
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">{n.title}</h3>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{n.description}</p>
                <FileAttachmentPill
                  name={n.attachmentName}
                  url={n.attachmentUrl}
                  size={n.attachmentSize}
                  mime={n.attachmentMime}
                />
                <div className="text-[11px] text-slate-400 pt-1">
                  Published by {n.authorName} · {new Date(n.createdAt).toLocaleDateString()}
                </div>
              </div>
            </div>
            {canPublish && (
              <div className="flex items-center gap-2 shrink-0">
                {canPin && (
                  <button
                    type="button"
                    onClick={() => togglePin(n)}
                    className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs"
                    title="Pin/Unpin"
                  >
                    <Pin className={`w-3.5 h-3.5 ${n.pinned ? 'text-amber-500' : ''}`} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => openEditNotice(n)}
                  className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs"
                  title="Edit Notice"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmState({ mode: 'single', item: n })}
                  className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-rose-600 text-xs"
                  title="Delete Notice"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        ))}
      </div>

      {editingNotice && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-base font-bold">Edit School Notice</h3>
              <button
                type="button"
                onClick={() => !savingEdit && setEditingNotice(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {editError && (
              <div className="rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                {editError}
              </div>
            )}
            <form onSubmit={saveEditNotice} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  placeholder="Notice Title *"
                  className="sm:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                />
                <select
                  value={editCategory}
                  onChange={(e) => setEditCategory(e.target.value as any)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                >
                  <option>Announcement</option>
                  <option>PTM</option>
                  <option>Exam</option>
                  <option>Event</option>
                  <option>Emergency</option>
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={editPriority}
                    onChange={(e) => setEditPriority(e.target.value as any)}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-2 text-xs"
                  >
                    <option>Normal</option>
                    <option>Important</option>
                    <option>Urgent</option>
                  </select>
                  <select
                    value={editAudience}
                    onChange={(e) => setEditAudience(e.target.value as any)}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-2 text-xs"
                  >
                    <option>All Users</option>
                    <option>Parents</option>
                    <option>Students</option>
                    <option>Teachers</option>
                  </select>
                </div>
              </div>
              <textarea
                rows={3}
                required
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                placeholder="Description *"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              />
              <LargeFileUploader
                contextTag="notice-circular"
                value={editAttachedFile}
                onChange={setEditAttachedFile}
                onUploadingChange={setEditUploading}
                compact
                label="Replace or Remove Attachment (Optional)"
              />
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditingNotice(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit || editUploading}
                  className="px-4 py-2 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold disabled:opacity-60"
                >
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmState)}
        busy={deleting}
        title={confirmState?.mode === 'bulk' ? `Delete ${selectedIds.length} Selected Notices?` : `Delete "${confirmState?.item?.title}"?`}
        description={
          confirmState?.mode === 'bulk'
            ? `This will permanently remove ${selectedIds.length} selected school notice(s) from the campus notice board.`
            : 'This will permanently remove this notice from the school notice board.'
        }
        confirmLabel={confirmState?.mode === 'bulk' ? `Delete ${selectedIds.length} Notices` : 'Delete Notice'}
        onConfirm={executeDelete}
        onCancel={() => !deleting && setConfirmState(null)}
      />
    </div>
  );
};

export const TimetableView: React.FC<{ classId?: number; user?: AuthUser; classes?: ClassItem[]; allowManage?: boolean }> = ({
  classId,
  user,
  classes: classesProp,
  allowManage = false,
}) => {
  const canManage =
    allowManage || user?.role === 'ADMIN' || user?.role === 'WING_HEAD' || user?.role === 'TEACHER';
  const [classes, setClasses] = useState<ClassItem[]>(classesProp || []);
  const [activeClassId, setActiveClassId] = useState<number>(
    Number(classId || user?.assignedClassId || classesProp?.[0]?.id || 1)
  );
  const [rows, setRows] = useState<TimetableRow[]>([]);
  const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const [selectedDay, setSelectedDay] = useState('Full Week');

  const [showAddForm, setShowAddForm] = useState(false);
  const [dayOfWeek, setDayOfWeek] = useState('Monday');
  const [periodNo, setPeriodNo] = useState('1');
  const [timeSlot, setTimeSlot] = useState('08:15 AM – 09:00 AM');
  const [subjectName, setSubjectName] = useState('');
  const [teacherName, setTeacherName] = useState(user?.fullName || '');
  const [room, setRoom] = useState('Room 101');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [editingRow, setEditingRow] = useState<TimetableRow | null>(null);
  const [editDay, setEditDay] = useState('Monday');
  const [editPeriodNo, setEditPeriodNo] = useState('1');
  const [editTimeSlot, setEditTimeSlot] = useState('');
  const [editSubject, setEditSubject] = useState('');
  const [editTeacher, setEditTeacher] = useState('');
  const [editRoom, setEditRoom] = useState('');

  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [confirmState, setConfirmState] = useState<{ mode: 'single' | 'bulk'; item?: TimetableRow } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const scopedClasses =
    user?.role === 'WING_HEAD' && user.wingId
      ? classes.filter((c) => Number(c.wingId) === Number(user.wingId))
      : user?.role === 'TEACHER' && user.assignedClassId
        ? classes.filter((c) => Number(c.id) === Number(user.assignedClassId))
        : classes;

  useEffect(() => {
    if (classesProp && classesProp.length > 0) {
      setClasses(classesProp);
      return;
    }
    if (!canManage) return;
    apiFetch('/api/admin/classes')
      .then((r) => (r.ok ? r.json() : []))
      .then((list) => {
        if (Array.isArray(list)) setClasses(list);
      })
      .catch(() => {});
  }, [classesProp, canManage]);

  useEffect(() => {
    if (classId) {
      setActiveClassId(Number(classId));
      return;
    }
    if (scopedClasses.length > 0 && !scopedClasses.some((c) => Number(c.id) === Number(activeClassId))) {
      setActiveClassId(Number(scopedClasses[0].id));
    }
  }, [classId, scopedClasses.length]);

  const loadTimetable = async () => {
    if (!activeClassId) return;
    const res = await apiFetch(`/api/timetable?classId=${activeClassId}${canManage ? '&strict=1' : ''}`);
    if (res.ok) {
      setRows(await res.json());
      setSelectedIds([]);
    }
  };

  useEffect(() => {
    loadTimetable();
  }, [activeClassId, canManage]);

  const activeClassObj = scopedClasses.find((c) => Number(c.id) === Number(activeClassId));

  const createPeriod = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subjectName.trim() || !timeSlot.trim()) return;
    setSaving(true);
    setErrorMsg('');
    try {
      const res = await apiFetch('/api/timetable', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          classId: activeClassId,
          dayOfWeek,
          periodNo: Number(periodNo) || 1,
          timeSlot: timeSlot.trim(),
          subjectName: subjectName.trim(),
          teacherName: teacherName.trim() || user?.fullName || 'Faculty',
          room: room.trim() || 'Room 101',
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(d.error || 'Could not add timetable period.');
        return;
      }
      setSubjectName('');
      setPeriodNo(String((Number(periodNo) || 1) + 1));
      setShowAddForm(false);
      await loadTimetable();
    } finally {
      setSaving(false);
    }
  };

  const openEditRow = (row: TimetableRow) => {
    setEditingRow(row);
    setEditDay(row.dayOfWeek);
    setEditPeriodNo(String(row.periodNo || 1));
    setEditTimeSlot(row.timeSlot);
    setEditSubject(row.subjectName);
    setEditTeacher(row.teacherName);
    setEditRoom(row.room);
    setErrorMsg('');
  };

  const saveEditRow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRow) return;
    setSaving(true);
    setErrorMsg('');
    try {
      const res = await apiFetch(`/api/timetable/${editingRow.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          classId: activeClassId,
          dayOfWeek: editDay,
          periodNo: Number(editPeriodNo) || 1,
          timeSlot: editTimeSlot.trim(),
          subjectName: editSubject.trim(),
          teacherName: editTeacher.trim(),
          room: editRoom.trim(),
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(d.error || 'Could not update timetable period.');
        return;
      }
      setEditingRow(null);
      await loadTimetable();
    } finally {
      setSaving(false);
    }
  };

  const toggleSelect = (id: number) =>
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const toggleSelectAll = () =>
    setSelectedIds((prev) => (prev.length === rows.length ? [] : rows.map((r) => r.id)));

  const executeDelete = async () => {
    if (!confirmState) return;
    setDeleting(true);
    setErrorMsg('');
    try {
      if (confirmState.mode === 'single' && confirmState.item) {
        const res = await apiFetch(`/api/timetable/${confirmState.item.id}`, { method: 'DELETE' });
        if (res.ok) {
          setSelectedIds((prev) => prev.filter((id) => id !== confirmState.item!.id));
          setConfirmState(null);
          await loadTimetable();
        } else {
          const d = await res.json().catch(() => ({}));
          setErrorMsg(d.error || 'Could not delete timetable period.');
        }
      } else if (confirmState.mode === 'bulk' && selectedIds.length > 0) {
        const res = await apiFetch('/api/timetable/bulk-delete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ids: selectedIds }),
        });
        if (res.ok) {
          setSelectedIds([]);
          setConfirmState(null);
          await loadTimetable();
        } else {
          const d = await res.json().catch(() => ({}));
          setErrorMsg(d.error || 'Could not bulk delete timetable periods.');
        }
      }
    } finally {
      setDeleting(false);
    }
  };

  const visibleDays = selectedDay === 'Full Week' ? days : [selectedDay];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Class Timetable &amp; Daily Schedule</h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Mon–Sat daily periods &amp; faculty allocations
            {activeClassObj ? ` · ${activeClassObj.name} - ${activeClassObj.section}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canManage && scopedClasses.length > 0 && user?.role !== 'TEACHER' && (
            <select
              value={activeClassId}
              onChange={(e) => setActiveClassId(Number(e.target.value))}
              aria-label="Select class for timetable"
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F172A] px-3 py-2 text-xs font-semibold"
            >
              {scopedClasses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} - {c.section}
                </option>
              ))}
            </select>
          )}
          {canManage && (
            <button
              type="button"
              onClick={() => {
                setShowAddForm((v) => !v);
                setErrorMsg('');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{showAddForm ? 'Close Form' : 'Add Period'}</span>
            </button>
          )}
          <div className="flex flex-wrap gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800">
            {['Full Week', ...days].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setSelectedDay(d)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  selectedDay === d
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {d}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() =>
              printStructuredReport(null, {
                title: `Class Timetable (${selectedDay})`,
                badge: 'WEEKLY SCHEDULE',
                subtitle: `${activeClassObj ? `${activeClassObj.name} - ${activeClassObj.section}` : `Class #${activeClassId}`} · Mon–Sat Academic Periods`,
                tables: visibleDays.map((day) => ({
                  heading: day,
                  columns: [
                    { label: 'Period' },
                    { label: 'Time Slot' },
                    { label: 'Subject' },
                    { label: 'Faculty' },
                    { label: 'Room' },
                  ],
                  rows: rows
                    .filter((r) => r.dayOfWeek === day)
                    .map((p) => [`P${p.periodNo || 1}`, p.timeSlot, p.subjectName, p.teacherName, p.room]),
                })),
              })
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F172A] text-xs font-semibold hover:border-[#1E3A8A] shrink-0"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Timetable</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-2.5 text-xs font-semibold text-rose-700 dark:text-rose-300">
          {errorMsg}
        </div>
      )}

      {canManage && showAddForm && (
        <form
          onSubmit={createPeriod}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-3"
        >
          <div className="text-sm font-bold flex items-center gap-2">
            <Plus className="w-4 h-4 text-[#1E3A8A] dark:text-amber-400" />
            <span>
              Add Timetable Period {activeClassObj ? `for ${activeClassObj.name} - ${activeClassObj.section}` : ''}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
            <select
              value={dayOfWeek}
              onChange={(e) => setDayOfWeek(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            >
              {days.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
            <input
              type="number"
              min={1}
              max={12}
              required
              value={periodNo}
              onChange={(e) => setPeriodNo(e.target.value)}
              placeholder="Period #"
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            />
            <input
              type="text"
              required
              value={timeSlot}
              onChange={(e) => setTimeSlot(e.target.value)}
              placeholder="08:15 AM – 09:00 AM"
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            />
            <input
              type="text"
              required
              value={subjectName}
              onChange={(e) => setSubjectName(e.target.value)}
              placeholder="Subject Name *"
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            />
            <input
              type="text"
              value={teacherName}
              onChange={(e) => setTeacherName(e.target.value)}
              placeholder="Faculty Name"
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            />
            <input
              type="text"
              value={room}
              onChange={(e) => setRoom(e.target.value)}
              placeholder="Room / Lab"
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-1.5 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Period'}
            </button>
          </div>
        </form>
      )}

      {canManage && (
        <BulkActionBar
          totalCount={rows.length}
          selectedCount={selectedIds.length}
          allSelected={rows.length > 0 && selectedIds.length === rows.length}
          onToggleSelectAll={toggleSelectAll}
          onClearSelection={() => setSelectedIds([])}
          onBulkDelete={() => setConfirmState({ mode: 'bulk' })}
          itemLabel="timetable periods"
        />
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {visibleDays.map((day) => {
          const dayRows = rows.filter((r) => r.dayOfWeek === day);
          return (
            <div key={day} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <h3 className="text-sm font-bold">{day}</h3>
                <span className="text-[11px] font-mono text-slate-500">{dayRows.length} Periods</span>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 mt-2">
                {dayRows.length === 0 ? (
                  <div className="py-6 text-center text-[11px] text-slate-400">No periods scheduled for {day}.</div>
                ) : (
                  dayRows.map((p) => (
                    <div key={p.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-start gap-2 min-w-0">
                        {canManage && (
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(p.id)}
                            onChange={() => toggleSelect(p.id)}
                            aria-label={`Select period ${p.subjectName}`}
                            className="mt-1 rounded border-slate-300 dark:border-slate-600 accent-[#1E3A8A]"
                          />
                        )}
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 dark:text-white truncate">
                            {p.periodNo ? `P${p.periodNo} · ` : ''}
                            {p.subjectName}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">{p.teacherName} · {p.room}</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="font-mono text-[11px] text-slate-500 tabular-nums">{p.timeSlot}</span>
                        {canManage && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditRow(p)}
                              className="p-1 rounded text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                              title="Edit Period"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmState({ mode: 'single', item: p })}
                              className="p-1 rounded text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                              title="Delete Period"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>

      {editingRow && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-base font-bold">Edit Timetable Period</h3>
              <button
                type="button"
                onClick={() => !saving && setEditingRow(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={saveEditRow} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Day</label>
                  <select
                    value={editDay}
                    onChange={(e) => setEditDay(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  >
                    {days.map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Period Number</label>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    required
                    value={editPeriodNo}
                    onChange={(e) => setEditPeriodNo(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Time Slot *</label>
                  <input
                    type="text"
                    required
                    value={editTimeSlot}
                    onChange={(e) => setEditTimeSlot(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Room / Lab</label>
                  <input
                    type="text"
                    value={editRoom}
                    onChange={(e) => setEditRoom(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Subject *</label>
                  <input
                    type="text"
                    required
                    value={editSubject}
                    onChange={(e) => setEditSubject(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Faculty Name</label>
                  <input
                    type="text"
                    value={editTeacher}
                    onChange={(e) => setEditTeacher(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditingRow(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold disabled:opacity-60"
                >
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmState)}
        busy={deleting}
        title={confirmState?.mode === 'bulk' ? `Delete ${selectedIds.length} Timetable Periods?` : `Delete "${confirmState?.item?.subjectName}"?`}
        description="Selected timetable period(s) will be removed from this class schedule."
        confirmLabel={confirmState?.mode === 'bulk' ? `Delete ${selectedIds.length} Periods` : 'Delete Period'}
        onConfirm={executeDelete}
        onCancel={() => !deleting && setConfirmState(null)}
      />
    </div>
  );
};

export const GalleryView: React.FC<{ user: AuthUser; allowManage?: boolean }> = ({ user, allowManage = false }) => {
  const [items, setItems] = useState<GalleryItem[]>([]);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Campus');
  const [description, setDescription] = useState('');
  const [uploadedFile, setUploadedFile] = useState<UploadedFileResult | null>(null);
  const [uploading, setUploading] = useState(false);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [confirmState, setConfirmState] = useState<{ mode: 'single' | 'bulk'; item?: GalleryItem } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [editingItem, setEditingItem] = useState<GalleryItem | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editCategory, setEditCategory] = useState('Campus');
  const [editDate, setEditDate] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editUploadedFile, setEditUploadedFile] = useState<UploadedFileResult | null>(null);
  const [editUploading, setEditUploading] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);

  const canUpload =
    allowManage || user.role === 'ADMIN' || user.role === 'WING_HEAD' || user.role === 'TEACHER';

  const openEditItem = (item: GalleryItem) => {
    setEditingItem(item);
    setEditTitle(item.title);
    setEditCategory(item.category);
    setEditDate(item.date);
    setEditDescription(item.description);
    setEditUploadedFile(null);
  };

  const saveEditItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem || editUploading) return;
    setSavingEdit(true);
    try {
      const res = await apiFetch(`/api/teacher/gallery/${editingItem.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: editTitle.trim(),
          category: editCategory,
          date: editDate || editingItem.date,
          description: editDescription,
          mediaType: editUploadedFile ? (editUploadedFile.mediaType === 'video' ? 'video' : 'image') : editingItem.mediaType,
          mediaUrl: editUploadedFile?.url || editingItem.mediaUrl,
        }),
      });
      if (res.ok) {
        setEditingItem(null);
        await load();
      }
    } finally {
      setSavingEdit(false);
    }
  };

  const load = async () => {
    const res = await apiFetch('/api/gallery');
    if (res.ok) setItems(await res.json());
  };
  useEffect(() => {
    load();
  }, []);

  const toggleSelect = (id: number) =>
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const toggleSelectAll = () =>
    setSelectedIds((prev) => (prev.length === items.length ? [] : items.map((i) => i.id)));

  const executeDelete = async () => {
    if (!confirmState) return;
    setDeleting(true);
    try {
      if (confirmState.mode === 'single' && confirmState.item) {
        const res = await apiFetch(`/api/teacher/gallery/${confirmState.item.id}`, { method: 'DELETE' });
        if (res.ok) {
          setSelectedIds((prev) => prev.filter((id) => id !== confirmState.item!.id));
          setConfirmState(null);
          await load();
        }
      } else if (confirmState.mode === 'bulk' && selectedIds.length > 0) {
        const res = await apiFetch('/api/teacher/gallery/bulk-delete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ids: selectedIds }),
        });
        if (res.ok) {
          setSelectedIds([]);
          setConfirmState(null);
          await load();
        }
      }
    } finally {
      setDeleting(false);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || uploading) return;
    await apiFetch('/api/teacher/gallery', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title,
        category,
        description,
        mediaType: uploadedFile?.mediaType === 'video' ? 'video' : 'image',
        mediaUrl:
          uploadedFile?.url ||
          (category === 'Science Fair'
            ? '/src/assets/images/gallery_science_fair_1796037003790.jpg'
            : '/src/assets/images/gallery_computer_lab_1796037004291.jpg'),
      }),
    });
    setTitle('');
    setDescription('');
    setUploadedFile(null);
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Campus Media &amp; Event Gallery</h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Moments from exhibitions, sports meets, laboratory showcases, and campus celebrations
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            printStructuredReport(null, {
              title: 'Campus Event & Media Showcase Log',
              badge: 'CAMPUS EVENTS',
              subtitle: `Total Published Highlights: ${items.length}`,
              tables: [
                {
                  columns: [
                    { label: 'Date' },
                    { label: 'Category' },
                    { label: 'Event Title' },
                    { label: 'Caption' },
                  ],
                  rows: items.map((it) => [it.date, it.category, it.title, it.description || '—']),
                },
              ],
            })
          }
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F172A] text-xs font-semibold hover:border-[#1E3A8A] shrink-0 self-start sm:self-auto"
        >
          <Printer className="w-3.5 h-3.5" />
          <span>Print Event Log</span>
        </button>
      </div>

      {canUpload && (
        <form
          onSubmit={submit}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-3"
        >
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">Update Title *</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Robotics Showcase 2026"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              >
                <option>Campus</option>
                <option>Science Fair</option>
                <option>Robotics Lab</option>
                <option>Sports</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">Description</label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Short caption..."
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              />
            </div>
          </div>
          <LargeFileUploader
            contextTag="gallery"
            value={uploadedFile}
            onChange={setUploadedFile}
            onUploadingChange={setUploading}
            accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime,.mov,.mkv,.avi"
            label="Upload Photo or HD/4K Event Video (Optional, Max 3 GB)"
            helperText="Supports JPG, PNG, WEBP, GIF, MP4, WEBM, MOV up to 3 GB (or uses default campus showcase photo)."
            compact
          />
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="submit"
              disabled={uploading}
              className="px-4 py-2 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
            >
              <ImageIcon className="w-3.5 h-3.5" />
              <span>{uploading ? 'Uploading Media...' : 'Publish Campus Gallery Update'}</span>
            </button>
          </div>
        </form>
      )}

      {canUpload && (
        <BulkActionBar
          totalCount={items.length}
          selectedCount={selectedIds.length}
          allSelected={items.length > 0 && selectedIds.length === items.length}
          onToggleSelectAll={toggleSelectAll}
          onClearSelection={() => setSelectedIds([])}
          onBulkDelete={() => setConfirmState({ mode: 'bulk' })}
          itemLabel="gallery items"
        />
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {items.map((item) => (
          <div
            key={item.id}
            className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] flex flex-col"
          >
            <div className="aspect-[4/3] bg-slate-100 dark:bg-slate-900 overflow-hidden relative">
              {item.mediaType === 'video' ? (
                <video src={item.mediaUrl} controls className="w-full h-full object-cover" />
              ) : (
                <img
                  src={item.mediaUrl}
                  alt={item.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover hover:scale-[1.03] transition-transform duration-300"
                />
              )}
            </div>
            <div className="p-4 space-y-1.5 flex-1 flex flex-col justify-between">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                  <div>
                    <span>{item.category}</span>
                    <span aria-hidden="true"> · </span>
                    <span>{item.date}</span>
                  </div>
                  {canUpload && (
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(item.id)}
                        onChange={() => toggleSelect(item.id)}
                        aria-label={`Select gallery item ${item.title}`}
                        className="rounded border-slate-300 dark:border-slate-600 accent-[#1E3A8A]"
                      />
                      <button
                        type="button"
                        onClick={() => openEditItem(item)}
                        className="text-slate-500 hover:text-[#1E3A8A] p-1 rounded"
                        title="Edit Gallery Item"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmState({ mode: 'single', item })}
                        className="text-rose-600 hover:text-rose-700 p-1 rounded"
                        title="Delete Gallery Item"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">{item.title}</h3>
                <p className="text-xs text-slate-600 dark:text-slate-400">{item.description}</p>
              </div>
            </div>
          </div>
        ))}
      </div>

      {editingItem && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-base font-bold">Edit Gallery Item</h3>
              <button
                type="button"
                onClick={() => !savingEdit && setEditingItem(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={saveEditItem} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  placeholder="Title *"
                  className="sm:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                />
                <select
                  value={editCategory}
                  onChange={(e) => setEditCategory(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                >
                  <option>Campus</option>
                  <option>Science Fair</option>
                  <option>Robotics Lab</option>
                  <option>Sports</option>
                </select>
                <input
                  type="date"
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                />
              </div>
              <input
                type="text"
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                placeholder="Caption / Description"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              />
              <LargeFileUploader
                contextTag="gallery"
                value={editUploadedFile}
                onChange={setEditUploadedFile}
                onUploadingChange={setEditUploading}
                accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime,.mov,.mkv,.avi"
                label="Replace Photo / Video (Optional — leave empty to keep existing media)"
                compact
              />
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit || editUploading}
                  className="px-4 py-2 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold disabled:opacity-60"
                >
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmState)}
        busy={deleting}
        title={confirmState?.mode === 'bulk' ? `Delete ${selectedIds.length} Gallery Items?` : `Delete "${confirmState?.item?.title}"?`}
        description="Selected gallery highlights will be permanently removed from the campus gallery."
        confirmLabel={confirmState?.mode === 'bulk' ? `Delete ${selectedIds.length} Items` : 'Delete Item'}
        onConfirm={executeDelete}
        onCancel={() => !deleting && setConfirmState(null)}
      />
    </div>
  );
};

export const SchoolCalendarView: React.FC<{ user: AuthUser; allowManage?: boolean }> = ({ user, allowManage = false }) => {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<EventItem['category']>('School Event');
  const [date, setDate] = useState('2026-12-20');
  const [startTime, setStartTime] = useState('09:00 AM');
  const [location, setLocation] = useState('Main Campus');
  const [description, setDescription] = useState('');
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [confirmState, setConfirmState] = useState<{ mode: 'single' | 'bulk'; item?: EventItem } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [editingEvent, setEditingEvent] = useState<EventItem | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editCategory, setEditCategory] = useState<EventItem['category']>('School Event');
  const [editDate, setEditDate] = useState('2026-12-20');
  const [editStartTime, setEditStartTime] = useState('09:00 AM');
  const [editLocation, setEditLocation] = useState('Main Campus');
  const [editDescription, setEditDescription] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const canManage =
    allowManage || user.role === 'ADMIN' || user.role === 'WING_HEAD' || user.role === 'TEACHER';

  const load = async () => {
    const res = await apiFetch('/api/events');
    if (res.ok) setEvents(await res.json());
  };
  useEffect(() => {
    load();
  }, []);

  const addEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/admin/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, category, date, startTime, location, description }),
    });
    setTitle('');
    setDescription('');
    load();
  };

  const openEditEvent = (ev: EventItem) => {
    setEditingEvent(ev);
    setEditTitle(ev.title);
    setEditCategory(ev.category);
    setEditDate(ev.date);
    setEditStartTime(ev.startTime);
    setEditLocation(ev.location);
    setEditDescription(ev.description);
  };

  const saveEditEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEvent) return;
    setSavingEdit(true);
    try {
      const res = await apiFetch(`/api/admin/events/${editingEvent.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: editTitle.trim(),
          category: editCategory,
          date: editDate,
          startTime: editStartTime,
          location: editLocation,
          description: editDescription,
        }),
      });
      if (res.ok) {
        setEditingEvent(null);
        await load();
      }
    } finally {
      setSavingEdit(false);
    }
  };

  const toggleSelect = (id: number) =>
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const toggleSelectAll = () =>
    setSelectedIds((prev) => (prev.length === events.length ? [] : events.map((ev) => ev.id)));

  const executeDelete = async () => {
    if (!confirmState) return;
    setDeleting(true);
    try {
      if (confirmState.mode === 'single' && confirmState.item) {
        const res = await apiFetch(`/api/admin/events/${confirmState.item.id}`, { method: 'DELETE' });
        if (res.ok) {
          setSelectedIds((prev) => prev.filter((id) => id !== confirmState.item!.id));
          setConfirmState(null);
          await load();
        }
      } else if (confirmState.mode === 'bulk' && selectedIds.length > 0) {
        const res = await apiFetch('/api/admin/events/bulk-delete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ids: selectedIds }),
        });
        if (res.ok) {
          setSelectedIds([]);
          setConfirmState(null);
          await load();
        }
      }
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">School Calendar</h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Exams, Parent–Teacher Meetings, holidays, competitions, and campus events
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            printStructuredReport(null, {
              title: 'Academic & School Event Calendar',
              badge: 'SCHOOL CALENDAR',
              subtitle: `Scheduled Events: ${events.length}`,
              tables: [
                {
                  columns: [
                    { label: 'Date' },
                    { label: 'Time' },
                    { label: 'Category' },
                    { label: 'Event Title' },
                    { label: 'Location' },
                    { label: 'Details' },
                  ],
                  rows: events.map((ev) => [ev.date, ev.startTime, ev.category, ev.title, ev.location, ev.description || '—']),
                },
              ],
            })
          }
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F172A] text-xs font-semibold hover:border-[#1E3A8A] shrink-0 self-start sm:self-auto"
        >
          <Printer className="w-3.5 h-3.5" />
          <span>Print Calendar</span>
        </button>
      </div>

      {canManage && (
        <form
          onSubmit={addEvent}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-3"
        >
          <div className="text-sm font-bold flex items-center gap-2">
            <CalendarIcon className="w-4 h-4 text-[#1E3A8A] dark:text-amber-400" />
            <span>Add School Calendar Event</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Event Title *"
              className="md:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as any)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            >
              <option>School Event</option>
              <option>Competition</option>
              <option>Exam</option>
              <option>PTM</option>
              <option>Holiday</option>
            </select>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold"
            >
              Save Event
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input
              type="text"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              placeholder="Start Time"
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            />
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Location"
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            />
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Event details..."
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            />
          </div>
        </form>
      )}

      {canManage && (
        <BulkActionBar
          totalCount={events.length}
          selectedCount={selectedIds.length}
          allSelected={events.length > 0 && selectedIds.length === events.length}
          onToggleSelectAll={toggleSelectAll}
          onClearSelection={() => setSelectedIds([])}
          onBulkDelete={() => setConfirmState({ mode: 'bulk' })}
          itemLabel="calendar events"
        />
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {events.length === 0 ? (
          <div className="col-span-full py-10 text-center text-xs text-slate-500">
            No scheduled events for this month.
          </div>
        ) : (
          events.map((ev) => (
            <div key={ev.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 flex items-start justify-between gap-4">
              <div className="flex gap-4 min-w-0">
                {canManage && (
                  <input
                    type="checkbox"
                    checked={selectedIds.includes(ev.id)}
                    onChange={() => toggleSelect(ev.id)}
                    aria-label={`Select event ${ev.title}`}
                    className="mt-1 rounded border-slate-300 dark:border-slate-600 accent-[#1E3A8A]"
                  />
                )}
                <div className="w-14 h-14 rounded-xl bg-[#1E3A8A]/10 dark:bg-amber-400/15 text-[#1E3A8A] dark:text-amber-300 flex flex-col items-center justify-center shrink-0">
                  <span className="text-[10px] font-semibold uppercase">
                    {new Date(ev.date).toLocaleString('en-US', { month: 'short' })}
                  </span>
                  <span className="text-lg font-bold font-mono tabular-nums leading-none">
                    {new Date(ev.date).getDate()}
                  </span>
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] text-slate-500">
                    {ev.category} · {ev.startTime} · {ev.location}
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">{ev.title}</h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{ev.description}</p>
                </div>
              </div>
              {canManage && (
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEditEvent(ev)}
                    className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                    title="Edit Event"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmState({ mode: 'single', item: ev })}
                    className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-rose-600"
                    title="Delete Event"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {editingEvent && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-base font-bold">Edit School Calendar Event</h3>
              <button
                type="button"
                onClick={() => !savingEdit && setEditingEvent(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={saveEditEvent} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  placeholder="Event Title *"
                  className="sm:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                />
                <select
                  value={editCategory}
                  onChange={(e) => setEditCategory(e.target.value as any)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                >
                  <option>School Event</option>
                  <option>Competition</option>
                  <option>Exam</option>
                  <option>PTM</option>
                  <option>Holiday</option>
                </select>
                <input
                  type="date"
                  required
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  value={editStartTime}
                  onChange={(e) => setEditStartTime(e.target.value)}
                  placeholder="Start Time"
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  value={editLocation}
                  onChange={(e) => setEditLocation(e.target.value)}
                  placeholder="Location"
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                />
              </div>
              <textarea
                rows={2}
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                placeholder="Event details..."
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              />
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditingEvent(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-4 py-2 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold disabled:opacity-60"
                >
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmState)}
        busy={deleting}
        title={confirmState?.mode === 'bulk' ? `Delete ${selectedIds.length} Calendar Events?` : `Delete "${confirmState?.item?.title}"?`}
        description="Selected events will be permanently removed from the School Calendar."
        confirmLabel={confirmState?.mode === 'bulk' ? `Delete ${selectedIds.length} Events` : 'Delete Event'}
        onConfirm={executeDelete}
        onCancel={() => !deleting && setConfirmState(null)}
      />
    </div>
  );
};

export const MessagesView: React.FC<{ user: AuthUser }> = ({ user }) => {
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [contacts, setContacts] = useState<MessageContact[]>([]);
  const [extraContacts, setExtraContacts] = useState<MessageContact[]>([]);
  const [recipientId, setRecipientId] = useState('');
  const [recipientSearch, setRecipientSearch] = useState('');
  const [recipientRoleFilter, setRecipientRoleFilter] = useState<
    'ALL' | 'MY_SCOPE' | 'TEACHER' | 'LEADERSHIP' | 'STUDENT'
  >('ALL');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [attachedFile, setAttachedFile] = useState<UploadedFileResult | null>(null);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const [sendSuccess, setSendSuccess] = useState('');
  const [messageBoxTab, setMessageBoxTab] = useState<'ALL' | 'INBOX' | 'SENT'>('ALL');
  const [messageSearch, setMessageSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [confirmState, setConfirmState] = useState<{ mode: 'single' | 'bulk'; item?: MessageItem } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const composerRef = useRef<HTMLFormElement | null>(null);
  const bodyInputRef = useRef<HTMLTextAreaElement | null>(null);

  const load = async () => {
    const res = await apiFetch('/api/messages');
    if (res.ok) {
      const data = await res.json();
      setMessages(data.messages || []);
      const loadedContacts: MessageContact[] = data.contacts || [];
      setContacts(loadedContacts);
      if (!recipientId && loadedContacts.length > 0) {
        setRecipientId(String(loadedContacts[0].id));
      }
    }
  };

  useEffect(() => {
    load();
  }, []);

  // For faculty/staff/admin searching across all 3,900+ students school-wide
  useEffect(() => {
    const q = recipientSearch.trim();
    if (user.role === 'STUDENT' || q.length < 2) {
      setExtraContacts([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const res = await apiFetch(`/api/messages/contacts?q=${encodeURIComponent(q)}`);
        if (res.ok && !cancelled) {
          const d = await res.json();
          setExtraContacts(d.contacts || []);
        }
      } catch {
        // non-fatal
      }
    }, 220);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [recipientSearch, user.role]);

  const mergedContacts = useMemo(() => {
    const byId = new Map<number, MessageContact>();
    for (const c of contacts) byId.set(c.id, c);
    for (const c of extraContacts) {
      if (!byId.has(c.id)) byId.set(c.id, c);
    }
    return Array.from(byId.values());
  }, [contacts, extraContacts]);

  const teacherCount = useMemo(
    () => mergedContacts.filter((c) => c.role === 'TEACHER').length,
    [mergedContacts]
  );
  const leadershipCount = useMemo(
    () => mergedContacts.filter((c) => c.role === 'WING_HEAD' || c.role === 'ADMIN').length,
    [mergedContacts]
  );
  const studentContactCount = useMemo(
    () => mergedContacts.filter((c) => c.role === 'STUDENT').length,
    [mergedContacts]
  );
  const myScopeCount = useMemo(
    () => mergedContacts.filter((c) => c.isMyClassTeacher || c.isMyWing).length,
    [mergedContacts]
  );

  const filteredContacts = useMemo(() => {
    const q = recipientSearch.trim().toLowerCase();
    return mergedContacts.filter((c) => {
      if (recipientRoleFilter === 'MY_SCOPE' && !c.isMyClassTeacher && !c.isMyWing) return false;
      if (recipientRoleFilter === 'TEACHER' && c.role !== 'TEACHER') return false;
      if (recipientRoleFilter === 'LEADERSHIP' && c.role !== 'WING_HEAD' && c.role !== 'ADMIN') return false;
      if (recipientRoleFilter === 'STUDENT' && c.role !== 'STUDENT') return false;
      if (!q) return true;
      const hay = `${c.fullName} ${c.username} ${c.role} ${c.designation || ''} ${c.department || ''} ${c.className || ''} ${c.wingName || ''} ${c.subjects || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [mergedContacts, recipientSearch, recipientRoleFilter]);

  useEffect(() => {
    if (filteredContacts.length === 0) return;
    const stillVisible = filteredContacts.some((c) => String(c.id) === recipientId);
    if (!stillVisible) {
      setRecipientId(String(filteredContacts[0].id));
    }
  }, [filteredContacts, recipientId]);

  const selectedContact = useMemo(
    () => mergedContacts.find((c) => String(c.id) === recipientId) || null,
    [mergedContacts, recipientId]
  );

  const quickPickContacts = useMemo(() => {
    const picks: Array<{ label: string; contact: MessageContact }> = [];
    const myClassTeacher = mergedContacts.find((c) => c.role === 'TEACHER' && c.isMyClassTeacher);
    if (myClassTeacher) picks.push({ label: 'My Class Teacher', contact: myClassTeacher });
    const myWingHead =
      mergedContacts.find((c) => c.role === 'WING_HEAD' && c.isMyWing) ||
      mergedContacts.find((c) => c.role === 'WING_HEAD');
    if (myWingHead) picks.push({ label: myWingHead.wingName ? `${myWingHead.wingName} Head` : 'Wing Head', contact: myWingHead });
    const admin = mergedContacts.find((c) => c.role === 'ADMIN');
    if (admin) picks.push({ label: 'Principal / Admin', contact: admin });
    return picks;
  }, [mergedContacts]);

  const formatContactOptionLabel = (c: MessageContact) => {
    const parts: string[] = [];
    if (c.isMyClassTeacher) parts.push('★ Your Class Teacher:');
    parts.push(c.fullName);
    if (c.role === 'TEACHER') {
      if (c.className) parts.push(`· ${c.className}`);
      else if (c.designation) parts.push(`· ${c.designation}`);
      if (c.wingName) parts.push(`(${c.wingName})`);
      if (c.subjects) parts.push(`· ${c.subjects}`);
    } else if (c.role === 'WING_HEAD') {
      parts.push(`· ${c.designation || 'Wing Head'}${c.wingName ? ` (${c.wingName})` : ''}`);
    } else if (c.role === 'ADMIN') {
      parts.push(`· ${c.designation || 'School Administration'}`);
    } else if (c.role === 'STUDENT') {
      parts.push(`· Student${c.className ? ` (${c.className})` : ''}`);
    } else {
      parts.push(`· ${c.role.replace('_', ' ')}`);
    }
    parts.push(`[${c.username}]`);
    return parts.join(' ');
  };

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recipientId || (!body.trim() && !attachedFile) || uploadingFile || sending) return;
    setSendError('');
    setSendSuccess('');
    setSending(true);
    try {
      const res = await apiFetch('/api/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recipientId: Number(recipientId),
          subject: subject.trim() || 'Portal Message',
          body: body.trim(),
          attachmentName: attachedFile?.fileName || '',
          attachmentUrl: attachedFile?.url || '',
          attachmentSize: attachedFile?.sizeBytes || 0,
          attachmentMime: attachedFile?.mimeType || '',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSendError(data.error || 'Could not send message. Please try again.');
        return;
      }
      const targetName = selectedContact?.fullName || 'recipient';
      setSubject('');
      setBody('');
      setAttachedFile(null);
      setSendSuccess(`Message sent to ${targetName}.`);
      setTimeout(() => setSendSuccess(''), 4000);
      await load();
    } catch (err: any) {
      setSendError(err?.message || 'Network error while sending message.');
    } finally {
      setSending(false);
    }
  };

  const handleMarkRead = async (msgId: number) => {
    const res = await apiFetch(`/api/messages/${msgId}/read`, { method: 'PATCH' });
    if (res.ok) {
      const d = await res.json().catch(() => ({}));
      setMessages((prev) =>
        prev.map((m) => (m.id === msgId ? { ...m, readAt: d.readAt || new Date().toISOString() } : m))
      );
    }
  };

  const handleMarkAllRead = async () => {
    const res = await apiFetch('/api/messages/read-all', { method: 'POST' });
    if (res.ok) {
      const now = new Date().toISOString();
      setMessages((prev) =>
        prev.map((m) => (m.recipientId === user.id && !m.readAt ? { ...m, readAt: now } : m))
      );
    }
  };

  const handleReply = (m: MessageItem) => {
    const isIncoming = m.recipientId === user.id;
    const targetId = isIncoming ? m.senderId : m.recipientId;
    const targetName = isIncoming ? m.senderName : m.recipientName || 'Recipient';
    const targetRole = isIncoming ? m.senderRole : m.recipientRole || 'TEACHER';
    const targetUsername = isIncoming ? m.senderUsername || '' : m.recipientUsername || '';

    if (!mergedContacts.some((c) => c.id === targetId)) {
      setExtraContacts((prev) => [
        ...prev,
        {
          id: targetId,
          username: targetUsername || String(targetId),
          fullName: targetName,
          role: targetRole,
        },
      ]);
    }
    setRecipientRoleFilter('ALL');
    setRecipientSearch('');
    setRecipientId(String(targetId));
    const cleanSub = String(m.subject || 'Portal Message').trim();
    setSubject(/^re:/i.test(cleanSub) ? cleanSub : `Re: ${cleanSub}`);
    if (isIncoming && !m.readAt) {
      handleMarkRead(m.id);
    }
    composerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => bodyInputRef.current?.focus(), 200);
  };

  const inboxCount = useMemo(
    () => messages.filter((m) => m.recipientId === user.id).length,
    [messages, user.id]
  );
  const unreadCount = useMemo(
    () => messages.filter((m) => m.recipientId === user.id && !m.readAt).length,
    [messages, user.id]
  );
  const sentCount = useMemo(
    () => messages.filter((m) => m.senderId === user.id).length,
    [messages, user.id]
  );

  const visibleMessages = useMemo(() => {
    const q = messageSearch.trim().toLowerCase();
    return messages.filter((m) => {
      if (messageBoxTab === 'INBOX' && m.recipientId !== user.id) return false;
      if (messageBoxTab === 'SENT' && m.senderId !== user.id) return false;
      if (!q) return true;
      const hay = `${m.senderName} ${m.recipientName || ''} ${m.subject} ${m.body} ${m.attachmentName || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [messages, messageBoxTab, messageSearch, user.id]);

  const toggleSelect = (id: number) =>
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const toggleSelectAll = () =>
    setSelectedIds((prev) =>
      visibleMessages.length > 0 && visibleMessages.every((m) => prev.includes(m.id))
        ? prev.filter((id) => !visibleMessages.some((m) => m.id === id))
        : Array.from(new Set([...prev, ...visibleMessages.map((m) => m.id)]))
    );

  const executeDelete = async () => {
    if (!confirmState) return;
    setDeleting(true);
    setSendError('');
    try {
      if (confirmState.mode === 'single' && confirmState.item) {
        const res = await apiFetch(`/api/messages/${confirmState.item.id}`, { method: 'DELETE' });
        if (res.ok) {
          setSelectedIds((prev) => prev.filter((id) => id !== confirmState.item!.id));
          setConfirmState(null);
          await load();
        } else {
          const d = await res.json().catch(() => ({}));
          setSendError(d.error || 'Could not delete message.');
        }
      } else if (confirmState.mode === 'bulk' && selectedIds.length > 0) {
        const res = await apiFetch('/api/messages/bulk-delete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ids: selectedIds }),
        });
        if (res.ok) {
          setSelectedIds([]);
          setConfirmState(null);
          await load();
        } else {
          const d = await res.json().catch(() => ({}));
          setSendError(d.error || 'Could not delete selected messages.');
        }
      }
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Parent–Teacher Communication</h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Direct messaging across all {teacherCount} campus teachers, Wing Heads, and school leadership
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0 self-start sm:self-auto">
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 text-xs font-semibold"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span>Mark All Read ({unreadCount})</span>
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              printStructuredReport(null, {
                title: 'Parent–Teacher Communication Transcript',
                badge: 'MESSAGE RECORD',
                subtitle: `Total Messages: ${messages.length}`,
                tables: [
                  {
                    columns: [
                      { label: 'Date & Time' },
                      { label: 'From → To' },
                      { label: 'Subject' },
                      { label: 'Message' },
                    ],
                    rows: messages.map((m) => [
                      new Date(m.createdAt).toLocaleString(),
                      `${m.senderName} (${m.senderRole}) → ${m.recipientName || 'Recipient'}`,
                      m.subject || '—',
                      m.body,
                    ]),
                  },
                ],
              })
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F172A] text-xs font-semibold hover:border-[#1E3A8A]"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Messages</span>
          </button>
        </div>
      </div>

      <form
        ref={composerRef}
        onSubmit={send}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm font-bold flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-[#1E3A8A] dark:text-amber-400" />
            <span>New Message</span>
          </div>
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {teacherCount} Teachers · {leadershipCount} Wing Heads &amp; Admin
            {studentContactCount > 0 ? ` · ${studentContactCount} Students` : ''}
          </span>
        </div>

        {/* Role / Scope filter pills + Quick Pick */}
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'ALL' as const, label: `All (${mergedContacts.length})` },
            ...(myScopeCount > 0
              ? [{ id: 'MY_SCOPE' as const, label: `My Class & Wing (${myScopeCount})` }]
              : []),
            { id: 'TEACHER' as const, label: `All Teachers (${teacherCount})` },
            { id: 'LEADERSHIP' as const, label: `Wing Heads & Admin (${leadershipCount})` },
            ...(user.role !== 'STUDENT'
              ? [{ id: 'STUDENT' as const, label: `Students (${studentContactCount})` }]
              : []),
          ].map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setRecipientRoleFilter(pill.id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors border ${
                recipientRoleFilter === pill.id
                  ? 'bg-[#1E3A8A] text-white border-[#1E3A8A] dark:bg-amber-400 dark:text-slate-950 dark:border-amber-400'
                  : 'bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-[#1E3A8A]'
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>

        {quickPickContacts.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="text-slate-500 font-medium mr-1">Quick Pick:</span>
            {quickPickContacts.map((qp) => (
              <button
                key={qp.contact.id}
                type="button"
                onClick={() => {
                  setRecipientRoleFilter('ALL');
                  setRecipientSearch('');
                  setRecipientId(String(qp.contact.id));
                }}
                className={`px-2.5 py-1 rounded-lg border font-medium transition-colors ${
                  String(qp.contact.id) === recipientId
                    ? 'border-[#1E3A8A] bg-blue-50 text-[#1E3A8A] dark:border-amber-400 dark:bg-amber-950/30 dark:text-amber-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {qp.label}: {qp.contact.fullName}
              </button>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="space-y-2">
            <label className="block text-[11px] font-medium text-slate-500">
              Search &amp; Select Recipient ({filteredContacts.length} matching)
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
              <input
                type="text"
                value={recipientSearch}
                onChange={(e) => setRecipientSearch(e.target.value)}
                placeholder={
                  user.role === 'STUDENT'
                    ? 'Filter teachers by name, class, section, wing, or ID...'
                    : 'Search teacher, student, class, wing, or ID...'
                }
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-8 pr-7 py-1.5 text-xs"
              />
              {recipientSearch && (
                <button
                  type="button"
                  onClick={() => setRecipientSearch('')}
                  className="absolute right-2 top-2 text-slate-400 hover:text-slate-600"
                  aria-label="Clear recipient search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <select
              value={recipientId}
              onChange={(e) => setRecipientId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            >
              {filteredContacts.length === 0 ? (
                <option value="">No matching recipients found</option>
              ) : (
                filteredContacts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {formatContactOptionLabel(c)}
                  </option>
                ))
              )}
            </select>
            {selectedContact && (
              <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="font-semibold text-slate-700 dark:text-slate-200">{selectedContact.fullName}</span>
                {selectedContact.designation && <span>· {selectedContact.designation}</span>}
                {selectedContact.className && <span>· {selectedContact.className}</span>}
                {selectedContact.wingName && <span>· {selectedContact.wingName}</span>}
                {selectedContact.subjects && <span>· Teaches: {selectedContact.subjects}</span>}
              </div>
            )}
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Subject</label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="e.g. Homework follow-up / PTM slot / Attendance query"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            />
          </div>
        </div>

        <textarea
          ref={bodyInputRef}
          rows={3}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Write your message..."
          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
        />

        <LargeFileUploader
          contextTag="message-attachment"
          value={attachedFile}
          onChange={setAttachedFile}
          onUploadingChange={setUploadingFile}
          compact
          label="Attach Document / Spreadsheet / File (Optional, Max 3 GB)"
        />

        {sendError && (
          <div className="rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300">
            {sendError}
          </div>
        )}
        {sendSuccess && (
          <div className="rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 px-3 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-300">
            {sendSuccess}
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={uploadingFile || sending || !recipientId || (!body.trim() && !attachedFile)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold disabled:opacity-60"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{uploadingFile ? 'Uploading File...' : sending ? 'Sending...' : 'Send Message'}</span>
          </button>
        </div>
      </form>

      {/* Inbox / Sent Filter + Message Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'ALL' as const, label: `All (${messages.length})` },
            { id: 'INBOX' as const, label: `Inbox (${inboxCount}${unreadCount > 0 ? ` · ${unreadCount} unread` : ''})` },
            { id: 'SENT' as const, label: `Sent (${sentCount})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMessageBoxTab(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                messageBoxTab === tab.id
                  ? 'bg-[#1E3A8A] text-white border-[#1E3A8A] dark:bg-amber-400 dark:text-slate-950 dark:border-amber-400'
                  : 'bg-white dark:bg-[#0F172A] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-[#1E3A8A]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
          <input
            type="text"
            value={messageSearch}
            onChange={(e) => setMessageSearch(e.target.value)}
            placeholder="Search conversations..."
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F172A] pl-8 pr-3 py-1.5 text-xs"
          />
        </div>
      </div>

      <BulkActionBar
        totalCount={visibleMessages.length}
        selectedCount={selectedIds.length}
        allSelected={visibleMessages.length > 0 && visibleMessages.every((m) => selectedIds.includes(m.id))}
        onToggleSelectAll={toggleSelectAll}
        onClearSelection={() => setSelectedIds([])}
        onBulkDelete={() => setConfirmState({ mode: 'bulk' })}
        itemLabel="messages"
      />

      <div className="space-y-3">
        {visibleMessages.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F172A] p-8 text-center text-xs text-slate-500">
            No messages found in this view. Select any teacher or contact above to start a conversation.
          </div>
        ) : (
          visibleMessages.map((m) => {
            const isIncoming = m.recipientId === user.id;
            const isUnread = isIncoming && !m.readAt;
            return (
              <div
                key={m.id}
                className={`rounded-2xl border p-4 flex items-start gap-3 transition-colors ${
                  isUnread
                    ? 'border-[#1E3A8A]/40 dark:border-amber-400/40 bg-blue-50/40 dark:bg-amber-950/10'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A]'
                }`}
              >
                <input
                  type="checkbox"
                  checked={selectedIds.includes(m.id)}
                  onChange={() => toggleSelect(m.id)}
                  aria-label={`Select message ${m.subject || m.id}`}
                  className="mt-1 rounded border-slate-300 dark:border-slate-600 accent-[#1E3A8A]"
                />
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          isIncoming
                            ? 'bg-sky-100 text-sky-800 dark:bg-sky-950/50 dark:text-sky-300'
                            : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {isIncoming ? 'Received' : 'Sent'}
                      </span>
                      {isUnread && (
                        <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 text-[10px] font-bold uppercase">
                          Unread
                        </span>
                      )}
                      <span>
                        <strong className="text-slate-900 dark:text-white">{m.senderName}</strong> ({m.senderRole}) →{' '}
                        <strong className="text-slate-900 dark:text-white">{m.recipientName || 'Recipient'}</strong>
                        {m.recipientRole ? ` (${m.recipientRole})` : ''}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {!isIncoming && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400">
                          {m.readAt ? (
                            <>
                              <CheckCheck className="w-3.5 h-3.5 text-emerald-500" />
                              <span className="text-emerald-600 dark:text-emerald-400">Read</span>
                            </>
                          ) : (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              <span>Delivered</span>
                            </>
                          )}
                        </span>
                      )}
                      <span className="font-mono text-[11px]">{new Date(m.createdAt).toLocaleString()}</span>
                      {isUnread && (
                        <button
                          type="button"
                          onClick={() => handleMarkRead(m.id)}
                          className="px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-300 hover:border-[#1E3A8A]"
                          title="Mark as Read"
                        >
                          Mark Read
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleReply(m)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-[#1E3A8A] dark:text-amber-400 hover:bg-blue-50 dark:hover:bg-slate-800"
                        title="Reply"
                      >
                        <Reply className="w-3 h-3" />
                        <span>Reply</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmState({ mode: 'single', item: m })}
                        className="p-1 rounded text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                        title="Delete Message"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="text-sm font-bold mt-1.5">{m.subject}</div>
                  {m.body && <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed whitespace-pre-wrap">{m.body}</p>}
                  <FileAttachmentPill
                    name={m.attachmentName}
                    url={m.attachmentUrl}
                    size={m.attachmentSize}
                    mime={m.attachmentMime}
                  />
                </div>
              </div>
            );
          })
        )}
      </div>

      <ConfirmDialog
        open={Boolean(confirmState)}
        busy={deleting}
        title={confirmState?.mode === 'bulk' ? `Delete ${selectedIds.length} Messages?` : 'Delete Message?'}
        description="This will remove the selected message(s) from your portal conversation history."
        confirmLabel={confirmState?.mode === 'bulk' ? `Delete ${selectedIds.length} Messages` : 'Delete Message'}
        onConfirm={executeDelete}
        onCancel={() => !deleting && setConfirmState(null)}
      />
    </div>
  );
};

export const HomeworkAndNotesView: React.FC<{
  user: AuthUser;
  mode: 'homework' | 'notes';
  classId?: number;
  classes?: ClassItem[];
  allowManage?: boolean;
}> = ({ user, mode, classId, classes: classesProp, allowManage = false }) => {
  const [homework, setHomework] = useState<HomeworkItem[]>([]);
  const [notes, setNotes] = useState<StudyNoteItem[]>([]);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [classes, setClasses] = useState<ClassItem[]>(classesProp || []);

  const [title, setTitle] = useState('');
  const [instructions, setInstructions] = useState('');
  const [dueDate, setDueDate] = useState('2026-12-12');
  const [priority, setPriority] = useState<'Low' | 'Medium' | 'High'>('Medium');
  const [maxScore, setMaxScore] = useState('20');
  const [subjectId, setSubjectId] = useState('1');
  const [targetClassId, setTargetClassId] = useState(String(classId || user.assignedClassId || classesProp?.[0]?.id || 1));

  const [chapter, setChapter] = useState('');
  const [topic, setTopic] = useState('');
  const [summary, setSummary] = useState('');
  const [fileName, setFileName] = useState('');
  const [hwUploadedFile, setHwUploadedFile] = useState<UploadedFileResult | null>(null);
  const [noteUploadedFile, setNoteUploadedFile] = useState<UploadedFileResult | null>(null);
  const [uploadingFile, setUploadingFile] = useState(false);

  const [editingHw, setEditingHw] = useState<HomeworkItem | null>(null);
  const [editHwTitle, setEditHwTitle] = useState('');
  const [editHwInstructions, setEditHwInstructions] = useState('');
  const [editHwDueDate, setEditHwDueDate] = useState('');
  const [editHwPriority, setEditHwPriority] = useState<'Low' | 'Medium' | 'High'>('Medium');
  const [editHwMaxScore, setEditHwMaxScore] = useState('20');
  const [editHwSubjectId, setEditHwSubjectId] = useState('1');
  const [editHwClassId, setEditHwClassId] = useState('1');
  const [editHwFile, setEditHwFile] = useState<UploadedFileResult | null>(null);

  const [editingNote, setEditingNote] = useState<StudyNoteItem | null>(null);
  const [editNoteChapter, setEditNoteChapter] = useState('');
  const [editNoteTopic, setEditNoteTopic] = useState('');
  const [editNoteSummary, setEditNoteSummary] = useState('');
  const [editNoteSubjectId, setEditNoteSubjectId] = useState('1');
  const [editNoteClassId, setEditNoteClassId] = useState('1');
  const [editNoteFileName, setEditNoteFileName] = useState('');
  const [editNoteFile, setEditNoteFile] = useState<UploadedFileResult | null>(null);

  const [editUploading, setEditUploading] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [formError, setFormError] = useState('');

  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [confirmState, setConfirmState] = useState<{ mode: 'single' | 'bulk'; itemId?: number; label?: string } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [downloadingNoteId, setDownloadingNoteId] = useState<number | null>(null);
  const [downloadError, setDownloadError] = useState('');

  const canCreate =
    allowManage || user.role === 'TEACHER' || user.role === 'WING_HEAD' || user.role === 'ADMIN';
  const scopedClasses =
    user.role === 'WING_HEAD' && user.wingId
      ? classes.filter((c) => Number(c.wingId) === Number(user.wingId))
      : classes;
  const wingClassIds = new Set(scopedClasses.map((c) => Number(c.id)));

  useEffect(() => {
    if (scopedClasses.length > 0 && !scopedClasses.some((c) => String(c.id) === String(targetClassId))) {
      setTargetClassId(String(scopedClasses[0].id));
    }
  }, [scopedClasses.length, user.wingId]);

  const load = async () => {
    const qs = classId ? `?classId=${classId}` : '';
    if (mode === 'homework') {
      const r = await apiFetch(`/api/homework${qs}`);
      if (r.ok) setHomework(await r.json());
    } else {
      const r = await apiFetch(`/api/notes${qs}`);
      if (r.ok) setNotes(await r.json());
    }
    if (canCreate) {
      const sr = await apiFetch('/api/admin/subjects');
      if (sr.ok) setSubjects(await sr.json());
      if (classesProp && classesProp.length > 0) {
        setClasses(classesProp);
      } else {
        const cr = await apiFetch('/api/admin/classes');
        if (cr.ok) setClasses(await cr.json());
      }
    }
  };

  useEffect(() => {
    setSelectedIds([]);
    load();
  }, [mode, classId]);

  const submitHw = async (e: React.FormEvent) => {
    e.preventDefault();
    if (uploadingFile) return;
    setFormError('');
    const res = await apiFetch('/api/teacher/homework', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        classId: Number(targetClassId),
        subjectId: Number(subjectId),
        title,
        instructions,
        dueDate,
        priority,
        maxScore: Number(maxScore),
        attachmentName: hwUploadedFile?.fileName || fileName || '',
        attachmentUrl: hwUploadedFile?.url || '',
        attachmentSize: hwUploadedFile?.sizeBytes || 0,
        attachmentMime: hwUploadedFile?.mimeType || '',
      }),
    });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setFormError(d.error || 'Could not publish homework.');
      return;
    }
    setTitle('');
    setInstructions('');
    setFileName('');
    setHwUploadedFile(null);
    load();
  };

  const openEditHw = (h: HomeworkItem) => {
    setEditingHw(h);
    setEditHwTitle(h.title);
    setEditHwInstructions(h.instructions);
    setEditHwDueDate(h.dueDate);
    setEditHwPriority(h.priority);
    setEditHwMaxScore(String(h.maxScore));
    setEditHwSubjectId(String(h.subjectId));
    setEditHwClassId(String(h.classId));
    setEditHwFile(
      h.attachmentName && h.attachmentUrl
        ? {
            fileName: h.attachmentName,
            storedName: h.attachmentName,
            url: h.attachmentUrl,
            sizeBytes: Number(h.attachmentSize || 0),
            mimeType: h.attachmentMime || '',
            mediaType: 'document',
          }
        : null
    );
    setFormError('');
  };

  const saveEditHw = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingHw || editUploading) return;
    setSavingEdit(true);
    setFormError('');
    try {
      const res = await apiFetch(`/api/teacher/homework/${editingHw.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          classId: Number(editHwClassId),
          subjectId: Number(editHwSubjectId),
          title: editHwTitle.trim(),
          instructions: editHwInstructions.trim(),
          dueDate: editHwDueDate,
          priority: editHwPriority,
          maxScore: Number(editHwMaxScore) || 20,
          attachmentName: editHwFile?.fileName || '',
          attachmentUrl: editHwFile?.url || '',
          attachmentSize: editHwFile?.sizeBytes || 0,
          attachmentMime: editHwFile?.mimeType || '',
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFormError(d.error || 'Could not update homework.');
        return;
      }
      setEditingHw(null);
      await load();
    } finally {
      setSavingEdit(false);
    }
  };

  const resolveNoteFileName = (uploaded: UploadedFileResult | null, customName: string, fallbackName: string) => {
    const cleanCustom = customName.trim();
    if (uploaded) {
      if (!cleanCustom) return uploaded.fileName;
      const uploadedExtMatch = uploaded.fileName.match(/(\.[a-z0-9]{1,8})$/i);
      const customHasExt = /\.[a-z0-9]{1,8}$/i.test(cleanCustom);
      return !customHasExt && uploadedExtMatch ? `${cleanCustom}${uploadedExtMatch[1]}` : cleanCustom;
    }
    return cleanCustom || fallbackName;
  };

  const downloadFallbackTextFile = (rawName: string, textBody: string) => {
    const clean = (rawName || 'study_material').trim();
    const finalName = /\.[a-z0-9]{1,8}$/i.test(clean) ? clean : `${clean}.txt`;
    const blob = new Blob([textBody], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = finalName.endsWith('.txt') ? finalName : `${finalName}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 10000);
  };

  const submitNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (uploadingFile) return;
    setFormError('');
    const resolvedName = resolveNoteFileName(noteUploadedFile, fileName, 'chapter_notes.pdf');
    const res = await apiFetch('/api/teacher/notes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        classId: Number(targetClassId),
        subjectId: Number(subjectId),
        chapter,
        topic,
        summary,
        fileName: resolvedName,
        fileUrl: noteUploadedFile?.url || '',
        fileSize: noteUploadedFile?.sizeBytes || 0,
        fileMime: noteUploadedFile?.mimeType || '',
      }),
    });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setFormError(d.error || 'Could not save study note.');
      return;
    }
    setChapter('');
    setTopic('');
    setSummary('');
    setFileName('');
    setNoteUploadedFile(null);
    load();
  };

  const openEditNote = (n: StudyNoteItem) => {
    setEditingNote(n);
    setEditNoteChapter(n.chapter);
    setEditNoteTopic(n.topic);
    setEditNoteSummary(n.summary);
    setEditNoteSubjectId(String(n.subjectId));
    setEditNoteClassId(String(n.classId));
    setEditNoteFileName(n.fileName);
    setEditNoteFile(
      n.fileName && n.fileUrl
        ? {
            fileName: n.fileName,
            storedName: n.fileName,
            url: n.fileUrl,
            sizeBytes: Number(n.fileSize || 0),
            mimeType: n.fileMime || '',
            mediaType: 'document',
          }
        : null
    );
    setFormError('');
  };

  const saveEditNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingNote || editUploading) return;
    setSavingEdit(true);
    setFormError('');
    try {
      const res = await apiFetch(`/api/teacher/notes/${editingNote.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          classId: Number(editNoteClassId),
          subjectId: Number(editNoteSubjectId),
          chapter: editNoteChapter.trim(),
          topic: editNoteTopic.trim(),
          summary: editNoteSummary.trim(),
          fileName: resolveNoteFileName(editNoteFile, editNoteFileName, editingNote.fileName),
          fileUrl: editNoteFile?.url || '',
          fileSize: editNoteFile?.sizeBytes || 0,
          fileMime: editNoteFile?.mimeType || '',
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFormError(d.error || 'Could not update study note.');
        return;
      }
      setEditingNote(null);
      await load();
    } finally {
      setSavingEdit(false);
    }
  };

  const visibleHomework =
    user.role === 'WING_HEAD' && wingClassIds.size > 0
      ? homework.filter((h) => wingClassIds.has(Number(h.classId)))
      : homework;
  const visibleNotes =
    user.role === 'WING_HEAD' && wingClassIds.size > 0
      ? notes.filter((n) => wingClassIds.has(Number(n.classId)))
      : notes;

  const activeItems = mode === 'homework' ? visibleHomework : visibleNotes;
  const toggleSelect = (id: number) =>
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  const toggleSelectAll = () =>
    setSelectedIds((prev) => (prev.length === activeItems.length ? [] : activeItems.map((i) => i.id)));

  const executeDelete = async () => {
    if (!confirmState) return;
    setDeleting(true);
    try {
      const base = mode === 'homework' ? '/api/teacher/homework' : '/api/teacher/notes';
      if (confirmState.mode === 'single' && confirmState.itemId) {
        const res = await apiFetch(`${base}/${confirmState.itemId}`, { method: 'DELETE' });
        if (res.ok) {
          setSelectedIds((prev) => prev.filter((id) => id !== confirmState.itemId));
          setConfirmState(null);
          await load();
        }
      } else if (confirmState.mode === 'bulk' && selectedIds.length > 0) {
        const res = await apiFetch(`${base}/bulk-delete`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ids: selectedIds }),
        });
        if (res.ok) {
          setSelectedIds([]);
          setConfirmState(null);
          await load();
        }
      }
    } finally {
      setDeleting(false);
    }
  };

  if (mode === 'homework') {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Homework &amp; Assignments</h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              Daily practice tasks, worksheets, and graded class projects
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              printStructuredReport(null, {
                title: 'Homework & Assignments Sheet',
                badge: 'HOMEWORK SHEET',
                subtitle: `Active Assignments: ${homework.length}`,
                tables: [
                  {
                    columns: [
                      { label: 'Subject & Class' },
                      { label: 'Assignment Title' },
                      { label: 'Instructions' },
                      { label: 'Due Date' },
                      { label: 'Priority / Max' },
                    ],
                    rows: homework.map((h) => [
                      `${h.subjectName} · ${h.className}`,
                      h.title,
                      h.instructions,
                      h.dueDate,
                      `${h.priority} · ${h.maxScore} marks`,
                    ]),
                  },
                ],
              })
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F172A] text-xs font-semibold hover:border-[#1E3A8A] shrink-0 self-start sm:self-auto"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Homework Sheet</span>
          </button>
        </div>

        {canCreate && (
          <form onSubmit={submitHw} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-3">
            <div className="text-sm font-bold flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#1E3A8A] dark:text-amber-400" />
              <span>Assign Homework</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Title *"
                className="md:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              />
              <select
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
              <select
                value={targetClassId}
                onChange={(e) => setTargetClassId(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              >
                {scopedClasses.map((c) => (
                  <option key={c.id} value={c.id}>{c.name} - {c.section}</option>
                ))}
              </select>
            </div>
            <textarea
              rows={2}
              required
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Instructions..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            />
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-center">
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              />
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as any)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              >
                <option>Low</option>
                <option>Medium</option>
                <option>High</option>
              </select>
              <input
                type="number"
                value={maxScore}
                onChange={(e) => setMaxScore(e.target.value)}
                placeholder="Max Score"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              />
              <button
                type="submit"
                disabled={uploadingFile}
                className="px-4 py-2 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold disabled:opacity-60"
              >
                {uploadingFile ? 'Uploading File...' : 'Publish Homework'}
              </button>
            </div>
            <LargeFileUploader
              contextTag="homework"
              value={hwUploadedFile}
              onChange={setHwUploadedFile}
              onUploadingChange={setUploadingFile}
              compact
              label="Attach Worksheet / Workbook / Dataset (Optional — PDF, XLSX, DOCX, PPTX, ZIP, Video up to 3 GB)"
            />
          </form>
        )}

        {formError && (
          <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-2.5 text-xs font-semibold text-rose-700 dark:text-rose-300">
            {formError}
          </div>
        )}

        {canCreate && (
          <BulkActionBar
            totalCount={visibleHomework.length}
            selectedCount={selectedIds.length}
            allSelected={visibleHomework.length > 0 && selectedIds.length === visibleHomework.length}
            onToggleSelectAll={toggleSelectAll}
            onClearSelection={() => setSelectedIds([])}
            onBulkDelete={() => setConfirmState({ mode: 'bulk' })}
            itemLabel="homework tasks"
          />
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visibleHomework.map((h) => (
            <div key={h.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                <div className="flex items-center gap-2 min-w-0">
                  {canCreate && (
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(h.id)}
                      onChange={() => toggleSelect(h.id)}
                      aria-label={`Select homework ${h.title}`}
                      className="rounded border-slate-300 dark:border-slate-600 accent-[#1E3A8A]"
                    />
                  )}
                  <span className="font-semibold text-[#1E3A8A] dark:text-amber-400 truncate">
                    {h.subjectName} · {h.className}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="font-mono tabular-nums">Due {h.dueDate}</span>
                  {canCreate && (
                    <>
                      <button
                        type="button"
                        onClick={() => openEditHw(h)}
                        className="p-1 rounded text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                        title="Edit Homework"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmState({ mode: 'single', itemId: h.id, label: h.title })}
                        className="p-1 rounded text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                        title="Delete Homework"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">{h.title}</h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{h.instructions}</p>
              <FileAttachmentPill
                name={h.attachmentName}
                url={h.attachmentUrl}
                size={h.attachmentSize}
                mime={h.attachmentMime}
                onFallbackDownload={() =>
                  downloadFallbackTextFile(
                    h.attachmentName || `${h.subjectName}_${h.title}`,
                    `Subject: ${h.subjectName} (${h.className})\nTitle: ${h.title}\nDue Date: ${h.dueDate}\nPriority: ${h.priority} · Max Score: ${h.maxScore}\nTeacher: ${h.teacherName}\n\nInstructions:\n${h.instructions}\n`
                  )
                }
              />
              <div className="text-[11px] text-slate-400 pt-1 flex items-center justify-between">
                <span>Priority: {h.priority} · Max Score: {h.maxScore}</span>
                <span>{h.teacherName}</span>
              </div>
            </div>
          ))}
        </div>

        {editingHw && (
          <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto">
            <div className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-6 shadow-xl space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
                <h3 className="text-base font-bold">Edit Homework Assignment</h3>
                <button
                  type="button"
                  onClick={() => !savingEdit && setEditingHw(null)}
                  className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={saveEditHw} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    value={editHwTitle}
                    onChange={(e) => setEditHwTitle(e.target.value)}
                    placeholder="Title *"
                    className="sm:col-span-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  />
                  <select
                    value={editHwSubjectId}
                    onChange={(e) => setEditHwSubjectId(e.target.value)}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  >
                    {subjects.map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                  <select
                    value={editHwClassId}
                    onChange={(e) => setEditHwClassId(e.target.value)}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  >
                    {scopedClasses.map((c) => (
                      <option key={c.id} value={c.id}>{c.name} - {c.section}</option>
                    ))}
                  </select>
                  <input
                    type="date"
                    value={editHwDueDate}
                    onChange={(e) => setEditHwDueDate(e.target.value)}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  />
                  <select
                    value={editHwPriority}
                    onChange={(e) => setEditHwPriority(e.target.value as any)}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  >
                    <option>Low</option>
                    <option>Medium</option>
                    <option>High</option>
                  </select>
                  <input
                    type="number"
                    value={editHwMaxScore}
                    onChange={(e) => setEditHwMaxScore(e.target.value)}
                    placeholder="Max Score"
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  />
                </div>
                <textarea
                  rows={3}
                  required
                  value={editHwInstructions}
                  onChange={(e) => setEditHwInstructions(e.target.value)}
                  placeholder="Instructions..."
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                />
                <LargeFileUploader
                  contextTag="homework"
                  value={editHwFile}
                  onChange={setEditHwFile}
                  onUploadingChange={setEditUploading}
                  compact
                  label="Replace or Remove Attachment (Optional)"
                />
                <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setEditingHw(null)}
                    className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingEdit || editUploading}
                    className="px-4 py-2 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold disabled:opacity-60"
                  >
                    {savingEdit ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        <ConfirmDialog
          open={Boolean(confirmState)}
          busy={deleting}
          title={confirmState?.mode === 'bulk' ? `Delete ${selectedIds.length} Homework Tasks?` : `Delete "${confirmState?.label}"?`}
          description="Selected homework assignment(s) will be permanently removed."
          confirmLabel={confirmState?.mode === 'bulk' ? `Delete ${selectedIds.length} Tasks` : 'Delete Homework'}
          onConfirm={executeDelete}
          onCancel={() => !deleting && setConfirmState(null)}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Digital Notes Library</h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Organized by Class, Subject, Chapter, and Topic for instant study access
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            printStructuredReport(null, {
              title: 'Digital Study Notes Compilation',
              badge: 'STUDY NOTES',
              subtitle: `Total Notes: ${notes.length}`,
              sections: notes.map((n) => ({
                heading: `${n.subjectName} · ${n.chapter} — ${n.topic}`,
                paragraphs: [n.summary, `Attachment File: ${n.fileName}`],
              })),
            })
          }
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F172A] text-xs font-semibold hover:border-[#1E3A8A] shrink-0 self-start sm:self-auto"
        >
          <Printer className="w-3.5 h-3.5" />
          <span>Print Study Notes</span>
        </button>
      </div>

      {canCreate && (
        <form onSubmit={submitNote} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-3">
          <div className="text-sm font-bold flex items-center gap-2">
            <Upload className="w-4 h-4 text-[#1E3A8A] dark:text-amber-400" />
            <span>Upload Study Material</span>
          </div>
          <p className="text-[11px] text-slate-500">
            Supports PDF, Excel (XLSX/XLS/CSV), DOC/DOCX, PPT/PPTX, ZIP archives, Images &amp; Lecture Videos (Max 3 GB)
          </p>
          <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
            <select
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            >
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
            <select
              value={targetClassId}
              onChange={(e) => setTargetClassId(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            >
              {scopedClasses.map((c) => (
                <option key={c.id} value={c.id}>{c.name} - {c.section}</option>
              ))}
            </select>
            <input
              type="text"
              required
              value={chapter}
              onChange={(e) => setChapter(e.target.value)}
              placeholder="Chapter *"
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            />
            <input
              type="text"
              required
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Topic *"
              className="md:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            />
          </div>
          <textarea
            rows={2}
            required
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder="Summary / Text Notes"
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
          />
          <LargeFileUploader
            contextTag="notes-library"
            value={noteUploadedFile}
            onChange={(uploaded) => {
              setNoteUploadedFile(uploaded);
              if (uploaded) setFileName(uploaded.fileName);
            }}
            onUploadingChange={setUploadingFile}
            label="Upload Study Document / Spreadsheet / Video (PDF, XLSX, DOCX, PPTX, ZIP, MP4 — up to 3 GB)"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <input
              type="text"
              value={fileName}
              onChange={(e) => setFileName(e.target.value)}
              placeholder="Display Filename (auto-filled on upload)"
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs w-72"
            />
            <button
              type="submit"
              disabled={uploadingFile}
              className="px-4 py-2 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold disabled:opacity-60"
            >
              {uploadingFile ? 'Uploading File...' : 'Save Study Note'}
            </button>
          </div>
        </form>
      )}

      {formError && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-2.5 text-xs font-semibold text-rose-700 dark:text-rose-300">
          {formError}
        </div>
      )}

      {downloadError && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-2.5 text-xs font-semibold text-rose-700 dark:text-rose-300">
          {downloadError}
        </div>
      )}

      {canCreate && (
        <BulkActionBar
          totalCount={visibleNotes.length}
          selectedCount={selectedIds.length}
          allSelected={visibleNotes.length > 0 && selectedIds.length === visibleNotes.length}
          onToggleSelectAll={toggleSelectAll}
          onClearSelection={() => setSelectedIds([])}
          onBulkDelete={() => setConfirmState({ mode: 'bulk' })}
          itemLabel="study notes"
        />
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {visibleNotes.map((n) => {
          const hasRealFile = isSafeFileHref(n.fileUrl);
          return (
            <div key={n.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 flex flex-col justify-between gap-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[#1E3A8A] dark:text-amber-400">
                  <div className="flex items-center gap-2 min-w-0">
                    {canCreate && (
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(n.id)}
                        onChange={() => toggleSelect(n.id)}
                        aria-label={`Select note ${n.topic}`}
                        className="rounded border-slate-300 dark:border-slate-600 accent-[#1E3A8A]"
                      />
                    )}
                    <span className="truncate">{n.subjectName} · {n.chapter}</span>
                  </div>
                  {canCreate && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditNote(n)}
                        className="p-1 rounded text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                        title="Edit Study Note"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmState({ mode: 'single', itemId: n.id, label: n.topic })}
                        className="p-1 rounded text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                        title="Delete Study Note"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">{n.topic}</h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{n.summary}</p>
              </div>
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
                <span className="font-mono text-[11px] text-slate-500 truncate max-w-[190px]" title={n.fileName}>
                  <FileText className="w-3.5 h-3.5 inline mr-1" />
                  {n.fileName}
                  {Number(n.fileSize || 0) > 0 ? ` (${formatFileSize(n.fileSize)})` : ''}
                </span>
                {hasRealFile ? (
                  <button
                    type="button"
                    disabled={downloadingNoteId === n.id}
                    onClick={async () => {
                      setDownloadError('');
                      setDownloadingNoteId(n.id);
                      try {
                        await downloadPortalAttachment(n.fileUrl, n.fileName || 'study_material', n.fileSize);
                      } catch (err: any) {
                        setDownloadError(err?.message || 'Could not download study note.');
                      } finally {
                        setDownloadingNoteId((curr) => (curr === n.id ? null : curr));
                      }
                    }}
                    className="inline-flex items-center gap-1 font-semibold text-[#1E3A8A] dark:text-amber-400 hover:underline shrink-0 disabled:opacity-60"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{downloadingNoteId === n.id ? 'Downloading...' : 'Download'}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      downloadFallbackTextFile(
                        n.fileName,
                        `${n.subjectName} · ${n.chapter} — ${n.topic}\n\n${n.summary}\n`
                      )
                    }
                    className="inline-flex items-center gap-1 font-semibold text-[#1E3A8A] dark:text-amber-400 hover:underline shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download</span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {editingNote && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-base font-bold">Edit Study Material</h3>
              <button
                type="button"
                onClick={() => !savingEdit && setEditingNote(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={saveEditNote} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select
                  value={editNoteSubjectId}
                  onChange={(e) => setEditNoteSubjectId(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                >
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
                <select
                  value={editNoteClassId}
                  onChange={(e) => setEditNoteClassId(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                >
                  {scopedClasses.map((c) => (
                    <option key={c.id} value={c.id}>{c.name} - {c.section}</option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  value={editNoteChapter}
                  onChange={(e) => setEditNoteChapter(e.target.value)}
                  placeholder="Chapter *"
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  required
                  value={editNoteTopic}
                  onChange={(e) => setEditNoteTopic(e.target.value)}
                  placeholder="Topic *"
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                />
              </div>
              <textarea
                rows={3}
                required
                value={editNoteSummary}
                onChange={(e) => setEditNoteSummary(e.target.value)}
                placeholder="Summary / Text Notes"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              />
              <LargeFileUploader
                contextTag="notes-library"
                value={editNoteFile}
                onChange={(uploaded) => {
                  setEditNoteFile(uploaded);
                  if (uploaded) setEditNoteFileName(uploaded.fileName);
                }}
                onUploadingChange={setEditUploading}
                compact
                label="Replace Study File (Optional)"
              />
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditingNote(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit || editUploading}
                  className="px-4 py-2 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold disabled:opacity-60"
                >
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmState)}
        busy={deleting}
        title={confirmState?.mode === 'bulk' ? `Delete ${selectedIds.length} Study Notes?` : `Delete "${confirmState?.label}"?`}
        description="Selected study note(s) will be permanently deleted from the Digital Notes Library."
        confirmLabel={confirmState?.mode === 'bulk' ? `Delete ${selectedIds.length} Notes` : 'Delete Note'}
        onConfirm={executeDelete}
        onCancel={() => !deleting && setConfirmState(null)}
      />
    </div>
  );
};

export const ExamTimetableView: React.FC<{ user: AuthUser; classes?: ClassItem[]; allowManage?: boolean }> = ({
  user,
  classes: classesProp,
  allowManage = false,
}) => {
  const [exams, setExams] = useState<ExamItem[]>([]);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [classes, setClasses] = useState<ClassItem[]>(classesProp || []);

  const [title, setTitle] = useState('');
  const [date, setDate] = useState('2026-12-20');
  const [startTime, setStartTime] = useState('09:00 AM');
  const [durationMin, setDurationMin] = useState('180');
  const [roomHall, setRoomHall] = useState('Main Block · Hall 201');
  const [subjectId, setSubjectId] = useState('');
  const [classId, setClassId] = useState(String(user.assignedClassId || ''));
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [confirmState, setConfirmState] = useState<{ mode: 'single' | 'bulk'; item?: ExamItem } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [editingExam, setEditingExam] = useState<ExamItem | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDate, setEditDate] = useState('2026-12-20');
  const [editStartTime, setEditStartTime] = useState('09:00 AM');
  const [editDurationMin, setEditDurationMin] = useState('180');
  const [editRoomHall, setEditRoomHall] = useState('');
  const [editSubjectId, setEditSubjectId] = useState('');
  const [editClassId, setEditClassId] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [examError, setExamError] = useState('');

  const canAdd =
    allowManage || user.role === 'ADMIN' || user.role === 'WING_HEAD' || user.role === 'TEACHER';
  const scopedClasses =
    user.role === 'WING_HEAD' && user.wingId
      ? classes.filter((c) => Number(c.wingId) === Number(user.wingId))
      : classes;
  const wingClassIds = new Set(scopedClasses.map((c) => Number(c.id)));

  useEffect(() => {
    if (user.role === 'WING_HEAD' && scopedClasses.length > 0 && (!classId || !wingClassIds.has(Number(classId)))) {
      setClassId(String(scopedClasses[0].id));
    }
  }, [user.role, user.wingId, scopedClasses.length]);

  const load = async () => {
    const r = await apiFetch('/api/exams');
    if (r.ok) setExams(await r.json());
    if (canAdd) {
      const sr = await apiFetch('/api/admin/subjects');
      if (sr.ok) setSubjects(await sr.json());
      if (classesProp && classesProp.length > 0) {
        setClasses(classesProp);
      } else {
        const cr = await apiFetch('/api/admin/classes');
        if (cr.ok) setClasses(await cr.json());
      }
    }
  };
  useEffect(() => {
    load();
  }, []);

  const visibleExams =
    user.role === 'WING_HEAD' && wingClassIds.size > 0
      ? exams.filter((ex) => ex.classId === null || wingClassIds.has(Number(ex.classId)))
      : exams;

  const canModifyExam = (ex: ExamItem) =>
    allowManage ||
    user.role === 'ADMIN' ||
    user.role === 'TEACHER' ||
    (user.role === 'WING_HEAD' && ex.classId !== null && wingClassIds.has(Number(ex.classId)));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setExamError('');
    const res = await apiFetch('/api/teacher/exams', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title,
        classId: classId ? Number(classId) : null,
        subjectId: subjectId ? Number(subjectId) : null,
        date,
        startTime,
        durationMin: Number(durationMin),
        roomHall,
      }),
    });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setExamError(d.error || 'Could not save exam schedule.');
      return;
    }
    setTitle('');
    load();
  };

  const openEditExam = (ex: ExamItem) => {
    setEditingExam(ex);
    setEditTitle(ex.title);
    setEditDate(ex.date);
    setEditStartTime(ex.startTime);
    setEditDurationMin(String(ex.durationMin || 180));
    setEditRoomHall(ex.roomHall);
    setEditSubjectId(ex.subjectId ? String(ex.subjectId) : '');
    setEditClassId(ex.classId ? String(ex.classId) : scopedClasses[0] ? String(scopedClasses[0].id) : '');
    setExamError('');
  };

  const saveEditExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingExam) return;
    setSavingEdit(true);
    setExamError('');
    try {
      const res = await apiFetch(`/api/teacher/exams/${editingExam.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: editTitle.trim(),
          classId: editClassId ? Number(editClassId) : null,
          subjectId: editSubjectId ? Number(editSubjectId) : null,
          date: editDate,
          startTime: editStartTime,
          durationMin: Number(editDurationMin) || 180,
          roomHall: editRoomHall,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setExamError(d.error || 'Could not update exam schedule.');
        return;
      }
      setEditingExam(null);
      await load();
    } finally {
      setSavingEdit(false);
    }
  };

  const toggleSelect = (id: number) =>
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  const selectableExams = visibleExams.filter(canModifyExam);
  const toggleSelectAll = () =>
    setSelectedIds((prev) => (prev.length === selectableExams.length ? [] : selectableExams.map((e) => e.id)));

  const executeDelete = async () => {
    if (!confirmState) return;
    setDeleting(true);
    setExamError('');
    try {
      if (confirmState.mode === 'single' && confirmState.item) {
        const res = await apiFetch(`/api/teacher/exams/${confirmState.item.id}`, { method: 'DELETE' });
        if (res.ok) {
          setSelectedIds((prev) => prev.filter((id) => id !== confirmState.item!.id));
          setConfirmState(null);
          await load();
        } else {
          const d = await res.json().catch(() => ({}));
          setExamError(d.error || 'Could not delete exam schedule.');
        }
      } else if (confirmState.mode === 'bulk' && selectedIds.length > 0) {
        const res = await apiFetch('/api/teacher/exams/bulk-delete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ids: selectedIds }),
        });
        if (res.ok) {
          setSelectedIds([]);
          setConfirmState(null);
          await load();
        } else {
          const d = await res.json().catch(() => ({}));
          setExamError(d.error || 'Could not bulk delete exams.');
        }
      }
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Exam Timetable</h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Upcoming examination dates, reporting times, durations, and hall assignments
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            printStructuredReport(null, {
              title: 'Official Examination Date Sheet',
              badge: 'EXAM SCHEDULE',
              subtitle: `Scheduled Assessments: ${visibleExams.length}`,
              tables: [
                {
                  columns: [
                    { label: 'Date' },
                    { label: 'Subject / Assessment' },
                    { label: 'Class' },
                    { label: 'Start Time' },
                    { label: 'Duration' },
                    { label: 'Hall / Room' },
                  ],
                  rows: visibleExams.map((ex) => [
                    ex.date,
                    `${ex.title} · ${ex.subjectName || 'General'}`,
                    ex.className || 'All Classes',
                    ex.startTime,
                    `${ex.durationMin} min`,
                    ex.roomHall,
                  ]),
                },
              ],
            })
          }
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F172A] text-xs font-semibold hover:border-[#1E3A8A] shrink-0 self-start sm:self-auto"
        >
          <Printer className="w-3.5 h-3.5" />
          <span>Print Date Sheet</span>
        </button>
      </div>

      {examError && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-2.5 text-xs font-semibold text-rose-700 dark:text-rose-300">
          {examError}
        </div>
      )}

      {canAdd && (
        <form onSubmit={submit} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-3">
          <div className="text-sm font-bold flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[#1E3A8A] dark:text-amber-400" />
            <span>Add Exam to Timetable</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Exam Title *"
              className="md:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            />
            <select
              value={classId}
              onChange={(e) => setClassId(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            >
              {user.role !== 'WING_HEAD' && <option value="">All Classes</option>}
              {scopedClasses.map((c) => (
                <option key={c.id} value={c.id}>{c.name} - {c.section}</option>
              ))}
            </select>
            <select
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            >
              <option value="">General</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs" />
            <input type="text" value={startTime} onChange={(e) => setStartTime(e.target.value)} placeholder="Start Time" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs" />
            <input type="number" value={durationMin} onChange={(e) => setDurationMin(e.target.value)} placeholder="Duration (min)" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs" />
            <input type="text" value={roomHall} onChange={(e) => setRoomHall(e.target.value)} placeholder="Room / Hall" className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs" />
            <button type="submit" className="px-4 py-2 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold">
              Save Schedule
            </button>
          </div>
        </form>
      )}

      {canAdd && (
        <BulkActionBar
          totalCount={selectableExams.length}
          selectedCount={selectedIds.length}
          allSelected={selectableExams.length > 0 && selectedIds.length === selectableExams.length}
          onToggleSelectAll={toggleSelectAll}
          onClearSelection={() => setSelectedIds([])}
          onBulkDelete={() => setConfirmState({ mode: 'bulk' })}
          itemLabel="exams"
        />
      )}

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-slate-500">
            <tr>
              {canAdd && (
                <th className="pl-4 pr-2 py-3 w-8">
                  <input
                    type="checkbox"
                    checked={selectableExams.length > 0 && selectedIds.length === selectableExams.length}
                    onChange={toggleSelectAll}
                    aria-label="Select all exams"
                    className="rounded border-slate-300 dark:border-slate-600 accent-[#1E3A8A]"
                  />
                </th>
              )}
              <th className="px-4 py-3 font-semibold">Date</th>
              <th className="px-4 py-3 font-semibold">Subject / Assessment</th>
              <th className="px-4 py-3 font-semibold">Class</th>
              <th className="px-4 py-3 font-semibold">Time</th>
              <th className="px-4 py-3 font-semibold">Duration</th>
              <th className="px-4 py-3 font-semibold">Hall / Room</th>
              {canAdd && <th className="px-4 py-3 text-right font-semibold">Actions</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {visibleExams.map((ex) => {
              const allowed = canModifyExam(ex);
              return (
                <tr key={ex.id} className="hover:bg-slate-50 dark:hover:bg-slate-900/40">
                  {canAdd && (
                    <td className="pl-4 pr-2 py-3">
                      {allowed && (
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(ex.id)}
                          onChange={() => toggleSelect(ex.id)}
                          aria-label={`Select exam ${ex.title}`}
                          className="rounded border-slate-300 dark:border-slate-600 accent-[#1E3A8A]"
                        />
                      )}
                    </td>
                  )}
                  <td className="px-4 py-3 font-mono tabular-nums">{ex.date}</td>
                  <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">
                    {ex.title} <span className="text-slate-400 font-normal">· {ex.subjectName}</span>
                  </td>
                  <td className="px-4 py-3">{ex.className}</td>
                  <td className="px-4 py-3 font-mono tabular-nums">{ex.startTime}</td>
                  <td className="px-4 py-3 font-mono tabular-nums">
                    <Clock className="w-3.5 h-3.5 inline mr-1 text-slate-400" />
                    {ex.durationMin} min
                  </td>
                  <td className="px-4 py-3">{ex.roomHall}</td>
                  {canAdd && (
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      {allowed ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditExam(ex)}
                            className="p-1 text-slate-500 hover:text-[#1E3A8A]"
                            title="Edit Exam"
                          >
                            <Pencil className="w-3.5 h-3.5 inline" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmState({ mode: 'single', item: ex })}
                            className="p-1 text-rose-600 hover:text-rose-700"
                            title="Delete Exam"
                          >
                            <Trash2 className="w-3.5 h-3.5 inline" />
                          </button>
                        </div>
                      ) : (
                        <span className="text-[10px] text-slate-400">School-wide</span>
                      )}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {editingExam && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-base font-bold">Edit Exam Schedule</h3>
              <button
                type="button"
                onClick={() => !savingEdit && setEditingExam(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={saveEditExam} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  placeholder="Exam Title *"
                  className="sm:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                />
                <select
                  value={editClassId}
                  onChange={(e) => setEditClassId(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                >
                  {user.role !== 'WING_HEAD' && <option value="">All Classes</option>}
                  {scopedClasses.map((c) => (
                    <option key={c.id} value={c.id}>{c.name} - {c.section}</option>
                  ))}
                </select>
                <select
                  value={editSubjectId}
                  onChange={(e) => setEditSubjectId(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                >
                  <option value="">General</option>
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
                <input
                  type="date"
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  value={editStartTime}
                  onChange={(e) => setEditStartTime(e.target.value)}
                  placeholder="Start Time"
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                />
                <input
                  type="number"
                  value={editDurationMin}
                  onChange={(e) => setEditDurationMin(e.target.value)}
                  placeholder="Duration (min)"
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  value={editRoomHall}
                  onChange={(e) => setEditRoomHall(e.target.value)}
                  placeholder="Room / Hall"
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditingExam(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-4 py-2 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold disabled:opacity-60"
                >
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmState)}
        busy={deleting}
        title={confirmState?.mode === 'bulk' ? `Delete ${selectedIds.length} Exam Entries?` : `Delete "${confirmState?.item?.title}"?`}
        description="Selected exam timetable entries and any linked exam mark rows will be permanently removed."
        confirmLabel={confirmState?.mode === 'bulk' ? `Delete ${selectedIds.length} Exams` : 'Delete Exam'}
        onConfirm={executeDelete}
        onCancel={() => !deleting && setConfirmState(null)}
      />
    </div>
  );
};
