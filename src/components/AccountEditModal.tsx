import React, { useState } from 'react';
import { Eye, EyeOff, KeyRound, RefreshCw, Shield, UserCheck, X } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { ClassItem, PortalAccountRecord, UserRole, WingItem } from '../types';

const ROLE_OPTIONS = [
  { value: 'ADMIN', label: 'School Administrator' },
  { value: 'WING_HEAD', label: 'Campus Wing Head' },
  { value: 'TEACHER', label: 'Faculty / Class Teacher' },
  { value: 'ENROLLMENT_STAFF', label: 'Enrollment & Admissions Staff' },
  { value: 'FEE_STAFF', label: 'Fees & Accounts Staff' },
  { value: 'STUDENT', label: 'Student Login Account' },
];

interface AccountEditModalProps {
  account: PortalAccountRecord;
  classes: ClassItem[];
  wings: WingItem[];
  isSelf?: boolean;
  onClose: () => void;
  onSaved: (updated: { id: number; username: string; fullName: string; role: string }) => void;
}

export const AccountEditModal: React.FC<AccountEditModalProps> = ({
  account,
  classes,
  wings,
  isSelf = false,
  onClose,
  onSaved,
}) => {
  const [form, setForm] = useState({
    username: account.username || '',
    role: account.role || 'TEACHER',
    fullName: account.fullName || '',
    status: account.status || 'ACTIVE',
    email: account.email || '',
    phone: account.phone || '',
    designation: account.designation || '',
    department: account.department || '',
    qualification: account.qualification || '',
    joiningDate: account.joiningDate || '',
    address: account.address || '',
    notes: account.notes || '',
    assignedClassId: account.assignedClassId ? String(account.assignedClassId) : '',
    wingId: account.wingId ? String(account.wingId) : '',
    mustChangePassword: Boolean(account.mustChangePassword),
    newPassword: '',
  });
  const [showPass, setShowPass] = useState(false);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  const generatePassword = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
    const bytes = new Uint8Array(6);
    window.crypto.getRandomValues(bytes);
    let pass = 'MVA@';
    for (let i = 0; i < 6; i++) pass += chars[bytes[i] % chars.length];
    setForm((f) => ({ ...f, newPassword: pass }));
    setShowPass(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    const idRegex = form.role === 'STUDENT' ? /^[A-Za-z0-9][A-Za-z0-9 _/-]{2,39}$/ : /^[A-Za-z0-9_-]{3,40}$/;
    if (!idRegex.test(form.username.trim())) {
      setErr('Login ID must be 3–40 characters (letters, numbers, hyphens, underscores, or student admission symbols).');
      return;
    }
    if (!form.fullName.trim()) {
      setErr('Full Name is required.');
      return;
    }
    const minPwd = form.role === 'STUDENT' ? 2 : 4;
    if (form.newPassword.trim().length > 0 && form.newPassword.trim().length < minPwd) {
      setErr(`New password must be at least ${minPwd} characters (or leave blank to keep current password).`);
      return;
    }

    setSaving(true);
    try {
      const res = await apiFetch(`/api/admin/users/${account.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: form.username.trim(),
          role: form.role,
          fullName: form.fullName.trim(),
          status: form.status,
          email: form.email.trim(),
          phone: form.phone.trim(),
          designation: form.designation.trim(),
          department: form.department.trim(),
          qualification: form.qualification.trim(),
          joiningDate: form.joiningDate.trim(),
          address: form.address.trim(),
          notes: form.notes.trim(),
          assignedClassId: form.assignedClassId ? Number(form.assignedClassId) : null,
          wingId: form.wingId ? Number(form.wingId) : null,
          mustChangePassword: form.mustChangePassword,
          newPassword: form.newPassword.trim() || undefined,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErr(d.error || 'Could not update account details.');
        return;
      }
      onSaved({
        id: account.id,
        username: d.user?.username || form.username.trim(),
        fullName: d.user?.fullName || form.fullName.trim(),
        role: d.user?.role || form.role,
      });
    } finally {
      setSaving(false);
    }
  };

  const inputCls =
    'w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs';

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-3xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-6 my-8 shadow-xl space-y-4">
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-blue-50 dark:bg-slate-800 text-[#1E3A8A] dark:text-amber-400">
              <Shield className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-mono font-bold text-[#1E3A8A] dark:text-amber-400">
                {account.username} · {account.role}
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Edit Complete Account Details · {account.fullName}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {err && (
            <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-2.5 text-xs font-semibold text-rose-700 dark:text-rose-300">
              {err}
            </div>
          )}

          {/* Core Identity & Role */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-4 space-y-3">
            <div className="text-xs font-bold text-[#1E3A8A] dark:text-amber-400 uppercase tracking-wider">
              Identity, Role &amp; Account Status
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  School / Login ID *
                </label>
                <input
                  type="text"
                  required
                  value={form.username}
                  onChange={(e) => setForm({ ...form, username: e.target.value })}
                  className={`${inputCls} font-mono`}
                />
              </div>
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
                  Role {isSelf ? '(Locked for Self)' : '*'}
                </label>
                <select
                  disabled={isSelf}
                  value={form.role}
                  onChange={(e) => setForm({ ...form, role: e.target.value as UserRole })}
                  className={`${inputCls} disabled:opacity-60`}
                >
                  {ROLE_OPTIONS.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Account Status {isSelf ? '(Locked for Self)' : ''}
                </label>
                <select
                  disabled={isSelf}
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value as 'ACTIVE' | 'DISABLED' })}
                  className={`${inputCls} disabled:opacity-60`}
                >
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="DISABLED">DISABLED</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Assigned Class (Teacher / Student)
                </label>
                <select
                  value={form.assignedClassId}
                  onChange={(e) => setForm({ ...form, assignedClassId: e.target.value })}
                  className={inputCls}
                >
                  <option value="">No Assigned Class</option>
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
                  Campus Wing Assignment
                </label>
                <select
                  value={form.wingId}
                  onChange={(e) => setForm({ ...form, wingId: e.target.value })}
                  className={inputCls}
                >
                  <option value="">No Wing Assigned</option>
                  {wings.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({w.gradeRangeLabel})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Contact & Professional Details */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-4 space-y-3">
            <div className="text-xs font-bold text-[#1E3A8A] dark:text-amber-400 uppercase tracking-wider">
              Contact, Designation &amp; Profile Details
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Phone Number</label>
                <input
                  type="text"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className={`${inputCls} font-mono`}
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Email Address</label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Joining Date</label>
                <input
                  type="date"
                  value={form.joiningDate}
                  onChange={(e) => setForm({ ...form, joiningDate: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Designation</label>
                <input
                  type="text"
                  value={form.designation}
                  onChange={(e) => setForm({ ...form, designation: e.target.value })}
                  placeholder="e.g., Deputy Principal / PGT Science"
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Department</label>
                <input
                  type="text"
                  value={form.department}
                  onChange={(e) => setForm({ ...form, department: e.target.value })}
                  placeholder="e.g., Sciences / Admissions"
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Qualification</label>
                <input
                  type="text"
                  value={form.qualification}
                  onChange={(e) => setForm({ ...form, qualification: e.target.value })}
                  placeholder="e.g., M.Sc., B.Ed."
                  className={inputCls}
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Residential Address</label>
                <input
                  type="text"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  placeholder="Complete residential address"
                  className={inputCls}
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Administrative Notes / Remarks</label>
                <input
                  type="text"
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Optional staff/account notes"
                  className={inputCls}
                />
              </div>
            </div>
          </div>

          {/* Security / Password */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#1E3A8A] dark:text-amber-400 uppercase tracking-wider">
                <KeyRound className="w-3.5 h-3.5" />
                <span>Login Password &amp; Access Controls</span>
              </div>
              <span className="text-[11px] text-slate-500">
                Current: {account.hasPassword ? 'Password Assigned' : 'Pending Password'}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  New Password (leave blank to keep existing)
                </label>
                <div className="flex items-center gap-1.5">
                  <div className="relative flex-1">
                    <input
                      type={showPass ? 'text' : 'password'}
                      value={form.newPassword}
                      onChange={(e) => setForm({ ...form, newPassword: e.target.value })}
                      placeholder="Leave blank to keep existing password"
                      className={`${inputCls} pr-8 font-mono`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass((s) => !s)}
                      className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600"
                    >
                      {showPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={generatePassword}
                    className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px] font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Generate</span>
                  </button>
                </div>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer pb-2">
                <input
                  type="checkbox"
                  checked={form.mustChangePassword}
                  onChange={(e) => setForm({ ...form, mustChangePassword: e.target.checked })}
                  className="rounded border-slate-300 dark:border-slate-600 accent-[#1E3A8A]"
                />
                <span>Require password change on next login</span>
              </label>
            </div>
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
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold disabled:opacity-60"
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>{saving ? 'Saving Account...' : 'Save All Account Details'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
