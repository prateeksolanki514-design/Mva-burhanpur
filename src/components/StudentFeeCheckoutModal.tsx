import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Cloud,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  Landmark,
  Lock,
  Printer,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { useFirebase } from '../contexts/FirebaseContext';
import { apiFetch } from '../lib/api';
import {
  BLUEPRINT_LIMITS,
  clampStr,
  db as firestoreDb,
  handleFirestoreError,
  OperationType,
  sanitizeId,
} from '../lib/firebase';
import { MVA_DISCLOSURE_FACTS } from '../lib/mvaOfficialData';
import { printFeeReceipt } from '../lib/printDocuments';
import { AuthUser, FeeInvoice, SchoolSettings, StudentRecord } from '../types';

export type OnlinePayMethod =
  | 'PhonePe'
  | 'Google Pay'
  | 'Paytm'
  | 'BHIM / Any UPI QR'
  | 'UPI ID / Collect'
  | 'Card / NetBanking / NEFT';

interface PaymentIntentResponse {
  feeId: number;
  feeTitle?: string;
  amount: number;
  amountFormatted?: string;
  nonce: string;
  issuedAt?: number;
  expiresAt?: number;
  transactionRef?: string;
  signature: string;
  upiUri: string;
  appLinks?: {
    phonepe: string;
    gpay: string;
    paytm: string;
    bhim: string;
  };
  merchantUpiId: string;
  merchantPayeeName: string;
  bankAccountSummary?: string;
  officialSupportPhone?: string;
  officialSupportEmail?: string;
}

interface StudentFeeCheckoutModalProps {
  fee: FeeInvoice;
  student: StudentRecord | null;
  studentId: number;
  user: AuthUser;
  settings: SchoolSettings | null;
  onClose: () => void;
  onSuccess: () => void;
  onDownloadTxt: (fee: FeeInvoice) => void;
}

const SAFE_PAYMENT_URL_SCHEME = /^(upi|phonepe|tez|paytmmp):\/\//i;

function sanitizePaymentAppUri(uri?: string): string {
  if (!uri || typeof uri !== 'string') return '#';
  const trimmed = uri.trim();
  return SAFE_PAYMENT_URL_SCHEME.test(trimmed) ? trimmed : '#';
}

