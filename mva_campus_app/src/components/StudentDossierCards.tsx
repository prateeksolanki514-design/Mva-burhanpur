import React from 'react';
import {
  ArrowRightLeft,
  Bus,
  FileCheck2,
  FileText,
  HeartPulse,
  IdCard,
  MapPin,
  Users,
} from 'lucide-react';
import { StudentClassHistoryItem, StudentRecord } from '../types';

interface StudentDossierCardsProps {
  student: StudentRecord;
  classHistory?: StudentClassHistoryItem[];
  compact?: boolean;
}

const Field: React.FC<{ label: string; value?: string | number | null; mono?: boolean; span2?: boolean }> = ({
  label,
  value,
  mono,
  span2,
}) => (
  <div className={span2 ? 'sm:col-span-2' : ''}>
    <span className="text-[11px] text-slate-500 dark:text-slate-400 block">{label}</span>
    <strong className={`text-xs text-slate-900 dark:text-slate-100 break-words ${mono ? 'font-mono' : ''}`}>
      {value !== undefined && value !== null && String(value).trim() !== '' ? value : '—'}
    </strong>
  </div>
);

export const StudentDossierCards: React.FC<StudentDossierCardsProps> = ({
  student,
  classHistory,
  compact = false,
}) => {
  const docsList = (student.documentsVerified || '')
    .split(',')
    .map((d) => d.trim())
    .filter(Boolean);
  const historyRows = classHistory ?? student.classHistory ?? [];

  return (
    <div className="space-y-4">
      {/* 1. Admission, Identity & Demographics */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-4 space-y-3">
        <div className="flex items-center gap-2 text-xs font-bold text-[#1E3A8A] dark:text-amber-400 uppercase tracking-wider">
          <IdCard className="w-3.5 h-3.5" />
          <span>Admission, Academic &amp; Personal Profile</span>
        </div>
        <div className={`grid grid-cols-2 ${compact ? 'gap-2.5' : 'sm:grid-cols-3 gap-3'}`}>
          <Field label="Admission Register No." value={student.admissionNumber} mono />
          <Field label="Academic Session" value={student.academicSession || '2026-2027'} mono />
          <Field label="Admission Date & Type" value={`${student.admissionDate} · ${student.admissionType || 'Regular Admission'}`} />
          <Field label="Class & Roll Number" value={`${student.className} · Roll ${student.rollNumber}`} mono />
          <Field label="Stream & 2nd Language" value={`${student.stream || 'General'} · ${student.secondLanguage || 'Hindi'}`} />
          <Field label="Date of Birth" value={student.dob} mono />
          <Field label="Birth Place" value={student.birthPlace} />
          <Field label="Gender & Blood Group" value={`${student.gender} · ${student.bloodGroup}`} />
          <Field label="Category & Religion" value={`${student.category || 'General'} · ${student.religion || '—'}`} />
          <Field label="Mother Tongue & Nationality" value={`${student.motherTongue || 'Hindi'} · ${student.nationality || 'Indian'}`} />
          <Field label="EWS / Scholarship" value={student.ewsScholarship || 'None'} />
        </div>
      </div>

      {/* 2. Transfer Certificate (TC) & Previous Schooling */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-[#1E3A8A] dark:text-amber-400 uppercase tracking-wider">
            <FileText className="w-3.5 h-3.5" />
            <span>Transfer Certificate (TC) &amp; Previous School</span>
          </div>
          <span
            className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
              (student.tcStatus || '').includes('Pending')
                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
            }`}
          >
            {student.tcStatus || 'Not Applicable'}
          </span>
        </div>
        <div className={`grid grid-cols-2 ${compact ? 'gap-2.5' : 'sm:grid-cols-3 gap-3'}`}>
          <Field label="Previous TC / SLC Number" value={student.tcNumber} mono />
          <Field label="TC Issue Date" value={student.tcIssueDate} mono />
          <Field label="Last Class Passed" value={student.previousClassPassed} />
          <Field label="Previous School Name" value={student.previousSchool} span2 />
          <Field label="Previous Board & UDISE Code" value={`${student.previousSchoolBoard || '—'} · ${student.previousSchoolUdise || '—'}`} mono />
        </div>
      </div>

      {/* 3. Present & Permanent Address */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-4 space-y-3">
        <div className="flex items-center gap-2 text-xs font-bold text-[#1E3A8A] dark:text-amber-400 uppercase tracking-wider">
          <MapPin className="w-3.5 h-3.5" />
          <span>Present &amp; Permanent Residential Address</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="Present Residential Address" value={student.address} span2 />
          <Field label="City / Town & District" value={`${student.city || 'Burhanpur'}, ${student.district || 'Burhanpur'}`} />
          <Field label="State & PIN Code" value={`${student.state || 'Madhya Pradesh'} - ${student.pinCode || '450331'}`} mono />
          <Field label="Permanent Address" value={student.permanentAddress || student.address} span2 />
        </div>
      </div>

      {/* 4. Parents, Family & Emergency Contacts */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-4 space-y-3">
        <div className="flex items-center gap-2 text-xs font-bold text-[#1E3A8A] dark:text-amber-400 uppercase tracking-wider">
          <Users className="w-3.5 h-3.5" />
          <span>Parents, Family &amp; Emergency Contacts</span>
        </div>
        <div className={`grid grid-cols-2 ${compact ? 'gap-2.5' : 'sm:grid-cols-3 gap-3'}`}>
          <Field label="Father's Name" value={student.fatherName} />
          <Field label="Father Occupation & Qual." value={`${student.fatherOccupation || '—'} (${student.fatherQualification || '—'})`} />
          <Field label="Father Phone" value={student.fatherPhone || student.guardianPhone} mono />
          <Field label="Mother's Name" value={student.motherName} />
          <Field label="Mother Occupation & Qual." value={`${student.motherOccupation || '—'} (${student.motherQualification || '—'})`} />
          <Field label="Mother Phone" value={student.motherPhone} mono />
          <Field label="Primary SMS / Portal Phone" value={student.guardianPhone} mono />
          <Field label="Alternate Phone" value={student.alternatePhone} mono />
          <Field label="Emergency Contact" value={student.emergencyContact} />
          <Field label="Guardian Email" value={student.guardianEmail} mono span2 />
          <Field label="Annual Family Income" value={student.annualFamilyIncome} />
        </div>
      </div>

      {/* 5. Govt & Board IDs + Verified Documents */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-4 space-y-3">
        <div className="flex items-center gap-2 text-xs font-bold text-[#1E3A8A] dark:text-amber-400 uppercase tracking-wider">
          <FileCheck2 className="w-3.5 h-3.5" />
          <span>Govt / Board Identifiers &amp; Verified Documents</span>
        </div>
        <div className={`grid grid-cols-2 ${compact ? 'gap-2.5' : 'sm:grid-cols-3 gap-3'}`}>
          <Field label="APAAR ID (NEP 2020)" value={student.apaarId} mono />
          <Field label="UDISE+ PEN" value={student.penNumber} mono />
          <Field label="MP Samagra ID" value={student.samagraId} mono />
          <Field label="Aadhaar (Masked)" value={student.aadhaarMasked} mono />
          <Field label="CBSE Board Reg. No." value={student.boardRegistrationNo} mono />
        </div>
        {docsList.length > 0 && (
          <div className="pt-1">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 block mb-1.5">Submitted &amp; Verified Documents</span>
            <div className="flex flex-wrap gap-1.5">
              {docsList.map((docName) => (
                <span
                  key={docName}
                  className="text-[11px] font-medium px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300"
                >
                  {docName}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 6. Boarding / Transport & Health Profile */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-[#1E3A8A] dark:text-amber-400 uppercase tracking-wider">
            <Bus className="w-3.5 h-3.5" />
            <span>Boarding, Transport &amp; Health Vitals</span>
          </div>
          <HeartPulse className="w-3.5 h-3.5 text-rose-500" />
        </div>
        <div className={`grid grid-cols-2 ${compact ? 'gap-2.5' : 'sm:grid-cols-3 gap-3'}`}>
          <Field label="Campus Mode" value={student.studentMode || 'Day Scholar'} />
          <Field label="Hostel Wing" value={student.hostelName} />
          <Field label="Bus / Transport Route" value={student.transportRoute} />
          <Field label="Height & Weight" value={`${student.heightCm || '—'} cm · ${student.weightKg || '—'} kg`} mono />
          <Field label="Known Allergies" value={student.allergies || 'None'} />
          <Field label="Medical / Health Notes" value={student.medicalNotes} span2 />
        </div>
      </div>

      {/* 7. Class Segregation & Transfer History */}
      {historyRows.length > 0 && (
        <div className="rounded-xl border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/50 dark:bg-indigo-950/20 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-[#1E3A8A] dark:text-amber-400 uppercase tracking-wider">
              <ArrowRightLeft className="w-3.5 h-3.5" />
              <span>Class Segregation &amp; Transfer History ({historyRows.length})</span>
            </div>
            <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
              Previous Records Preserved
            </span>
          </div>
          <div className="space-y-2">
            {historyRows.map((h) => (
              <div
                key={h.id}
                className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-3 text-xs space-y-1.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {h.fromClassName} <span className="font-mono text-slate-500">(Roll {h.fromRollNumber})</span>
                    {' → '}
                    <span className="text-[#1E3A8A] dark:text-amber-400">
                      {h.toClassName} <span className="font-mono">(Roll {h.toRollNumber})</span>
                    </span>
                  </span>
                  <span className="font-mono text-[11px] text-slate-500">
                    {h.shiftedAt ? String(h.shiftedAt).slice(0, 10) : '—'}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                  <span>
                    Reason: <strong>{h.reason}</strong>
                  </span>
                  {h.prevAttendanceRate && (
                    <span>
                      Prior Attendance: <strong className="font-mono">{h.prevAttendanceRate}</strong>
                    </span>
                  )}
                  {h.prevAvgScore && (
                    <span>
                      Prior Avg Score: <strong className="font-mono">{h.prevAvgScore}</strong>
                    </span>
                  )}
                  <span>
                    By: <strong className="font-mono">{h.shiftedByUsername || 'Staff'}</strong>
                  </span>
                </div>
                {h.notes && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 italic">{h.notes}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
