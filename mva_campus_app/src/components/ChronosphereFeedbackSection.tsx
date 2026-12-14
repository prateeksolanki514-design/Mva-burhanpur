import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  Edit3,
  Lightbulb,
  Printer,
  Search,
  Sparkles,
  Trash2,
  Wrench,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { CHRONOSPHERE_LAB_TRACKS, CHRONOSPHERE_TERMS } from '../lib/mvaOfficialData';
import { printStructuredReport } from '../lib/printDocuments';
import {
  ChronosphereFeedbackItem,
  ChronosphereProficiency,
  ClassItem,
  SchoolSettings,
  StudentRecord,
} from '../types';
import { BulkActionBar } from './BulkActionBar';
import { ConfirmDialog } from './ConfirmDialog';

function proficiencyStyles(level: ChronosphereProficiency): string {
  switch (level) {
    case 'Exemplary':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900';
    case 'Proficient':
      return 'bg-blue-50 text-[#1E3A8A] border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-900';
    case 'Developing':
      return 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
  }
}

function suggestProficiency(score: number): ChronosphereProficiency {
  if (score >= 90) return 'Exemplary';
  if (score >= 75) return 'Proficient';
  if (score >= 55) return 'Developing';
  return 'Emerging';
}

interface RatingPickerProps {
  label: string;
  value: number;
  onChange: (n: number) => void;
}

const RatingPicker: React.FC<RatingPickerProps> = ({ label, value, onChange }) => (
  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-3">
    <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-2">
      <span>{label}</span>
      <span className="font-mono text-[#1E3A8A] dark:text-amber-400">{value} / 5</span>
    </div>
    <div className="grid grid-cols-5 gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          onClick={() => onChange(n)}
          className={`py-1 rounded-lg text-xs font-mono font-bold transition-colors ${
            n <= value
              ? 'bg-[#1E3A8A] text-white dark:bg-amber-400 dark:text-slate-950'
              : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-500'
          }`}
        >
          {n}
        </button>
      ))}
    </div>
  </div>
);

interface ChronosphereTeacherPanelProps {
  settings: SchoolSettings | null;
  classes: ClassItem[];
  initialClassId?: number;
  preselectStudentId?: number | null;
  onClearPreselectStudent?: () => void;
}

interface RosterStudentLight {
  id: number;
  schoolId: string;
  fullName: string;
  rollNumber: number;
  classId: number;
  className: string;
  shiftRelation?: 'CURRENT' | 'SHIFTED_IN' | 'SHIFTED_OUT';
  latestShift?: { fromClassName?: string; toClassName?: string } | null;
}

