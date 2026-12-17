import React, { useEffect, useState } from 'react';
import {
  ArrowRightLeft,
  Bus,
  CheckCircle2,
  FileText,
  History,
  IdCard,
  MapPin,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { MVA_HOSTEL_OPTIONS } from '../lib/mvaOfficialData';
import { ClassItem, StudentClassHistoryItem, StudentRecord } from '../types';

type EditTabId = 'identity' | 'tc' | 'address' | 'parents' | 'govt_health' | 'history';

const SHIFT_REASONS = [
  'Section Segregation',
  'Academic Promotion',
  'Stream Change',
  'Wing Transfer',
  'Parent Request',
  'Administrative Reassignment',
];

const DOC_OPTIONS = [
  'Birth Certificate',
  'Previous TC',
  'Report Card / Marksheet',
  'Aadhaar Card',
  'Samagra ID',
  'Passport Photos',
  'Caste / Income Certificate',
];

interface StudentEditModalProps {
  student: StudentRecord;
  classes: ClassItem[];
  allowClassChange?: boolean;
  inline?: boolean;
  onClose: () => void;
  onSaved: (result: {
    shifted: boolean;
    studentName: string;
    fromClass?: string;
    toClass?: string;
  }) => void;
}

export const StudentEditModal: React.FC<StudentEditModalProps> = ({
  student,
  classes,
  allowClassChange = true,
  inline = false,
  onClose,
  onSaved,
}) => {
  const [tab, setTab] = useState<EditTabId>('identity');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const [history, setHistory] = useState<StudentClassHistoryItem[]>(student.classHistory || []);
  const [historyLoading, setHistoryLoading] = useState(true);

  const [form, setForm] = useState({
    schoolId: student.schoolId || '',
    admissionNumber: student.admissionNumber || '',
    academicSession: student.academicSession || '2026-2027',
    fullName: student.fullName || '',
    classId: String(student.classId || (classes[0]?.id ?? '')),
    rollNumber: String(student.rollNumber ?? 1),
    dob: student.dob || '',
    birthPlace: student.birthPlace || '',
    admissionDate: student.admissionDate || '',
    admissionType: student.admissionType || 'Regular Admission',
    gender: student.gender || 'Male',
    bloodGroup: student.bloodGroup || 'O+',
    nationality: student.nationality || 'Indian',
    religion: student.religion || 'Hindu',
    category: student.category || 'General',
    motherTongue: student.motherTongue || 'Hindi',
    stream: student.stream || 'General',
    secondLanguage: student.secondLanguage || 'Hindi',
    status: student.status || 'ACTIVE',
    portalEnabled: student.portalAccountStatus !== 'DISABLED',

    tcStatus: student.tcStatus || 'Not Applicable',
    tcNumber: student.tcNumber || '',
    tcIssueDate: student.tcIssueDate || '',
    previousSchool: student.previousSchool || '',
    previousSchoolBoard: student.previousSchoolBoard || 'CBSE',
    previousSchoolUdise: student.previousSchoolUdise || '',
    previousClassPassed: student.previousClassPassed || '',
    documentsVerified: student.documentsVerified || '',

    address: student.address || '',
    city: student.city || 'Burhanpur',
    district: student.district || 'Burhanpur',
    state: student.state || 'Madhya Pradesh',
    pinCode: student.pinCode || '450331',
    permanentAddress: student.permanentAddress || student.address || '',

    fatherName: student.fatherName || '',
    fatherOccupation: student.fatherOccupation || '',
    fatherQualification: student.fatherQualification || '',
    fatherPhone: student.fatherPhone || '',
    motherName: student.motherName || '',
    motherOccupation: student.motherOccupation || '',
    motherQualification: student.motherQualification || '',
    motherPhone: student.motherPhone || '',
    guardianPhone: student.guardianPhone || '',
    alternatePhone: student.alternatePhone || '',
    emergencyContact: student.emergencyContact || '',
    guardianEmail: student.guardianEmail || '',
    annualFamilyIncome: student.annualFamilyIncome || '',

    apaarId: student.apaarId || '',
    penNumber: student.penNumber || '',
    samagraId: student.samagraId || '',
    aadhaarMasked: student.aadhaarMasked || '',
    boardRegistrationNo: student.boardRegistrationNo || '',
    ewsScholarship: student.ewsScholarship || 'None',
    studentMode: student.studentMode || 'Day Scholar',
    hostelName: student.hostelName || 'None (Day Scholar)',
    transportRoute: student.transportRoute || 'Self / Parent Drop',
    heightCm: student.heightCm || '',
    weightKg: student.weightKg || '',
    allergies: student.allergies || 'None',
    medicalNotes: student.medicalNotes || '',

    shiftReason: 'Section Segregation',
    shiftNotes: '',
    autoAssignRoll: true,
  });

  useEffect(() => {
    let active = true;
    const loadHistory = async () => {
      setHistoryLoading(true);
      try {
        const res = await apiFetch(`/api/admin/students/${student.id}/class-history`);
        if (res.ok && active) {
          const d = await res.json();
          setHistory(Array.isArray(d) ? d : d?.history || []);
        }
      } finally {
        if (active) setHistoryLoading(false);
      }
    };
    loadHistory();
    return () => {
      active = false;
    };
  }, [student.id]);

  const classChanged = Number(form.classId) !== Number(student.classId);
  const selectedTargetClass = classes.find((c) => Number(c.id) === Number(form.classId));

  const toggleDoc = (docLabel: string) => {
    const list = form.documentsVerified
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const next = list.includes(docLabel) ? list.filter((d) => d !== docLabel) : [...list, docLabel];
    setForm({ ...form, documentsVerified: next.join(', ') });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    if (!form.fullName.trim()) {
      setErr('Student full name is required.');
      return;
    }
    if (!/^[A-Za-z0-9][A-Za-z0-9 _/-]{2,39}$/.test(form.schoolId.trim())) {
      setErr('Student Login / Admission No. must be 3–40 characters (letters, numbers, spaces, slashes, hyphens, underscores).');
      return;
    }
    setSaving(true);
    try {
      const res = await apiFetch(`/api/admin/students/${student.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          schoolId: form.schoolId.trim(),
          fullName: form.fullName.trim(),
          classId: Number(form.classId),
          rollNumber: Number(form.rollNumber) || 1,
          portalAccountStatus: form.portalEnabled ? 'ACTIVE' : 'DISABLED',
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErr(d.error || 'Could not update student record.');
        return;
      }
      onSaved({
        shifted: Boolean(d.classChanged ?? d.shifted),
        studentName: form.fullName.trim(),
        fromClass: student.className,
        toClass: selectedTargetClass
          ? `${selectedTargetClass.name} - ${selectedTargetClass.section}`
          : undefined,
      });
    } finally {
      setSaving(false);
    }
  };

  const tabs: Array<{ id: EditTabId; label: string; icon: React.ReactNode }> = [
    { id: 'identity', label: '1. Identity, Class & Status', icon: <IdCard className="w-3.5 h-3.5" /> },
    { id: 'tc', label: '2. TC & Docs', icon: <FileText className="w-3.5 h-3.5" /> },
    { id: 'address', label: '3. Addresses', icon: <MapPin className="w-3.5 h-3.5" /> },
    { id: 'parents', label: '4. Parents & Family', icon: <Users className="w-3.5 h-3.5" /> },
    { id: 'govt_health', label: '5. Govt IDs, Hostel & Health', icon: <Bus className="w-3.5 h-3.5" /> },
    { id: 'history', label: `6. Class History (${history.length})`, icon: <History className="w-3.5 h-3.5" /> },
  ];

  const inputCls =
    'w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs';

  return (
    <div
      className={
        inline
          ? 'w-full'
          : 'fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto'
      }
    >
      <div
        className={`w-full ${
          inline
            ? 'rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4 sm:p-6 space-y-4'
            : 'max-w-4xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-6 my-8 shadow-xl space-y-4'
        }`}
      >
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-bold text-[#1E3A8A] dark:text-amber-400">
                {student.schoolId}
              </span>
              <span className="text-xs text-slate-400">·</span>
              <span className="text-xs text-slate-500">{student.className}</span>
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Edit Complete Student Account &amp; Dossier · {student.fullName}
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Edit every student profile detail, portal status, or shift/segregate class with full academic data preservation.
            </p>
          </div>
          {!inline && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-1 border-b border-slate-200 dark:border-slate-800">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-colors ${
                tab === t.id
                  ? 'border-[#1E3A8A] text-[#1E3A8A] dark:border-amber-400 dark:text-amber-400'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </div>

        {err && (
          <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-2.5 text-xs font-semibold text-rose-700 dark:text-rose-300">
            {err}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {tab === 'identity' && (
            <div className="space-y-4">
              {/* Inline Class Segregation / Change Banner */}
              <div
                className={`rounded-xl border p-3.5 space-y-3 ${
                  classChanged
                    ? 'border-amber-300 dark:border-amber-700 bg-amber-50/70 dark:bg-amber-950/30'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#1E3A8A] dark:text-amber-400">
                    <ArrowRightLeft className="w-4 h-4" />
                    <span>Class Assignment &amp; Segregation</span>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Prior marks, attendance, fees &amp; remarks stay saved on class shift
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      Class &amp; Section *
                    </label>
                    <select
                      value={form.classId}
                      disabled={!allowClassChange}
                      onChange={(e) => setForm({ ...form, classId: e.target.value })}
                      className={`${inputCls} disabled:opacity-60 disabled:cursor-not-allowed`}
                    >
                      {classes.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} - {c.section}
                          {c.wingName ? ` (${c.wingName})` : ''}
                        </option>
                      ))}
                    </select>
                    {!allowClassChange && (
                      <p className="text-[10px] text-slate-400 mt-1">
                        Section shifts are managed by Wing Head, Enrollment Staff, or Admin.
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      Roll Number *
                    </label>
                    <input
                      type="number"
                      min={1}
                      required
                      disabled={classChanged && form.autoAssignRoll}
                      value={form.rollNumber}
                      onChange={(e) => setForm({ ...form, rollNumber: e.target.value })}
                      className={`${inputCls} font-mono disabled:opacity-60`}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      Stream &amp; 2nd Language
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={form.stream}
                        onChange={(e) => setForm({ ...form, stream: e.target.value })}
                        placeholder="Stream"
                        className={inputCls}
                      />
                      <input
                        type="text"
                        value={form.secondLanguage}
                        onChange={(e) => setForm({ ...form, secondLanguage: e.target.value })}
                        placeholder="2nd Lang"
                        className={inputCls}
                      />
                    </div>
                  </div>
                </div>

                {classChanged && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-amber-200 dark:border-amber-800/60">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                        Segregation / Shift Reason
                      </label>
                      <select
                        value={form.shiftReason}
                        onChange={(e) => setForm({ ...form, shiftReason: e.target.value })}
                        className={inputCls}
                      >
                        {SHIFT_REASONS.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                        Transfer Remarks
                      </label>
                      <input
                        type="text"
                        value={form.shiftNotes}
                        onChange={(e) => setForm({ ...form, shiftNotes: e.target.value })}
                        placeholder="Optional note recorded in transfer log..."
                        className={inputCls}
                      />
                    </div>
                    <div className="flex items-end pb-1.5">
                      <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={form.autoAssignRoll}
                          onChange={(e) => setForm({ ...form, autoAssignRoll: e.target.checked })}
                          className="rounded border-slate-300 dark:border-slate-600 accent-[#1E3A8A]"
                        />
                        <span>Auto-assign next roll in new class</span>
                      </label>
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.fullName}
                    onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Student Login ID (School ID) *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.schoolId}
                    onChange={(e) => setForm({ ...form, schoolId: e.target.value })}
                    className={`${inputCls} font-mono`}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Admission Register No.
                  </label>
                  <input
                    type="text"
                    value={form.admissionNumber}
                    onChange={(e) => setForm({ ...form, admissionNumber: e.target.value })}
                    className={`${inputCls} font-mono`}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Academic Session
                  </label>
                  <input
                    type="text"
                    value={form.academicSession}
                    onChange={(e) => setForm({ ...form, academicSession: e.target.value })}
                    className={`${inputCls} font-mono`}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Admission Date
                  </label>
                  <input
                    type="date"
                    value={form.admissionDate}
                    onChange={(e) => setForm({ ...form, admissionDate: e.target.value })}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Admission Type
                  </label>
                  <select
                    value={form.admissionType}
                    onChange={(e) => setForm({ ...form, admissionType: e.target.value })}
                    className={inputCls}
                  >
                    <option>Regular Admission</option>
                    <option>Transfer Admission</option>
                    <option>RTE Quota</option>
                    <option>Scholarship / Merit</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Date of Birth
                  </label>
                  <input
                    type="date"
                    value={form.dob}
                    onChange={(e) => setForm({ ...form, dob: e.target.value })}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Place of Birth
                  </label>
                  <input
                    type="text"
                    value={form.birthPlace}
                    onChange={(e) => setForm({ ...form, birthPlace: e.target.value })}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Gender &amp; Blood Group
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={form.gender}
                      onChange={(e) => setForm({ ...form, gender: e.target.value })}
                      className={inputCls}
                    >
                      <option>Male</option>
                      <option>Female</option>
                      <option>Other</option>
                    </select>
                    <select
                      value={form.bloodGroup}
                      onChange={(e) => setForm({ ...form, bloodGroup: e.target.value })}
                      className={inputCls}
                    >
                      {['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'].map((bg) => (
                        <option key={bg}>{bg}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Category &amp; Religion
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={form.category}
                      onChange={(e) => setForm({ ...form, category: e.target.value })}
                      className={inputCls}
                    />
                    <input
                      type="text"
                      value={form.religion}
                      onChange={(e) => setForm({ ...form, religion: e.target.value })}
                      className={inputCls}
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Mother Tongue &amp; Nationality
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={form.motherTongue}
                      onChange={(e) => setForm({ ...form, motherTongue: e.target.value })}
                      className={inputCls}
                    />
                    <input
                      type="text"
                      value={form.nationality}
                      onChange={(e) => setForm({ ...form, nationality: e.target.value })}
                      className={inputCls}
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Record Status &amp; Portal Login
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={form.status}
                      onChange={(e) => setForm({ ...form, status: e.target.value })}
                      className={inputCls}
                    >
                      <option value="ACTIVE">ACTIVE</option>
                      <option value="INACTIVE">INACTIVE</option>
                      <option value="TRANSFERRED">TRANSFERRED</option>
                    </select>
                    <select
                      value={form.portalEnabled ? 'ACTIVE' : 'DISABLED'}
                      onChange={(e) => setForm({ ...form, portalEnabled: e.target.value === 'ACTIVE' })}
                      className={inputCls}
                    >
                      <option value="ACTIVE">Portal On</option>
                      <option value="DISABLED">Portal Off</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'tc' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">TC Status</label>
                  <select
                    value={form.tcStatus}
                    onChange={(e) => setForm({ ...form, tcStatus: e.target.value })}
                    className={inputCls}
                  >
                    <option>Not Applicable</option>
                    <option>Submitted &amp; Verified</option>
                    <option>Pending Submission</option>
                    <option>Internal Promotion</option>
                    <option>Issued by MVA</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">TC / SLC Number</label>
                  <input
                    type="text"
                    value={form.tcNumber}
                    onChange={(e) => setForm({ ...form, tcNumber: e.target.value })}
                    className={`${inputCls} font-mono`}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">TC Issue Date</label>
                  <input
                    type="date"
                    value={form.tcIssueDate}
                    onChange={(e) => setForm({ ...form, tcIssueDate: e.target.value })}
                    className={inputCls}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Previous School Name</label>
                  <input
                    type="text"
                    value={form.previousSchool}
                    onChange={(e) => setForm({ ...form, previousSchool: e.target.value })}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Previous Board</label>
                  <input
                    type="text"
                    value={form.previousSchoolBoard}
                    onChange={(e) => setForm({ ...form, previousSchoolBoard: e.target.value })}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Previous School UDISE</label>
                  <input
                    type="text"
                    value={form.previousSchoolUdise}
                    onChange={(e) => setForm({ ...form, previousSchoolUdise: e.target.value })}
                    className={`${inputCls} font-mono`}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Last Class Passed</label>
                  <input
                    type="text"
                    value={form.previousClassPassed}
                    onChange={(e) => setForm({ ...form, previousClassPassed: e.target.value })}
                    className={inputCls}
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1.5">
                  Verified Documents Checklist
                </label>
                <div className="flex flex-wrap gap-2 mb-2">
                  {DOC_OPTIONS.map((doc) => {
                    const checked = form.documentsVerified
                      .split(',')
                      .map((s) => s.trim())
                      .includes(doc);
                    return (
                      <button
                        key={doc}
                        type="button"
                        onClick={() => toggleDoc(doc)}
                        className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors ${
                          checked
                            ? 'border-[#1E3A8A] bg-blue-50 text-[#1E3A8A] dark:border-amber-400 dark:bg-amber-950/40 dark:text-amber-300'
                            : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {checked ? '✓ ' : ''}
                        {doc}
                      </button>
                    );
                  })}
                </div>
                <input
                  type="text"
                  value={form.documentsVerified}
                  onChange={(e) => setForm({ ...form, documentsVerified: e.target.value })}
                  placeholder="Comma-separated documents list"
                  className={inputCls}
                />
              </div>
            </div>
          )}

          {tab === 'address' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Present Residential Address
                </label>
                <input
                  type="text"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">City / Town</label>
                <input
                  type="text"
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">District</label>
                <input
                  type="text"
                  value={form.district}
                  onChange={(e) => setForm({ ...form, district: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">State</label>
                <input
                  type="text"
                  value={form.state}
                  onChange={(e) => setForm({ ...form, state: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">PIN Code</label>
                <input
                  type="text"
                  value={form.pinCode}
                  onChange={(e) => setForm({ ...form, pinCode: e.target.value })}
                  className={`${inputCls} font-mono`}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Permanent Residential Address
                </label>
                <input
                  type="text"
                  value={form.permanentAddress}
                  onChange={(e) => setForm({ ...form, permanentAddress: e.target.value })}
                  className={inputCls}
                />
              </div>
            </div>
          )}

          {tab === 'parents' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Father Name</label>
                <input
                  type="text"
                  value={form.fatherName}
                  onChange={(e) => setForm({ ...form, fatherName: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Father Occupation</label>
                <input
                  type="text"
                  value={form.fatherOccupation}
                  onChange={(e) => setForm({ ...form, fatherOccupation: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Father Qualification</label>
                <input
                  type="text"
                  value={form.fatherQualification}
                  onChange={(e) => setForm({ ...form, fatherQualification: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Father Phone</label>
                <input
                  type="text"
                  value={form.fatherPhone}
                  onChange={(e) => setForm({ ...form, fatherPhone: e.target.value })}
                  className={`${inputCls} font-mono`}
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Mother Name</label>
                <input
                  type="text"
                  value={form.motherName}
                  onChange={(e) => setForm({ ...form, motherName: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Mother Occupation</label>
                <input
                  type="text"
                  value={form.motherOccupation}
                  onChange={(e) => setForm({ ...form, motherOccupation: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Mother Qualification</label>
                <input
                  type="text"
                  value={form.motherQualification}
                  onChange={(e) => setForm({ ...form, motherQualification: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Mother Phone</label>
                <input
                  type="text"
                  value={form.motherPhone}
                  onChange={(e) => setForm({ ...form, motherPhone: e.target.value })}
                  className={`${inputCls} font-mono`}
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Primary Guardian Phone</label>
                <input
                  type="text"
                  value={form.guardianPhone}
                  onChange={(e) => setForm({ ...form, guardianPhone: e.target.value })}
                  className={`${inputCls} font-mono`}
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Alternate Phone</label>
                <input
                  type="text"
                  value={form.alternatePhone}
                  onChange={(e) => setForm({ ...form, alternatePhone: e.target.value })}
                  className={`${inputCls} font-mono`}
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Emergency Contact</label>
                <input
                  type="text"
                  value={form.emergencyContact}
                  onChange={(e) => setForm({ ...form, emergencyContact: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Annual Family Income</label>
                <input
                  type="text"
                  value={form.annualFamilyIncome}
                  onChange={(e) => setForm({ ...form, annualFamilyIncome: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Guardian Email</label>
                <input
                  type="email"
                  value={form.guardianEmail}
                  onChange={(e) => setForm({ ...form, guardianEmail: e.target.value })}
                  className={inputCls}
                />
              </div>
            </div>
          )}

          {tab === 'govt_health' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">APAAR ID (NEP 2020)</label>
                <input
                  type="text"
                  value={form.apaarId}
                  onChange={(e) => setForm({ ...form, apaarId: e.target.value })}
                  className={`${inputCls} font-mono`}
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">UDISE+ PEN</label>
                <input
                  type="text"
                  value={form.penNumber}
                  onChange={(e) => setForm({ ...form, penNumber: e.target.value })}
                  className={`${inputCls} font-mono`}
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">MP Samagra ID</label>
                <input
                  type="text"
                  value={form.samagraId}
                  onChange={(e) => setForm({ ...form, samagraId: e.target.value })}
                  className={`${inputCls} font-mono`}
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Aadhaar (Masked)</label>
                <input
                  type="text"
                  value={form.aadhaarMasked}
                  onChange={(e) => setForm({ ...form, aadhaarMasked: e.target.value })}
                  placeholder="XXXX-XXXX-1234"
                  className={`${inputCls} font-mono`}
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">CBSE Board Reg. No.</label>
                <input
                  type="text"
                  value={form.boardRegistrationNo}
                  onChange={(e) => setForm({ ...form, boardRegistrationNo: e.target.value })}
                  className={`${inputCls} font-mono`}
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">EWS / Scholarship</label>
                <input
                  type="text"
                  value={form.ewsScholarship}
                  onChange={(e) => setForm({ ...form, ewsScholarship: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Campus Mode</label>
                <select
                  value={form.studentMode}
                  onChange={(e) => setForm({ ...form, studentMode: e.target.value })}
                  className={inputCls}
                >
                  <option>Day Scholar</option>
                  <option>Hostel Boarder</option>
                  <option>Day Boarder</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Hostel Wing</label>
                <select
                  value={form.hostelName}
                  onChange={(e) => setForm({ ...form, hostelName: e.target.value })}
                  className={inputCls}
                >
                  {!MVA_HOSTEL_OPTIONS.includes(form.hostelName) && form.hostelName && (
                    <option value={form.hostelName}>{form.hostelName}</option>
                  )}
                  {MVA_HOSTEL_OPTIONS.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Transport Route</label>
                <input
                  type="text"
                  value={form.transportRoute}
                  onChange={(e) => setForm({ ...form, transportRoute: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Height (cm)</label>
                <input
                  type="text"
                  value={form.heightCm}
                  onChange={(e) => setForm({ ...form, heightCm: e.target.value })}
                  className={`${inputCls} font-mono`}
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Weight (kg)</label>
                <input
                  type="text"
                  value={form.weightKg}
                  onChange={(e) => setForm({ ...form, weightKg: e.target.value })}
                  className={`${inputCls} font-mono`}
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Known Allergies</label>
                <input
                  type="text"
                  value={form.allergies}
                  onChange={(e) => setForm({ ...form, allergies: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Medical / Health Notes</label>
                <input
                  type="text"
                  value={form.medicalNotes}
                  onChange={(e) => setForm({ ...form, medicalNotes: e.target.value })}
                  className={inputCls}
                />
              </div>
            </div>
          )}

          {tab === 'history' && (
            <div className="space-y-3">
              <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 p-3 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  Every class segregation or shift preserves the student ID, prior marks, attendance registers, fee invoices, and faculty remarks automatically.
                </span>
              </div>
              {historyLoading ? (
                <div className="py-6 text-center text-xs text-slate-500">Loading class history...</div>
              ) : history.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500 border border-dashed border-slate-300 dark:border-slate-700 rounded-xl">
                  No class shifts or segregations recorded for this student yet.
                </div>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {history.map((h) => (
                    <div
                      key={h.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-3 text-xs space-y-1"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {h.fromClassName} (Roll {h.fromRollNumber}) →{' '}
                          <span className="text-[#1E3A8A] dark:text-amber-400">
                            {h.toClassName} (Roll {h.toRollNumber})
                          </span>
                        </span>
                        <span className="font-mono text-[11px] text-slate-500">
                          {h.shiftedAt ? String(h.shiftedAt).slice(0, 16).replace('T', ' ') : ''}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                        <span>Reason: <strong>{h.reason}</strong></span>
                        {h.prevAttendanceRate && <span>Prior Attendance: <strong>{h.prevAttendanceRate}</strong></span>}
                        {h.prevAvgScore && <span>Prior Avg Score: <strong>{h.prevAvgScore}</strong></span>}
                        <span>By: <strong className="font-mono">{h.shiftedByUsername}</strong></span>
                      </div>
                      {h.notes && <p className="text-[11px] text-slate-500 italic">{h.notes}</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <span className="text-[11px] text-slate-500">
              {classChanged
                ? `Will shift class to ${selectedTargetClass ? `${selectedTargetClass.name} - ${selectedTargetClass.section}` : 'selected class'} and log transfer history.`
                : 'Changes update the student record and linked login profile.'}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold disabled:opacity-60"
              >
                {saving
                  ? 'Saving Record...'
                  : classChanged
                  ? 'Save Details & Shift Class'
                  : 'Save Complete Student Record'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

interface ShiftClassModalProps {
  students: StudentRecord[];
  classes: ClassItem[];
  onClose: () => void;
  onShifted: (summary: { count: number; targetClassName: string }) => void;
}

export const ShiftClassModal: React.FC<ShiftClassModalProps> = ({
  students,
  classes,
  onClose,
  onShifted,
}) => {
  const isBulk = students.length > 1;
  const firstStudent = students[0];
  const defaultTarget =
    classes.find((c) => !isBulk && c.id !== firstStudent?.classId) || classes[0];

  const [targetClassId, setTargetClassId] = useState(String(defaultTarget?.id ?? ''));
  const [reason, setReason] = useState('Section Segregation');
  const [notes, setNotes] = useState('');
  const [autoRoll, setAutoRoll] = useState(true);
  const [rollNumber, setRollNumber] = useState(String(firstStudent?.rollNumber ?? 1));
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState('');

  if (students.length === 0) return null;

  const targetClass = classes.find((c) => Number(c.id) === Number(targetClassId));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    if (!targetClassId) {
      setErr('Please choose a destination class.');
      return;
    }
    setSubmitting(true);
    try {
      if (isBulk) {
        const res = await apiFetch('/api/admin/students/bulk-shift-class', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ids: students.map((s) => s.id),
            targetClassId: Number(targetClassId),
            reason,
            notes,
          }),
        });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) {
          setErr(d.error || 'Could not bulk shift selected students.');
          return;
        }
        onShifted({
          count: d.shiftedCount ?? students.length,
          targetClassName:
            d.targetClassName ||
            (targetClass ? `${targetClass.name} - ${targetClass.section}` : 'Target Class'),
        });
      } else {
        const res = await apiFetch(`/api/admin/students/${firstStudent.id}/shift-class`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            targetClassId: Number(targetClassId),
            reason,
            notes,
            autoRoll,
            newRollNumber: autoRoll ? undefined : Number(rollNumber) || 1,
          }),
        });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) {
          setErr(d.error || 'Could not shift student to target class.');
          return;
        }
        onShifted({
          count: 1,
          targetClassName:
            d.toClassName ||
            (targetClass ? `${targetClass.name} - ${targetClass.section}` : 'Target Class'),
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-6 shadow-xl space-y-4">
        <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <ArrowRightLeft className="w-4 h-4 text-[#1E3A8A] dark:text-amber-400" />
            <div>
              <h3 className="text-sm font-bold">
                {isBulk
                  ? `Bulk Shift / Segregate ${students.length} Students`
                  : `Shift / Segregate Class · ${firstStudent.fullName}`}
              </h3>
              <p className="text-[11px] text-slate-500">
                {isBulk
                  ? 'Move all selected students to a destination section cleanly.'
                  : `Current Class: ${firstStudent.className} (Roll ${firstStudent.rollNumber})`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 p-3 text-xs text-emerald-800 dark:text-emerald-300 flex items-start gap-2">
          <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            All prior attendance logs, exam marks, fee invoices, teacher remarks, activities, and login credentials remain safely preserved with an audit history record.
          </span>
        </div>

        {isBulk && (
          <div className="max-h-28 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-2.5 space-y-1 text-xs">
            {students.map((st) => (
              <div key={st.id} className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-800 dark:text-slate-100">
                  {st.fullName}{' '}
                  <span className="font-mono text-[11px] text-[#1E3A8A] dark:text-amber-400">
                    ({st.schoolId})
                  </span>
                </span>
                <span className="text-[11px] text-slate-500 font-mono">{st.className}</span>
              </div>
            ))}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          {err && (
            <div className="rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
              {err}
            </div>
          )}

          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">
              Destination Class &amp; Section *
            </label>
            <select
              required
              value={targetClassId}
              onChange={(e) => setTargetClassId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} - {c.section}
                  {c.wingName ? ` (${c.wingName})` : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">
              Segregation / Transfer Reason *
            </label>
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            >
              {SHIFT_REASONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          {!isBulk && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer pb-2">
                <input
                  type="checkbox"
                  checked={autoRoll}
                  onChange={(e) => setAutoRoll(e.target.checked)}
                  className="rounded border-slate-300 dark:border-slate-600 accent-[#1E3A8A]"
                />
                <span>Auto-assign next Roll No.</span>
              </label>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Manual Roll No.
                </label>
                <input
                  type="number"
                  min={1}
                  disabled={autoRoll}
                  value={rollNumber}
                  onChange={(e) => setRollNumber(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono disabled:opacity-50"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">
              Transfer Notes (Optional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g., Shifted to Section B for balanced house/section allocation"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold disabled:opacity-60"
            >
              <ArrowRightLeft className="w-3.5 h-3.5" />
              <span>
                {submitting
                  ? 'Shifting...'
                  : isBulk
                  ? `Shift ${students.length} Students`
                  : 'Confirm Class Shift'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