export const StudentFeeCheckoutModal: React.FC<StudentFeeCheckoutModalProps> = ({
  fee,
  student,
  studentId,
  user,
  settings,
  onClose,
  onSuccess,
  onDownloadTxt,
}) => {
  const { firebaseUser } = useFirebase();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [payerName, setPayerName] = useState(
    () => student?.fatherName || student?.motherName || student?.fullName || user.fullName || ''
  );
  const [payerMobile, setPayerMobile] = useState(
    () => student?.guardianPhone || student?.fatherPhone || user.phone || ''
  );
  const [payerEmail, setPayerEmail] = useState(
    () => student?.guardianEmail || user.email || ''
  );
  const [payMethod, setPayMethod] = useState<OnlinePayMethod>('PhonePe');
  const [upiIdInput, setUpiIdInput] = useState('');
  const [utrInput, setUtrInput] = useState('');

  const [intentData, setIntentData] = useState<PaymentIntentResponse | null>(null);
  const [intentLoading, setIntentLoading] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [secondsLeft, setSecondsLeft] = useState<number>(900);
  const [copiedKey, setCopiedKey] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [verifiedReceipt, setVerifiedReceipt] = useState<FeeInvoice | null>(null);
  const [cloudBackupState, setCloudBackupState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [cloudBackupMsg, setCloudBackupMsg] = useState('');

  const loadPaymentIntent = async () => {
    setIntentLoading(true);
    setErrorMsg('');
    try {
      const res = await apiFetch(`/api/students/${studentId}/fees/${fee.id}/payment-intent`, {
        method: 'POST',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.error || 'Unable to start secure payment session. Please try again.');
        setIntentData(null);
        return;
      }
      setIntentData(data);
      if (data.expiresAt) {
        setSecondsLeft(Math.max(0, Math.floor((Number(data.expiresAt) - Date.now()) / 1000)));
      }
    } catch {
      setErrorMsg('Network interruption while reaching school fee server. Please retry.');
    } finally {
      setIntentLoading(false);
    }
  };

  useEffect(() => {
    void loadPaymentIntent();
  }, [studentId, fee.id]);

  useEffect(() => {
    let cancelled = false;
    if (!intentData?.upiUri) {
      setQrDataUrl('');
      return;
    }
    QRCode.toDataURL(intentData.upiUri, {
      width: 260,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#0F172A', light: '#FFFFFF' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [intentData?.upiUri]);

  useEffect(() => {
    if (!intentData?.expiresAt || step === 3) return;
    const timer = window.setInterval(() => {
      const remaining = Math.max(0, Math.floor((Number(intentData.expiresAt) - Date.now()) / 1000));
      setSecondsLeft(remaining);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [intentData?.expiresAt, step]);

  const formattedTimer = useMemo(() => {
    const mins = Math.floor(secondsLeft / 60);
    const secs = secondsLeft % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }, [secondsLeft]);

  const copyValue = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? '' : prev)), 2000);
    } catch {
      setErrorMsg('Clipboard permission blocked by browser. Please select and copy manually.');
    }
  };

  const downloadQrImage = () => {
    if (!qrDataUrl) return;
    const a = document.createElement('a');
    a.href = qrDataUrl;
    a.download = `MVA_${student?.schoolId || 'Fee'}_${intentData?.transactionRef || fee.id}_UPI_QR.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const proceedToPayStep = async () => {
    setErrorMsg('');
    const cleanName = payerName.trim();
    if (cleanName.length < 2) {
      setErrorMsg('Enter the full name of the parent, guardian, or student making this payment.');
      return;
    }
    const mobileDigits = payerMobile.replace(/\D+/g, '');
    if (mobileDigits.length < 10 || mobileDigits.length > 13) {
      setErrorMsg('Enter a valid 10-digit mobile number for payment confirmation.');
      return;
    }
    const cleanEmail = payerEmail.trim();
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMsg('Enter a valid email address or leave email blank.');
      return;
    }
    if (!intentData || secondsLeft <= 0) {
      await loadPaymentIntent();
    }
    setStep(2);
  };

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!intentData) {
      setErrorMsg('Payment session missing. Please refresh checkout session.');
      return;
    }
    if (secondsLeft <= 0) {
      setErrorMsg('Checkout session expired (15 min limit). Click Refresh Session to generate a fresh QR.');
      return;
    }

    const isBankOrCard = payMethod === 'Card / NetBanking / NEFT';
    const cleanUpi = upiIdInput.trim().toLowerCase();
    if (payMethod === 'UPI ID / Collect') {
      if (!/^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9]{2,32}$/.test(cleanUpi)) {
        setErrorMsg('Enter your valid UPI ID (example: name@okicici or 9826011223@ybl).');
        return;
      }
    } else if (cleanUpi && !isBankOrCard && !/^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9]{2,32}$/.test(cleanUpi)) {
      setErrorMsg('Optional UPI ID format must look like yourhandle@bank.');
      return;
    }

    const cleanUtr = utrInput.trim().toUpperCase().replace(/\s+/g, '');
    if (isBankOrCard) {
      if (!/^[A-Z0-9-]{8,28}$/.test(cleanUtr)) {
        setErrorMsg('Enter a valid 8–28 character Bank NEFT / IMPS / NetBanking / Card transaction reference ID.');
        return;
      }
    } else if (!/^[A-Z0-9]{10,24}$/.test(cleanUtr)) {
      setErrorMsg('Enter the valid 12-digit UTR / UPI Reference Number from PhonePe, Google Pay, Paytm, or BHIM.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch(`/api/students/${studentId}/fees/${fee.id}/payment-verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nonce: intentData.nonce,
          expiresAt: intentData.expiresAt,
          transactionRef: intentData.transactionRef,
          signature: intentData.signature,
          utrRef: cleanUtr,
          paymentMethod: payMethod,
          payerName: payerName.trim(),
          payerMobile: payerMobile.trim(),
          payerEmail: payerEmail.trim(),
          payerUpiId: cleanUpi,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(d.error || 'Could not verify fee payment submission.');
        return;
      }
      setVerifiedReceipt(d.fee);
      setStep(3);
      onSuccess();
    } catch {
      setErrorMsg('Network interruption while verifying payment. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const backupReceiptToCloud = async () => {
    if (!verifiedReceipt || !firebaseUser?.uid || !firebaseUser.emailVerified) return;
    setCloudBackupState('saving');
    setCloudBackupMsg('');
    try {
      const docId = sanitizeId(`fee_${student?.schoolId || studentId}_${verifiedReceipt.id}`);
      const payload = {
        ownerId: firebaseUser.uid,
        studentSchoolId: clampStr(student?.schoolId || `STU-${studentId}`, BLUEPRINT_LIMITS.schoolIdMax),
        studentName: clampStr(student?.fullName || user.fullName, BLUEPRINT_LIMITS.fullNameMax),
        className: clampStr(student?.className || '', BLUEPRINT_LIMITS.classNameMax),
        title: clampStr(verifiedReceipt.title, BLUEPRINT_LIMITS.feeTitleMax),
        category: verifiedReceipt.category,
        amount: Number(verifiedReceipt.amount || 0),
        dueDate: clampStr(verifiedReceipt.dueDate || '', 20),
        status: verifiedReceipt.status,
        receiptNumber: clampStr(verifiedReceipt.receiptNumber || '', BLUEPRINT_LIMITS.receiptMax),
        utrRef: clampStr(verifiedReceipt.utrRef || '', BLUEPRINT_LIMITS.receiptMax),
        paymentMethod: clampStr(verifiedReceipt.paymentMethod || '', 60),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(doc(firestoreDb, 'cloudFees', docId), payload, { merge: false });
      setCloudBackupState('saved');
      setCloudBackupMsg('Saved to your Google Cloud Vault');
    } catch (err) {
      setCloudBackupState('error');
      setCloudBackupMsg('Could not sync to Cloud Vault right now.');
      try {
        handleFirestoreError(err, OperationType.WRITE, 'cloudFees');
      } catch {
        // Structured telemetry logged by handleFirestoreError
      }
    }
  };

  const merchantUpiId = intentData?.merchantUpiId || settings?.merchantUpiId || 'mvaburhanpur@icici';
  const merchantPayee = intentData?.merchantPayeeName || settings?.merchantPayeeName || 'Macro Vision Academy Burhanpur';
  const bankSummary =
    intentData?.bankAccountSummary || settings?.bankAccountSummary || 'ICICI Bank Burhanpur · A/C •••• 4821 · IFSC ICIC0001492';
  const amountDisplay = Number(intentData?.amount ?? fee.amount).toLocaleString('en-IN');
  const amountDecimal = (intentData?.amount ?? Number(fee.amount)).toFixed(2);
  const isBankMethod = payMethod === 'Card / NetBanking / NEFT';

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div className="w-full max-w-xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 sm:p-6 shadow-2xl space-y-5 my-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <h3 className="text-base font-bold tracking-tight">Online School Fee Checkout</h3>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              {settings?.schoolName || MVA_DISCLOSURE_FACTS.institutionName} · 0% Convenience Fee · HMAC Signed
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close payment checkout"
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Step Indicator */}
        <div className="grid grid-cols-3 gap-2 text-[11px] font-semibold">
          {[
            { num: 1, label: '1. Payer & Method' },
            { num: 2, label: '2. Pay & Verify UTR' },
            { num: 3, label: '3. Digital Receipt' },
          ].map((item) => (
            <div
              key={item.num}
              className={`rounded-lg px-2.5 py-1.5 text-center border ${
                step === item.num
                  ? 'border-[#1E3A8A] bg-[#1E3A8A]/10 text-[#1E3A8A] dark:border-amber-400 dark:bg-amber-400/15 dark:text-amber-300'
                  : step > item.num
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300'
                  : 'border-slate-200 dark:border-slate-800 text-slate-400'
              }`}
            >
              {item.label}
            </div>
          ))}
        </div>

        {/* STEP 1 */}
        {step === 1 && (
          <div className="space-y-4">
            <div className="rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 text-xs space-y-1.5">
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Student &amp; Class</span>
                <strong className="text-right">
                  {student?.fullName || user.fullName} ({student?.schoolId || user.username})
                </strong>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Fee Invoice</span>
                <strong className="text-right">{fee.title}</strong>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Due Date &amp; Category</span>
                <span className="font-mono">
                  {fee.dueDate} · {fee.category}
                </span>
              </div>
              <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-slate-800 items-baseline">
                <span className="font-semibold">Server-Locked Payable Amount (₹0 Fee)</span>
                <strong className="font-mono tabular-nums text-lg text-[#1E3A8A] dark:text-amber-400">
                  ₹{amountDisplay}
                </strong>
              </div>
            </div>

            {fee.reconciliationNote && (
              <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 p-3 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold">Previous Submission Rejected</div>
                  <div>{fee.reconciliationNote}</div>
                </div>
              </div>
            )}

            <div className="space-y-2.5">
              <div className="text-xs font-bold">Payer &amp; E-Receipt Contact Details</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Parent / Payer Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={payerName}
                    onChange={(e) => setPayerName(e.target.value)}
                    placeholder="Enter full name"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    10-Digit Mobile Number *
                  </label>
                  <input
                    type="tel"
                    required
                    value={payerMobile}
                    onChange={(e) => setPayerMobile(e.target.value)}
                    placeholder="+91 98XXXXXXXX"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Email Address for E-Receipt (Optional)
                </label>
                <input
                  type="email"
                  value={payerEmail}
                  onChange={(e) => setPayerEmail(e.target.value)}
                  placeholder="parent@example.com"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-bold">Select Payment App / Channel (Pay Anywhere)</div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {(
                  [
                    'PhonePe',
                    'Google Pay',
                    'Paytm',
                    'BHIM / Any UPI QR',
                    'UPI ID / Collect',
                    'Card / NetBanking / NEFT',
                  ] as const
                ).map((method) => (
                  <button
                    key={method}
                    type="button"
                    onClick={() => setPayMethod(method)}
                    className={`px-3 py-2.5 rounded-lg border text-xs font-semibold text-center transition-colors ${
                      payMethod === method
                        ? 'border-[#1E3A8A] bg-[#1E3A8A]/10 text-[#1E3A8A] dark:border-amber-400 dark:bg-amber-400/15 dark:text-amber-300'
                        : 'border-slate-200 dark:border-slate-700 hover:border-slate-400'
                    }`}
                  >
                    {method}
                  </button>
                ))}
              </div>
            </div>

            {errorMsg && (
              <div className="text-xs text-rose-600 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 p-2.5 rounded-lg">
                {errorMsg}
              </div>
            )}

            <button
              type="button"
              disabled={intentLoading}
              onClick={proceedToPayStep}
              className="w-full py-2.5 rounded-lg bg-[#1E3A8A] hover:bg-[#172E6E] dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-slate-950 text-xs font-semibold disabled:opacity-60"
            >
              {intentLoading ? 'Generating Encrypted Checkout Session...' : `Continue to Pay ₹${amountDisplay} via ${payMethod}`}
            </button>
          </div>
        )}

        {/* STEP 2 */}
        {step === 2 && (
          <form onSubmit={handleVerifySubmit} className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <button
                type="button"
                onClick={() => {
                  setErrorMsg('');
                  setStep(1);
                }}
                className="text-[#1E3A8A] dark:text-amber-400 font-semibold hover:underline"
              >
                ← Change Method ({payMethod})
              </button>
              <div className="flex items-center gap-2">
                <span
                  className={`font-mono text-[11px] px-2 py-0.5 rounded border ${
                    secondsLeft > 120
                      ? 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      : 'border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300'
                  }`}
                >
                  Session {formattedTimer}
                </span>
                <button
                  type="button"
                  disabled={intentLoading}
                  onClick={loadPaymentIntent}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-[#1E3A8A]"
                  title="Refresh secure checkout session"
                >
                  <RefreshCw className={`w-3 h-3 ${intentLoading ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
                <span className="font-mono font-bold text-sm tabular-nums text-[#1E3A8A] dark:text-amber-400">
                  ₹{amountDisplay}
                </span>
              </div>
            </div>

            {!isBankMethod ? (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 p-4 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                  {/* Real Scannable QR Code */}
                  <div className="sm:col-span-5 flex flex-col items-center text-center space-y-2">
                    <div className="w-44 h-44 rounded-xl bg-white p-2 border border-slate-200 flex items-center justify-center shadow-xs">
                      {qrDataUrl ? (
                        <img
                          src={qrDataUrl}
                          alt={`Official UPI QR for ${merchantPayee}`}
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <span className="text-[11px] text-slate-400">Generating QR...</span>
                      )}
                    </div>
                    {qrDataUrl && (
                      <button
                        type="button"
                        onClick={downloadQrImage}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1E3A8A] dark:text-amber-400 hover:underline"
                      >
                        <Download className="w-3 h-3" />
                        <span>Download QR (Scan from Gallery)</span>
                      </button>
                    )}
                  </div>

                  {/* Direct App Launch + Copy Details */}
                  <div className="sm:col-span-7 space-y-3 text-xs">
                    <div>
                      <div className="font-bold text-slate-900 dark:text-white">
                        Scan with {payMethod} or Tap App on Phone
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        Paying to: <strong className="text-slate-700 dark:text-slate-200">{merchantPayee}</strong>
                      </div>
                    </div>

                    {/* Merchant UPI Copy Row */}
                    <div className="rounded-lg bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 p-2.5 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[10px] uppercase tracking-wider text-slate-400">Official UPI ID</div>
                          <div className="font-mono font-semibold truncate">{merchantUpiId}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => copyValue('upi', merchantUpiId)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-[11px] font-semibold shrink-0 hover:border-[#1E3A8A]"
                        >
                          {copiedKey === 'upi' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                          <span>{copiedKey === 'upi' ? 'Copied' : 'Copy'}</span>
                        </button>
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
                        <div>
                          <div className="text-[10px] uppercase tracking-wider text-slate-400">Exact Amount</div>
                          <div className="font-mono font-bold tabular-nums">₹{amountDecimal}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => copyValue('amt', amountDecimal)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-[11px] font-semibold shrink-0 hover:border-[#1E3A8A]"
                        >
                          {copiedKey === 'amt' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                          <span>{copiedKey === 'amt' ? 'Copied' : 'Copy Amount'}</span>
                        </button>
                      </div>
                    </div>

                    {/* Mobile One-Tap Deep Links */}
                    {intentData?.appLinks && (
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-500">
                          <Smartphone className="w-3.5 h-3.5" />
                          <span>On Mobile? Open App Directly:</span>
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          <a
                            href={sanitizePaymentAppUri(intentData.appLinks.phonepe)}
                            className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg bg-[#5F259F] hover:opacity-95 text-white text-[11px] font-semibold"
                          >
                            <span>PhonePe</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                          <a
                            href={sanitizePaymentAppUri(intentData.appLinks.gpay)}
                            className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg bg-[#1A73E8] hover:opacity-95 text-white text-[11px] font-semibold"
                          >
                            <span>Google Pay</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                          <a
                            href={sanitizePaymentAppUri(intentData.appLinks.paytm)}
                            className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg bg-[#00BAF2] hover:opacity-95 text-slate-950 text-[11px] font-semibold"
                          >
                            <span>Paytm</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                          <a
                            href={sanitizePaymentAppUri(intentData.upiUri)}
                            className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg bg-[#1E3A8A] hover:opacity-95 text-white text-[11px] font-semibold"
                          >
                            <span>Any UPI App</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {intentData?.transactionRef && (
                  <div className="text-[11px] text-slate-500 flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-800">
                    <span>Merchant Order Ref: <strong className="font-mono text-slate-700 dark:text-slate-300">{intentData.transactionRef}</strong></span>
                    <button
                      type="button"
                      onClick={() => copyValue('ref', intentData.transactionRef || '')}
                      className="font-semibold text-[#1E3A8A] dark:text-amber-400 hover:underline"
                    >
                      {copiedKey === 'ref' ? 'Copied Ref!' : 'Copy Ref'}
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 p-4 space-y-2.5 text-xs">
                <div className="flex items-center gap-2 font-bold text-[#1E3A8A] dark:text-amber-400">
                  <Landmark className="w-4 h-4" />
                  <span>Official School Bank Transfer (NEFT / IMPS / RTGS / NetBanking)</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                  <div>
                    <span className="text-slate-500 block">Beneficiary Account Name</span>
                    <strong>{merchantPayee}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Transfer Reference / Remark</span>
                    <strong className="font-mono">
                      {student?.schoolId || `STU-${studentId}`} · {intentData?.transactionRef || `FEE-${fee.id}`}
                    </strong>
                  </div>
                </div>
                <div className="rounded-lg bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 p-2.5 font-mono text-[11px] flex items-center justify-between gap-2">
                  <span>{bankSummary}</span>
                  <button
                    type="button"
                    onClick={() => copyValue('bank', bankSummary)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-[11px] font-sans font-semibold shrink-0"
                  >
                    {copiedKey === 'bank' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedKey === 'bank' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <p className="text-[11px] text-slate-500">
                  Complete the IMPS / NEFT / Card transfer of exact ₹{amountDisplay}, then enter your bank transaction reference ID below.
                </p>
              </div>
            )}

            {!isBankMethod && (
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Your UPI ID / Handle {payMethod === 'UPI ID / Collect' ? '*' : '(Optional — helps Accounts match faster)'}
                </label>
                <input
                  type="text"
                  required={payMethod === 'UPI ID / Collect'}
                  value={upiIdInput}
                  onChange={(e) => setUpiIdInput(e.target.value)}
                  placeholder="e.g. yourname@okicici or 9826011223@ybl"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                {isBankMethod ? 'Bank NEFT / IMPS / Card Reference Number *' : '12-Digit UPI UTR / Transaction Reference ID *'}
              </label>
              <input
                type="text"
                required
                value={utrInput}
                onChange={(e) => setUtrInput(e.target.value.toUpperCase())}
                placeholder={isBankMethod ? 'e.g. HDFC434512890123 or IMPS reference' : 'Enter 12-digit UTR (e.g. 434512890123)'}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono tracking-wide uppercase"
              />
              <p className="text-[11px] text-slate-500 leading-relaxed">
                Where to find UTR: <strong>PhonePe</strong> → History → Transfer Details → 12-digit UTR ·{' '}
                <strong>Google Pay</strong> → Payment Receipt → UPI Transaction ID ·{' '}
                <strong>Paytm</strong> → Balance &amp; History → UPI Ref No.
              </p>
            </div>

            {errorMsg && (
              <div className="text-xs text-rose-600 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 p-2.5 rounded-lg">
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || secondsLeft <= 0}
              className="w-full py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-60 inline-flex items-center justify-center gap-2"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{submitting ? 'Verifying Server Signature & UTR...' : 'Submit Paid UTR & Generate Acknowledgement'}</span>
            </button>

            <div className="text-[11px] text-slate-400 text-center">
              Accounts Helpdesk: {intentData?.officialSupportPhone || MVA_DISCLOSURE_FACTS.phones.admissions} ·{' '}
              {intentData?.officialSupportEmail || MVA_DISCLOSURE_FACTS.emails.general}
            </div>
          </form>
        )}

        {/* STEP 3 */}
        {step === 3 && verifiedReceipt && (
          <div className="space-y-4">
            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 p-4 flex items-start gap-3">
              <CheckCircle2 className="w-6 h-6 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-bold text-emerald-950 dark:text-emerald-200">
                  Payment Recorded · Sent to Accounts Desk for Final UTR Reconciliation
                </div>
                <div className="text-xs text-emerald-800 dark:text-emerald-300 mt-0.5">
                  Your unique UTR <strong className="font-mono">{verifiedReceipt.utrRef}</strong> has been locked against invoice{' '}
                  <strong>{verifiedReceipt.title}</strong>. You can print or download your official acknowledgement right now.
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 text-xs space-y-2">
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Amount Submitted</span>
                <strong className="font-mono tabular-nums">₹{Number(verifiedReceipt.amount).toLocaleString('en-IN')}</strong>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Receipt Reference</span>
                <strong className="font-mono">{verifiedReceipt.receiptNumber}</strong>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">UTR / Bank Ref</span>
                <strong className="font-mono">{verifiedReceipt.utrRef}</strong>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Payment Channel</span>
                <strong>{verifiedReceipt.paymentMethod}</strong>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Payer Contact</span>
                <strong className="text-right">
                  {verifiedReceipt.payerName} · {verifiedReceipt.payerMobile}
                </strong>
              </div>
              {verifiedReceipt.verifiedSignature && (
                <div className="flex justify-between gap-2 pt-1.5 border-t border-slate-100 dark:border-slate-800">
                  <span className="text-slate-500">Server HMAC Seal</span>
                  <strong className="font-mono text-[11px] text-[#1E3A8A] dark:text-amber-400">
                    {verifiedReceipt.verifiedSignature}
                  </strong>
                </div>
              )}
            </div>

            {firebaseUser?.emailVerified && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-3 flex items-center justify-between gap-3">
                <div className="text-xs">
                  <div className="font-semibold flex items-center gap-1.5">
                    <Cloud className="w-3.5 h-3.5 text-[#1E3A8A] dark:text-amber-400" />
                    <span>Google Cloud Receipt Vault</span>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {cloudBackupMsg || `Backup receipt directly under ${firebaseUser.email}`}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={cloudBackupState === 'saving' || cloudBackupState === 'saved'}
                  onClick={backupReceiptToCloud}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F172A] text-[11px] font-semibold hover:border-[#1E3A8A] disabled:opacity-60 shrink-0"
                >
                  {cloudBackupState === 'saving'
                    ? 'Saving...'
                    : cloudBackupState === 'saved'
                    ? 'Saved to Cloud'
                    : 'Save to Cloud'}
                </button>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => printFeeReceipt(settings, student, verifiedReceipt)}
                className="flex-1 min-w-[160px] py-2.5 rounded-lg bg-[#1E3A8A] dark:bg-amber-400 text-white dark:text-slate-950 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print / Save PDF</span>
              </button>
              <button
                type="button"
                onClick={() => onDownloadTxt(verifiedReceipt)}
                className="px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1"
              >
                <Download className="w-3.5 h-3.5" />
                <span>TXT</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