export const ChronosphereTeacherPanel: React.FC<ChronosphereTeacherPanelProps> = ({
  settings,
  classes,
  initialClassId,
  preselectStudentId,
  onClearPreselectStudent,
}) => {
  const formRef = useRef<HTMLFormElement | null>(null);
  const [classFilter, setClassFilter] = useState<string>(
    initialClassId ? String(initialClassId) : classes[0] ? String(classes[0].id) : 'all'
  );
  const [trackFilter, setTrackFilter] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [items, setItems] = useState<ChronosphereFeedbackItem[]>([]);
  const [roster, setRoster] = useState<RosterStudentLight[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  const [editingId, setEditingId] = useState<number | null>(null);
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [labTrack, setLabTrack] = useState<string>(CHRONOSPHERE_LAB_TRACKS[0]);
  const [termLabel, setTermLabel] = useState<string>(CHRONOSPHERE_TERMS[0]);
  const [projectTitle, setProjectTitle] = useState('');
  const [technicalScore, setTechnicalScore] = useState('88');
  const [proficiencyLevel, setProficiencyLevel] = useState<ChronosphereProficiency>('Proficient');
  const [proficiencyManuallyEdited, setProficiencyManuallyEdited] = useState(false);
  const [codingRating, setCodingRating] = useState(4);
  const [roboticsRating, setRoboticsRating] = useState(4);
  const [innovationRating, setInnovationRating] = useState(5);
  const [strengths, setStrengths] = useState('');
  const [areasToImprove, setAreasToImprove] = useState('');
  const [mentorComment, setMentorComment] = useState('');

  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [confirmDelete, setConfirmDelete] = useState<{
    mode: 'single' | 'bulk';
    item?: ChronosphereFeedbackItem;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3500);
  };

  const loadFeedback = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (classFilter && classFilter !== 'all') qs.set('classId', classFilter);
      if (trackFilter && trackFilter !== 'All') qs.set('labTrack', trackFilter);
      const res = await apiFetch(`/api/teacher/chronosphere-feedback?${qs.toString()}`);
      if (res.ok) {
        const d = await res.json();
        setItems(d.items || []);
        const studentsList: RosterStudentLight[] = d.students || [];
        setRoster(studentsList);
        setSelectedIds([]);
        if (preselectStudentId && studentsList.some((s) => s.id === preselectStudentId)) {
          setSelectedStudentId(String(preselectStudentId));
        } else if (studentsList.length && (!selectedStudentId || !studentsList.some((s) => String(s.id) === selectedStudentId))) {
          setSelectedStudentId(String(studentsList[0].id));
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFeedback();
  }, [classFilter, trackFilter]);

  useEffect(() => {
    if (preselectStudentId) {
      setSelectedStudentId(String(preselectStudentId));
      onClearPreselectStudent?.();
    }
  }, [preselectStudentId]);

  const resetForm = () => {
    setEditingId(null);
    setLabTrack(CHRONOSPHERE_LAB_TRACKS[0]);
    setTermLabel(CHRONOSPHERE_TERMS[0]);
    setProjectTitle('');
    setTechnicalScore('88');
    setProficiencyLevel('Proficient');
    setProficiencyManuallyEdited(false);
    setCodingRating(4);
    setRoboticsRating(4);
    setInnovationRating(5);
    setStrengths('');
    setAreasToImprove('');
    setMentorComment('');
    setErrorMsg('');
  };

  const startEditing = (item: ChronosphereFeedbackItem) => {
    setEditingId(item.id);
    setSelectedStudentId(String(item.studentId));
    setLabTrack(item.labTrack);
    setTermLabel(item.termLabel);
    setProjectTitle(item.projectTitle);
    setTechnicalScore(String(item.technicalScore));
    setProficiencyLevel(item.proficiencyLevel);
    setProficiencyManuallyEdited(true);
    setCodingRating(item.codingRating);
    setRoboticsRating(item.roboticsRating);
    setInnovationRating(item.innovationRating);
    setStrengths(item.strengths || '');
    setAreasToImprove(item.areasToImprove || '');
    setMentorComment(item.mentorComment || '');
    setErrorMsg('');
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!selectedStudentId) {
      setErrorMsg('Please select an enrolled student first.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        studentId: Number(selectedStudentId),
        labTrack,
        termLabel,
        projectTitle,
        technicalScore: Number(technicalScore),
        codingRating,
        roboticsRating,
        innovationRating,
        proficiencyLevel,
        strengths,
        areasToImprove,
        mentorComment,
      };
      const res = editingId
        ? await apiFetch(`/api/teacher/chronosphere-feedback/${editingId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          })
        : await apiFetch('/api/teacher/chronosphere-feedback', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(d.error || 'Could not save Chronosphere feedback.');
        return;
      }
      showToast(
        editingId
          ? 'Updated Chronosphere performance feedback.'
          : 'Published Chronosphere performance feedback to student & parent dashboards.'
      );
      resetForm();
      await loadFeedback();
    } finally {
      setSaving(false);
    }
  };

  const executeDelete = async () => {
    if (!confirmDelete) return;
    setDeleting(true);
    try {
      if (confirmDelete.mode === 'single' && confirmDelete.item) {
        const res = await apiFetch(`/api/teacher/chronosphere-feedback/${confirmDelete.item.id}`, {
          method: 'DELETE',
        });
        if (res.ok) {
          showToast(`Deleted Chronosphere evaluation for ${confirmDelete.item.studentName || 'student'}.`);
          setConfirmDelete(null);
          await loadFeedback();
        }
      } else if (confirmDelete.mode === 'bulk' && selectedIds.length > 0) {
        const res = await apiFetch('/api/teacher/chronosphere-feedback/bulk-delete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ids: selectedIds }),
        });
        if (res.ok) {
          showToast(`Deleted ${selectedIds.length} Chronosphere evaluation(s).`);
          setConfirmDelete(null);
          await loadFeedback();
        }
      }
    } finally {
      setDeleting(false);
    }
  };

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (it) =>
        (it.studentName || '').toLowerCase().includes(q) ||
        (it.studentSchoolId || '').toLowerCase().includes(q) ||
        it.projectTitle.toLowerCase().includes(q) ||
        it.labTrack.toLowerCase().includes(q)
    );
  }, [items, searchQuery]);

  const stats = useMemo(() => {
    const count = filteredItems.length;
    const avgScore = count
      ? (filteredItems.reduce((acc, it) => acc + Number(it.technicalScore || 0), 0) / count).toFixed(1)
      : '—';
    const uniqueStudents = new Set(filteredItems.map((it) => it.studentId)).size;
    const trackCounts: Record<string, number> = {};
    filteredItems.forEach((it) => {
      trackCounts[it.labTrack] = (trackCounts[it.labTrack] || 0) + 1;
    });
    const topTrack = Object.entries(trackCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || 'AI & ML';
    return { count, avgScore, uniqueStudents, topTrack };
  }, [filteredItems]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#1E3A8A] dark:text-amber-400">
            <Cpu className="w-3.5 h-3.5" />
            <span>Chronosphere AI, Robotics &amp; iMac Labs</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight mt-0.5">
            Chronosphere Student Performance Feedback
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Evaluate coding, robotics, AI/ML &amp; cybersecurity projects and publish structured lab feedback to students and parents.
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            printStructuredReport(settings, {
              title: 'Chronosphere AI & Robotics Lab Performance Register',
              badge: 'CHRONOSPHERE LABS',
              subtitle: `Evaluations Listed: ${filteredItems.length}`,
              summaryFields: [
                ['Total Evaluations', String(stats.count)],
                ['Class Avg Lab Score', stats.avgScore === '—' ? '—' : `${stats.avgScore}%`],
                ['Students Evaluated', String(stats.uniqueStudents)],
                ['Primary Lab Track', stats.topTrack],
              ],
              tables: [
                {
                  columns: [
                    { label: 'Student ID' },
                    { label: 'Student Name' },
                    { label: 'Class' },
                    { label: 'Lab Track' },
                    { label: 'Project / Module' },
                    { label: 'Score', align: 'right' },
                    { label: 'Proficiency' },
                    { label: 'Mentor Comment' },
                  ],
                  rows: filteredItems.map((it) => [
                    it.studentSchoolId || '—',
                    it.studentName || '—',
                    it.className || '—',
                    it.labTrack,
                    it.projectTitle,
                    `${it.technicalScore}/100`,
                    it.proficiencyLevel,
                    it.mentorComment,
                  ]),
                },
              ],
            })
          }
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F172A] text-xs font-semibold hover:border-[#1E3A8A] shrink-0 self-start sm:self-auto"
        >
          <Printer className="w-3.5 h-3.5" />
          <span>Print Chronosphere Register</span>
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4">
          <div className="text-xs text-slate-500">Evaluations Logged</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums">{stats.count}</div>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4">
          <div className="text-xs text-slate-500">Avg Chronosphere Score</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#1E3A8A] dark:text-amber-400">
            {stats.avgScore === '—' ? '—' : `${stats.avgScore}%`}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4">
          <div className="text-xs text-slate-500">Students Evaluated</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
            {stats.uniqueStudents}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4">
          <div className="text-xs text-slate-500">Active Lab Focus</div>
          <div className="mt-1 text-sm font-bold truncate">{stats.topTrack}</div>
        </div>
      </div>

      {toastMsg && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Create / Edit Evaluation Form */}
      <form
        ref={formRef}
        onSubmit={handleSubmit}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2 text-sm font-bold">
            <Sparkles className="w-4 h-4 text-[#1E3A8A] dark:text-amber-400" />
            <span>{editingId ? 'Edit Chronosphere Lab Feedback' : 'Log Chronosphere Student Performance Feedback'}</span>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
            >
              Cancel Edit
            </button>
          )}
        </div>

        {errorMsg && (
          <div className="rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
            {errorMsg}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Class Scope</label>
            <select
              value={classFilter}
              disabled={Boolean(editingId)}
              onChange={(e) => setClassFilter(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs disabled:opacity-60"
            >
              <option value="all">All Classes</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} - {c.section}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Student</label>
            <select
              value={selectedStudentId}
              disabled={Boolean(editingId)}
              onChange={(e) => setSelectedStudentId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs disabled:opacity-60"
            >
              {roster.length === 0 && <option value="">No students in selected class</option>}
              {roster.map((st) => {
                const shiftTag =
                  st.shiftRelation === 'SHIFTED_IN'
                    ? ` [Shifted In${st.latestShift?.fromClassName ? ` from ${st.latestShift.fromClassName}` : ''}]`
                    : st.shiftRelation === 'SHIFTED_OUT'
                      ? ` [Shifted Out${st.latestShift?.toClassName ? ` to ${st.latestShift.toClassName}` : ''}]`
                      : '';
                return (
                  <option key={st.id} value={st.id}>
                    {st.fullName} ({st.schoolId}){shiftTag}
                  </option>
                );
              })}
            </select>
            {(() => {
              const sel = roster.find((st) => String(st.id) === selectedStudentId);
              if (!sel || !sel.shiftRelation || sel.shiftRelation === 'CURRENT') return null;
              return (
                <p className="text-[10px] font-semibold mt-1 text-[#1E3A8A] dark:text-amber-400">
                  {sel.shiftRelation === 'SHIFTED_IN'
                    ? `Shifted In from ${sel.latestShift?.fromClassName || 'previous section'} · Full history accessible`
                    : `Shifted Out to ${sel.latestShift?.toClassName || 'new section'} · Linked for continuity`}
                </p>
              );
            })()}
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Chronosphere Lab Track</label>
            <select
              value={labTrack}
              onChange={(e) => setLabTrack(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            >
              {CHRONOSPHERE_LAB_TRACKS.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Term / Lab Sprint</label>
            <select
              value={termLabel}
              onChange={(e) => setTermLabel(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            >
              {CHRONOSPHERE_TERMS.map((term) => (
                <option key={term} value={term}>
                  {term}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="md:col-span-2">
            <label className="block text-[11px] font-medium text-slate-500 mb-1">
              Project / Practical Module Title *
            </label>
            <input
              type="text"
              required
              value={projectTitle}
              onChange={(e) => setProjectTitle(e.target.value)}
              placeholder="e.g. Autonomous Line-Follower Rover · Vision Bot Model"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Technical Score (0–100)</label>
            <input
              type="number"
              min={0}
              max={100}
              required
              value={technicalScore}
              onChange={(e) => {
                const v = e.target.value;
                setTechnicalScore(v);
                if (!proficiencyManuallyEdited) {
                  setProficiencyLevel(suggestProficiency(Number(v) || 0));
                }
              }}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Proficiency Tier</label>
            <select
              value={proficiencyLevel}
              onChange={(e) => {
                setProficiencyLevel(e.target.value as ChronosphereProficiency);
                setProficiencyManuallyEdited(true);
              }}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            >
              <option value="Exemplary">Exemplary (90–100)</option>
              <option value="Proficient">Proficient (75–89)</option>
              <option value="Developing">Developing (55–74)</option>
              <option value="Emerging">Emerging (&lt;55)</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <RatingPicker label="Coding & Algorithmic Logic" value={codingRating} onChange={setCodingRating} />
          <RatingPicker label="Robotics & Hardware Execution" value={roboticsRating} onChange={setRoboticsRating} />
          <RatingPicker label="Innovation & Teamwork" value={innovationRating} onChange={setInnovationRating} />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Observed Strengths</label>
            <input
              type="text"
              value={strengths}
              onChange={(e) => setStrengths(e.target.value)}
              placeholder="e.g. Clean sensor calibration, structured Python functions"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Next Focus / Areas to Improve</label>
            <input
              type="text"
              value={areasToImprove}
              onChange={(e) => setAreasToImprove(e.target.value)}
              placeholder="e.g. Add edge-case validation and document circuit schematics"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            />
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-500 mb-1">
            Detailed Chronosphere Mentor Feedback *
          </label>
          <textarea
            rows={2}
            required
            value={mentorComment}
            onChange={(e) => setMentorComment(e.target.value)}
            placeholder="Write personalized performance observations visible to the student and parent..."
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
          />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving || roster.length === 0}
            className="px-5 py-2.5 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold disabled:opacity-60"
          >
            {saving
              ? 'Saving Evaluation...'
              : editingId
              ? 'Save Updated Feedback'
              : 'Publish Chronosphere Feedback'}
          </button>
        </div>
      </form>

      {/* Filter & Bulk Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter by student name, ID, track, or project..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
          />
        </div>
        <select
          value={trackFilter}
          onChange={(e) => setTrackFilter(e.target.value)}
          className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
        >
          <option value="All">All Lab Tracks</option>
          {CHRONOSPHERE_LAB_TRACKS.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </div>

      <BulkActionBar
        totalCount={filteredItems.length}
        selectedCount={selectedIds.length}
        allSelected={filteredItems.length > 0 && selectedIds.length === filteredItems.length}
        onToggleSelectAll={() =>
          setSelectedIds((prev) =>
            prev.length === filteredItems.length ? [] : filteredItems.map((it) => it.id)
          )
        }
        onClearSelection={() => setSelectedIds([])}
        onBulkDelete={() => setConfirmDelete({ mode: 'bulk' })}
        itemLabel="evaluations"
      />

      {loading ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-8 text-center text-xs text-slate-500">
          Loading Chronosphere performance evaluations...
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F172A] p-8 text-center space-y-1">
          <div className="text-sm font-bold">No Chronosphere evaluations logged yet for this filter</div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Use the form above to record Coding, Robotics, AI/ML, or Apple Lab feedback for any student in your class.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredItems.map((it) => {
            const checked = selectedIds.includes(it.id);
            return (
              <div
                key={it.id}
                className={`rounded-2xl border bg-white dark:bg-[#0F172A] p-5 space-y-3 transition-colors ${
                  checked
                    ? 'border-[#1E3A8A] dark:border-amber-400 bg-blue-50/40 dark:bg-amber-950/10'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setSelectedIds((prev) =>
                          prev.includes(it.id) ? prev.filter((x) => x !== it.id) : [...prev, it.id]
                        )
                      }
                      className="mt-1 rounded border-slate-300 accent-[#1E3A8A]"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
                        <span className="font-bold text-[#1E3A8A] dark:text-amber-400">{it.studentSchoolId}</span>
                        <span className="text-slate-400">·</span>
                        <span className="text-slate-500">{it.className}</span>
                        <span className="text-slate-400">·</span>
                        <span className="text-slate-500">{it.termLabel}</span>
                      </div>
                      <h3 className="text-sm font-bold truncate mt-0.5">{it.studentName}</h3>
                      <div className="text-xs font-semibold text-slate-700 dark:text-slate-200 mt-0.5">
                        {it.labTrack} — {it.projectTitle}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <span className="font-mono text-base font-bold text-[#1E3A8A] dark:text-amber-400 tabular-nums">
                      {it.technicalScore}/100
                    </span>
                    <span className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold ${proficiencyStyles(it.proficiencyLevel)}`}>
                      {it.proficiencyLevel}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 text-[11px]">
                  <div className="rounded-lg bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5 flex items-center justify-between">
                    <span className="text-slate-500">Coding</span>
                    <span className="font-mono font-bold">{it.codingRating}/5</span>
                  </div>
                  <div className="rounded-lg bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5 flex items-center justify-between">
                    <span className="text-slate-500">Robotics</span>
                    <span className="font-mono font-bold">{it.roboticsRating}/5</span>
                  </div>
                  <div className="rounded-lg bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5 flex items-center justify-between">
                    <span className="text-slate-500">Innovation</span>
                    <span className="font-mono font-bold">{it.innovationRating}/5</span>
                  </div>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{it.mentorComment}</p>

                {(it.strengths || it.areasToImprove) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                    {it.strengths && (
                      <div className="rounded-lg border border-emerald-200/70 dark:border-emerald-900/50 bg-emerald-50/50 dark:bg-emerald-950/20 px-2.5 py-1.5">
                        <span className="font-semibold text-emerald-700 dark:text-emerald-300">Strengths: </span>
                        <span className="text-slate-600 dark:text-slate-300">{it.strengths}</span>
                      </div>
                    )}
                    {it.areasToImprove && (
                      <div className="rounded-lg border border-amber-200/70 dark:border-amber-900/50 bg-amber-50/50 dark:bg-amber-950/20 px-2.5 py-1.5">
                        <span className="font-semibold text-amber-800 dark:text-amber-300">Next Focus: </span>
                        <span className="text-slate-600 dark:text-slate-300">{it.areasToImprove}</span>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500">
                  <span>
                    Mentor: <strong className="text-slate-700 dark:text-slate-200">{it.teacherName}</strong> ·{' '}
                    {it.updatedAt.slice(0, 10)}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => startEditing(it)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold text-slate-700 dark:text-slate-200"
                    >
                      <Edit3 className="w-3 h-3" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete({ mode: 'single', item: it })}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 font-semibold"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        busy={deleting}
        title={
          confirmDelete?.mode === 'bulk'
            ? `Delete ${selectedIds.length} Selected Evaluations?`
            : `Delete Chronosphere Feedback for ${confirmDelete?.item?.studentName || 'Student'}?`
        }
        description="This Chronosphere performance evaluation will be permanently removed from both teacher and student dashboards."
        confirmLabel={confirmDelete?.mode === 'bulk' ? `Delete ${selectedIds.length}` : 'Confirm Delete'}
        onConfirm={executeDelete}
        onCancel={() => !deleting && setConfirmDelete(null)}
      />
    </div>
  );
};

interface ChronosphereStudentPanelProps {
  settings: SchoolSettings | null;
  student: StudentRecord | null;
  items: ChronosphereFeedbackItem[];
}

export const ChronosphereStudentPanel: React.FC<ChronosphereStudentPanelProps> = ({
  settings,
  student,
  items,
}) => {
  const [selectedTrack, setSelectedTrack] = useState<string>('All');

  const evaluatedTracks = useMemo(
    () => Array.from(new Set(items.map((it) => it.labTrack))),
    [items]
  );

  const visibleItems = useMemo(
    () => (selectedTrack === 'All' ? items : items.filter((it) => it.labTrack === selectedTrack)),
    [items, selectedTrack]
  );

  const summary = useMemo(() => {
    const count = items.length;
    if (count === 0) {
      return {
        avgScore: '—',
        latestProficiency: 'Pending Evaluation',
        tracksCount: 0,
        rubricAvg: '—',
      };
    }
    const avgScore = (items.reduce((acc, it) => acc + Number(it.technicalScore || 0), 0) / count).toFixed(1);
    const rubricAvg = (
      items.reduce(
        (acc, it) => acc + (Number(it.codingRating) + Number(it.roboticsRating) + Number(it.innovationRating)) / 3,
        0
      ) / count
    ).toFixed(1);
    return {
      avgScore: `${avgScore}%`,
      latestProficiency: items[0].proficiencyLevel,
      tracksCount: evaluatedTracks.length,
      rubricAvg: `${rubricAvg} / 5`,
    };
  }, [items, evaluatedTracks]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#1E3A8A] dark:text-amber-400">
            <Cpu className="w-3.5 h-3.5" />
            <span>Chronosphere Innovation Hub · AI, Robotics &amp; iMac Labs</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight mt-0.5">
            Chronosphere Performance Feedback
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            {student ? `${student.fullName} · ${student.schoolId} · ${student.className}` : 'Student Lab Evaluations'} — coding, robotics, and mentor evaluations
          </p>
        </div>
        {student && items.length > 0 && (
          <button
            type="button"
            onClick={() =>
              printStructuredReport(settings, {
                title: `Chronosphere Performance Report — ${student.fullName}`,
                badge: 'CHRONOSPHERE LAB REPORT',
                subtitle: `${student.schoolId} · ${student.className}`,
                summaryFields: [
                  ['Student Name', student.fullName],
                  ['Avg Chronosphere Score', summary.avgScore],
                  ['Latest Proficiency', summary.latestProficiency],
                  ['Rubric Composite', summary.rubricAvg],
                ],
                tables: [
                  {
                    columns: [
                      { label: 'Term' },
                      { label: 'Lab Track' },
                      { label: 'Project' },
                      { label: 'Score', align: 'right' },
                      { label: 'Proficiency' },
                      { label: 'Mentor Feedback' },
                    ],
                    rows: items.map((it) => [
                      it.termLabel,
                      it.labTrack,
                      it.projectTitle,
                      `${it.technicalScore}/100`,
                      it.proficiencyLevel,
                      it.mentorComment,
                    ]),
                  },
                ],
              })
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold shrink-0 self-start sm:self-auto"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Chronosphere Report</span>
          </button>
        )}
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5">
          <div className="text-xs text-slate-500">Chronosphere Lab Avg</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#1E3A8A] dark:text-amber-400">
            {summary.avgScore}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">Across {items.length} project evaluation(s)</div>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5">
          <div className="text-xs text-slate-500">Current Proficiency</div>
          <div className="mt-1 text-lg font-bold">{summary.latestProficiency}</div>
          <div className="text-[11px] text-slate-400 mt-1">Latest mentor tier</div>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5">
          <div className="text-xs text-slate-500">Lab Tracks Evaluated</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
            {summary.tracksCount}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">AI, Robotics &amp; Coding</div>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5">
          <div className="text-xs text-slate-500">Skill Rubric Composite</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums">{summary.rubricAvg}</div>
          <div className="text-[11px] text-slate-400 mt-1">Logic · Hardware · Innovation</div>
        </div>
      </div>

      {evaluatedTracks.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedTrack('All')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              selectedTrack === 'All'
                ? 'bg-[#1E3A8A] text-white dark:bg-amber-400 dark:text-slate-950'
                : 'bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            All Tracks ({items.length})
          </button>
          {evaluatedTracks.map((trk) => (
            <button
              key={trk}
              type="button"
              onClick={() => setSelectedTrack(trk)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                selectedTrack === trk
                  ? 'bg-[#1E3A8A] text-white dark:bg-amber-400 dark:text-slate-950'
                  : 'bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {trk}
            </button>
          ))}
        </div>
      )}

      {visibleItems.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F172A] p-8 text-center space-y-2">
          <Cpu className="w-8 h-8 text-slate-400 mx-auto" />
          <div className="text-sm font-bold">No Chronosphere Lab Feedback Recorded Yet</div>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-lg mx-auto">
            Once your Chronosphere faculty mentor logs evaluations for AI/ML, Robotics, Cybersecurity, Python, or Apple Lab projects, your scores, skill rubrics, and detailed feedback will appear here automatically.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {visibleItems.map((it) => (
            <div
              key={it.id}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 font-semibold text-slate-700 dark:text-slate-200">
                      {it.labTrack}
                    </span>
                    <span className="font-mono text-slate-400">{it.termLabel}</span>
                    <span className="text-slate-400">·</span>
                    <span className="font-mono text-slate-400">{it.updatedAt.slice(0, 10)}</span>
                  </div>
                  <h3 className="text-base font-bold mt-1.5">{it.projectTitle}</h3>
                  <div className="text-xs text-slate-500 mt-0.5">Evaluated by {it.teacherName}</div>
                </div>
                <div className="flex sm:flex-col items-center sm:items-end gap-2 sm:gap-1 shrink-0">
                  <div className="text-2xl font-bold font-mono tabular-nums text-[#1E3A8A] dark:text-amber-400">
                    {it.technicalScore}
                    <span className="text-xs text-slate-400 font-normal">/100</span>
                  </div>
                  <span className={`px-2.5 py-0.5 rounded-md border text-[11px] font-semibold ${proficiencyStyles(it.proficiencyLevel)}`}>
                    {it.proficiencyLevel}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  { label: 'Coding & Logic', val: it.codingRating },
                  { label: 'Robotics & Hardware', val: it.roboticsRating },
                  { label: 'Innovation & Teamwork', val: it.innovationRating },
                ].map((metric) => (
                  <div key={metric.label} className="rounded-xl bg-slate-50 dark:bg-slate-900 p-3 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-600 dark:text-slate-300">{metric.label}</span>
                      <span className="font-mono font-bold text-[#1E3A8A] dark:text-amber-400">{metric.val}/5</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#1E3A8A] dark:bg-amber-400"
                        style={{ width: `${(metric.val / 5) * 100}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 p-3.5 text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                  Mentor Performance Feedback
                </div>
                {it.mentorComment}
              </div>

              {(it.strengths || it.areasToImprove) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  {it.strengths && (
                    <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/20 p-3 flex items-start gap-2">
                      <Lightbulb className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-bold text-emerald-800 dark:text-emerald-300">Key Strengths</div>
                        <p className="text-slate-600 dark:text-slate-300 mt-0.5">{it.strengths}</p>
                      </div>
                    </div>
                  )}
                  {it.areasToImprove && (
                    <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/60 dark:bg-amber-950/20 p-3 flex items-start gap-2">
                      <Wrench className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-bold text-amber-800 dark:text-amber-300">Next Focus Areas</div>
                        <p className="text-slate-600 dark:text-slate-300 mt-0.5">{it.areasToImprove}</p>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
