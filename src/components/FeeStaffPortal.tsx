import React, { useEffect, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Landmark,
  Megaphone,
  Plus,
  Printer,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { MVA_OFFICIAL_FEE_PRESETS_2027_28 } from '../lib/mvaOfficialData';
import { printFeeReceipt, printStructuredReport } from '../lib/printDocuments';
import { AuthUser, ClassItem, FeeInvoice, SchoolSettings } from '../types';
import { BulkActionBar } from './BulkActionBar';
import { ConfirmDialog } from './ConfirmDialog';
import { MvaCampusGuideView } from './MvaCampusGuideView';
import { NavTab, PortalLayout } from './PortalLayout';
import { NoticeBoardView, SchoolCalendarView } from './SharedCampusViews';

interface FeeStaffPortalProps {
  user: AuthUser;
  settings: SchoolSettings | null;
  onLogout: () => void;
  darkMode: boolean;
  onToggleDark: () => void;
  externalTabRequest?: { tab: string; searchTerm?: string; nonce: number } | null;
}

export const FeeStaffPortal: React.FC<FeeStaffPortalProps> = ({
  user,
  settings,
  onLogout,
  darkMode,
  onToggleDark,
  externalTabRequest,
}) => {
  const [activeTab, setActiveTab] = useState('fees');
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [feesList, setFeesList] = useState<FeeInvoice[]>([]);
  const [feeSummary, setFeeSummary] = useState({
    collected: 0,
    pending: 0,
    pendingVerifications: 0,
  });
  const [feeTotal, setFeeTotal] = useState(0);
  const [feePage, setFeePage] = useState(1);
  const [feeTotalPages, setFeeTotalPages] = useState(1);
  const [feeLimit, setFeeLimit] = useState(25);
  const [feeStatusFilter, setFeeStatusFilter] = useState('All Statuses');
  const [feeSearch, setFeeSearch] = useState('');
  const [loading, setLoading] = useState(false);

  const [newFeeForm, setNewFeeForm] = useState({
    classId: '',
    title: 'Term Tuition Fee',
    category: 'Tuition',
    amount: '4500',
    dueDate: '2026-12-25',
  });
  const [issuing, setIssuing] = useState(false);
  const [reconcilingFeeId, setReconcilingFeeId] = useState<number | null>(null);
  const [payingFeeId, setPayingFeeId] = useState<number | null>(null);
  const [selectedFeeIds, setSelectedFeeIds] = useState<number[]>([]);
  const [confirmFeeDelete, setConfirmFeeDelete] = useState<{ mode: 'single' | 'bulk'; fee?: FeeInvoice } | null>(null);
  const [deletingFee, setDeletingFee] = useState(false);
  const [toast, setToast] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (externalTabRequest) {
      setActiveTab(externalTabRequest.tab);
      if (externalTabRequest.searchTerm) {
        setFeeSearch(externalTabRequest.searchTerm);
        setFeePage(1);
      }
    }
  }, [externalTabRequest]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  const loadClasses = async () => {
    try {
      const res = await apiFetch('/api/admin/classes');
      if (res.ok) {
        const cls: ClassItem[] = await res.json();
        setClasses(cls);
        if (cls.length > 0 && !newFeeForm.classId) {
          setNewFeeForm((f) => ({ ...f, classId: String(cls[0].id) }));
        }
      }
    } catch {
      // ignore
    }
  };

  const loadFees = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        status: feeStatusFilter,
        search: feeSearch,
        page: String(feePage),
        limit: String(feeLimit),
      });
      const res = await apiFetch(`/api/admin/fees?${qs.toString()}`);
      if (res.ok) {
        const d = await res.json();
        setFeesList(d.fees || []);
        setFeeTotal(d.total || 0);
        setFeeTotalPages(d.totalPages || 1);
        setFeeSummary({
          collected: d.summary?.collected || 0,
          pending: d.summary?.pending || 0,
          pendingVerifications: d.summary?.pendingVerifications || 0,
        });
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadClasses();
  }, []);

  useEffect(() => {
    if (activeTab === 'fees') {
      setSelectedFeeIds([]);
      loadFees();
    }
  }, [activeTab, feeStatusFilter, feeSearch, feePage, feeLimit]);

  const handleIssueFee = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!newFeeForm.classId) {
      setErrorMsg('Please select a class to issue invoices.');
      return;
    }
    setIssuing(true);
    try {
      const res = await apiFetch('/api/admin/fees', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newFeeForm),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(d.error || 'Could not issue fee invoices.');
        return;
      }
      const clsObj = classes.find((c) => String(c.id) === String(newFeeForm.classId));
      showToast(
        `Issued "${newFeeForm.title}" (₹${Number(newFeeForm.amount).toLocaleString('en-IN')}) to ${d.count ?? 0} students in ${
          clsObj ? `${clsObj.name} - ${clsObj.section}` : 'selected class'
        }.`
      );
      setFeePage(1);
      await loadFees();
    } finally {
      setIssuing(false);
    }
  };

  const handleReconcileFee = async (f: FeeInvoice, action: 'approve' | 'reject') => {
    setReconcilingFeeId(f.id);
    setErrorMsg('');
    try {
      const res = await apiFetch(`/api/admin/fees/${f.id}/reconcile`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(d.error || 'Could not reconcile UTR submission.');
        return;
      }
      showToast(
        action === 'approve'
          ? `Approved UTR ${f.utrRef || ''} and marked Paid for ${f.studentSchoolId}.`
          : `Rejected UTR submission for ${f.studentSchoolId}; invoice returned to Pending.`
      );
      await loadFees();
    } finally {
      setReconcilingFeeId(null);
    }
  };

  const handleCounterPay = async (f: FeeInvoice) => {
    setPayingFeeId(f.id);
    setErrorMsg('');
    try {
      const res = await apiFetch(`/api/students/${f.studentId}/fees/${f.id}/pay`, { method: 'POST' });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(d.error || 'Could not mark fee as Paid.');
        return;
      }
      showToast(`Counter payment recorded for ${f.studentSchoolId} (Receipt ${d.receiptNumber || ''}).`);
      await loadFees();
    } finally {
      setPayingFeeId(null);
    }
  };

  const toggleSelectFee = (id: number) =>
    setSelectedFeeIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  const toggleSelectAllFees = () =>
    setSelectedFeeIds((prev) => (prev.length === feesList.length ? [] : feesList.map((f) => f.id)));

  const executeFeeDelete = async () => {
    if (!confirmFeeDelete) return;
    setDeletingFee(true);
    setErrorMsg('');
    try {
      if (confirmFeeDelete.mode === 'single' && confirmFeeDelete.fee) {
        const res = await apiFetch(`/api/admin/fees/${confirmFeeDelete.fee.id}`, { method: 'DELETE' });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) {
          setErrorMsg(d.error || 'Could not remove fee invoice.');
          return;
        }
        setSelectedFeeIds((prev) => prev.filter((id) => id !== confirmFeeDelete.fee!.id));
        showToast(`Deleted fee invoice "${confirmFeeDelete.fee.title}" for ${confirmFeeDelete.fee.studentSchoolId}.`);
        setConfirmFeeDelete(null);
        await loadFees();
      } else if (confirmFeeDelete.mode === 'bulk' && selectedFeeIds.length > 0) {
        const res = await apiFetch('/api/admin/fees/bulk-delete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ids: selectedFeeIds }),
        });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) {
          setErrorMsg(d.error || 'Could not bulk delete selected invoices.');
          return;
        }
        showToast(`Bulk deleted ${d.deletedCount ?? selectedFeeIds.length} fee invoice(s).`);
        setSelectedFeeIds([]);
        setConfirmFeeDelete(null);
        await loadFees();
      }
    } finally {
      setDeletingFee(false);
    }
  };

  const tabs: NavTab[] = [
    { id: 'fees', label: 'Fee Ledger & UTR Desk', icon: <CreditCard className="w-4 h-4" /> },
    { id: 'notices', label: 'Notice Board', icon: <Megaphone className="w-4 h-4" /> },
    { id: 'calendar', label: 'School Calendar', icon: <Calendar className="w-4 h-4" /> },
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
          setActiveTab('fees');
          setFeeStatusFilter('All Statuses');
          setFeeSearch(payload.schoolId);
          setFeePage(1);
        } else if (type === 'notice') {
          setActiveTab('notices');
        }
      }}
    >
      {toast && (
        <div className="mb-4 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300 flex items-center justify-between gap-2">
          <span>{toast}</span>
          <button type="button" onClick={() => setToast('')} className="p-0.5 rounded hover:bg-emerald-100 dark:hover:bg-emerald-900/40">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="mb-4 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-2.5 text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg('')} className="p-0.5 rounded hover:bg-rose-100 dark:hover:bg-rose-900/40">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {activeTab === 'fees' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
                Fees Management Desk · Ledger &amp; UTR Verification
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                Verify PhonePe / GPay / UPI UTR submissions, record fee counter payments, issue class-wide fee invoices, and print receipts.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() =>
                  printStructuredReport(settings, {
                    title: `Fee Ledger Report (${feeStatusFilter})`,
                    badge: 'FEE LEDGER',
                    subtitle: `Fee Desk Staff: ${user.username} · Matching Invoices: ${feeTotal.toLocaleString()}`,
                    summaryFields: [
                      ['Collected (Matching)', `INR ${Number(feeSummary.collected || 0).toLocaleString('en-IN')}`],
                      ['Pending / Overdue Due', `INR ${Number(feeSummary.pending || 0).toLocaleString('en-IN')}`],
                      ['Pending UTR Verifications', String(feeSummary.pendingVerifications || 0)],
                      ['Rows Shown', `${feesList.length} of ${feeTotal}`],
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
                          `${f.title} (${f.category})`,
                          `INR ${Number(f.amount).toLocaleString('en-IN')}`,
                          f.dueDate,
                          f.status,
                          f.receiptNumber || f.utrRef || '—',
                        ]),
                      },
                    ],
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F172A] text-xs font-semibold hover:border-[#1E3A8A]"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Fee Ledger</span>
              </button>
              <div className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] text-xs font-medium text-slate-600 dark:text-slate-300">
                <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>Staff ID: <strong className="font-mono">{user.username}</strong></span>
              </div>
            </div>
          </div>

          {/* 4-Card KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4">
              <div className="text-xs text-slate-500">Collected (Matching Ledger)</div>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                ₹{Number(feeSummary.collected || 0).toLocaleString('en-IN')}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4">
              <div className="text-xs text-slate-500">Pending / Overdue Due</div>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400">
                ₹{Number(feeSummary.pending || 0).toLocaleString('en-IN')}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setFeeStatusFilter('Pending Verification');
                setFeePage(1);
              }}
              className="text-left rounded-2xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/70 dark:bg-blue-950/20 p-4 hover:border-[#1E3A8A] transition-colors"
            >
              <div className="text-xs font-semibold text-blue-800 dark:text-blue-300">Pending UTR Verifications</div>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#1E3A8A] dark:text-blue-200">
                {Number(feeSummary.pendingVerifications || 0).toLocaleString()}
              </div>
            </button>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4">
              <div className="text-xs text-slate-500">Matching Invoices</div>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums">
                {feeTotal.toLocaleString()}
              </div>
            </div>
          </div>

          {/* Issue Class-Wide Fee Invoice */}
          <form
            onSubmit={handleIssueFee}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2 text-sm font-bold">
                <Plus className="w-4 h-4 text-[#1E3A8A] dark:text-amber-400" />
                <span>Issue Class-Wide Fee Invoice</span>
              </div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Generates pending fee invoices for all enrolled students in the selected class
              </span>
            </div>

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

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Class &amp; Section</label>
                <select
                  required
                  value={newFeeForm.classId}
                  onChange={(e) => setNewFeeForm({ ...newFeeForm, classId: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} - {c.section}
                    </option>
                  ))}
                </select>
              </div>
              <div className="lg:col-span-2">
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Fee Title *</label>
                <input
                  type="text"
                  required
                  value={newFeeForm.title}
                  onChange={(e) => setNewFeeForm({ ...newFeeForm, title: e.target.value })}
                  placeholder="e.g. Term 2 Tuition Fee"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Category</label>
                <select
                  value={newFeeForm.category}
                  onChange={(e) => setNewFeeForm({ ...newFeeForm, category: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                >
                  <option>Tuition</option>
                  <option>Lab</option>
                  <option>Transport</option>
                  <option>Annual</option>
                  <option>Hostel</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Amount (₹) &amp; Due Date</label>
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    type="number"
                    min={1}
                    required
                    value={newFeeForm.amount}
                    onChange={(e) => setNewFeeForm({ ...newFeeForm, amount: e.target.value })}
                    placeholder="₹"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs font-mono"
                  />
                  <input
                    type="date"
                    required
                    value={newFeeForm.dueDate}
                    onChange={(e) => setNewFeeForm({ ...newFeeForm, dueDate: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-2 text-xs font-mono"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={issuing}
                className="px-4 py-2 rounded-lg bg-[#1E3A8A] hover:bg-[#172E6E] dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-slate-950 text-xs font-semibold disabled:opacity-60 transition-colors"
              >
                {issuing ? 'Issuing...' : 'Issue Fee Invoice'}
              </button>
            </div>
          </form>

          {/* Filters & Search */}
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
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    feeStatusFilter === st
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={feeSearch}
                  onChange={(e) => {
                    setFeeSearch(e.target.value);
                    setFeePage(1);
                  }}
                  placeholder="Search Student ID, Name, or UTR..."
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-xs w-64"
                />
              </div>
              <select
                value={feeLimit}
                onChange={(e) => {
                  setFeeLimit(Number(e.target.value));
                  setFeePage(1);
                }}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              >
                <option value={25}>25 rows / page</option>
                <option value={50}>50 rows / page</option>
                <option value={100}>100 rows / page</option>
              </select>
            </div>
          </div>

          <BulkActionBar
            totalCount={feesList.length}
            selectedCount={selectedFeeIds.length}
            allSelected={feesList.length > 0 && selectedFeeIds.length === feesList.length}
            onToggleSelectAll={toggleSelectAllFees}
            onClearSelection={() => setSelectedFeeIds([])}
            onBulkDelete={() => setConfirmFeeDelete({ mode: 'bulk' })}
            itemLabel="invoices"
          />

          {/* Fee Invoices Table */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-slate-500">
                <tr>
                  <th className="pl-4 pr-2 py-3 w-8">
                    <input
                      type="checkbox"
                      checked={feesList.length > 0 && selectedFeeIds.length === feesList.length}
                      onChange={toggleSelectAllFees}
                      aria-label="Select all fee invoices"
                      className="rounded border-slate-300 dark:border-slate-600 accent-[#1E3A8A]"
                    />
                  </th>
                  <th className="px-4 py-3 font-semibold">Student</th>
                  <th className="px-4 py-3 font-semibold">Fee Title</th>
                  <th className="px-4 py-3 text-right font-semibold">Amount</th>
                  <th className="px-4 py-3 font-semibold">Due Date</th>
                  <th className="px-4 py-3 font-semibold">Status &amp; UTR / Reference</th>
                  <th className="px-4 py-3 text-right font-semibold">Fee Desk Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                      Loading school fee ledger...
                    </td>
                  </tr>
                ) : feesList.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                      No fee invoices match your current filter.
                    </td>
                  </tr>
                ) : (
                  feesList.map((f) => (
                    <tr key={f.id} className="hover:bg-slate-50 dark:hover:bg-slate-900/40">
                      <td className="pl-4 pr-2 py-3">
                        <input
                          type="checkbox"
                          checked={selectedFeeIds.includes(f.id)}
                          onChange={() => toggleSelectFee(f.id)}
                          aria-label={`Select fee invoice ${f.title}`}
                          className="rounded border-slate-300 dark:border-slate-600 accent-[#1E3A8A]"
                        />
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-semibold text-slate-900 dark:text-white">{f.studentName}</span>
                        <span className="block font-mono text-[11px] text-slate-500">
                          {f.studentSchoolId} · {f.className}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span>{f.title}</span>
                        <span className="block text-[11px] text-slate-400">{f.category}</span>
                      </td>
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
                        {(f.payerName || f.payerMobile) && (
                          <span className="block text-[11px] text-slate-400">
                            {f.payerName || ''}{f.payerMobile ? ` (${f.payerMobile})` : ''}
                            {f.payerUpiId ? ` · ${f.payerUpiId}` : ''}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {f.status === 'Pending Verification' ? (
                            <>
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
                            </>
                          ) : f.status !== 'Paid' ? (
                            <>
                              <button
                                type="button"
                                disabled={payingFeeId === f.id}
                                onClick={() => handleCounterPay(f)}
                                className="px-3 py-1 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-[11px] font-semibold disabled:opacity-60"
                              >
                                {payingFeeId === f.id ? 'Recording...' : 'Counter Pay'}
                              </button>
                              <button
                                type="button"
                                onClick={() => printFeeReceipt(settings, null, f)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px] font-semibold hover:border-[#1E3A8A]"
                                title="Print Challan"
                              >
                                <Printer className="w-3 h-3" />
                              </button>
                            </>
                          ) : (
                            <>
                              <span className="font-mono text-[11px] text-slate-400">{f.receiptNumber}</span>
                              <button
                                type="button"
                                onClick={() => printFeeReceipt(settings, null, f)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px] font-semibold hover:border-[#1E3A8A]"
                              >
                                <Printer className="w-3 h-3" />
                                <span>Receipt</span>
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => setConfirmFeeDelete({ mode: 'single', fee: f })}
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                            title="Delete Fee Invoice"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-400">
            <div className="font-mono tabular-nums">
              Showing {feesList.length} of {feeTotal.toLocaleString()} invoices · Page {feePage} of {feeTotalPages}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={feePage <= 1}
                onClick={() => setFeePage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 disabled:opacity-40"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Previous</span>
              </button>
              <button
                type="button"
                disabled={feePage >= feeTotalPages}
                onClick={() => setFeePage((p) => Math.min(feeTotalPages, p + 1))}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 disabled:opacity-40"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'notices' && <NoticeBoardView user={user} />}
      {activeTab === 'calendar' && <SchoolCalendarView user={user} />}
      {activeTab === 'mva-campus' && <MvaCampusGuideView settings={settings} />}

      <ConfirmDialog
        open={Boolean(confirmFeeDelete)}
        busy={deletingFee}
        title={
          confirmFeeDelete?.mode === 'bulk'
            ? `Delete ${selectedFeeIds.length} Selected Fee Invoice(s)?`
            : `Delete Fee Invoice "${confirmFeeDelete?.fee?.title}"?`
        }
        description="Selected fee invoice record(s) will be permanently removed from the school fee ledger."
        confirmLabel={confirmFeeDelete?.mode === 'bulk' ? `Delete ${selectedFeeIds.length} Invoices` : 'Delete Invoice'}
        onConfirm={executeFeeDelete}
        onCancel={() => !deletingFee && setConfirmFeeDelete(null)}
      />
    </PortalLayout>
  );
};
