import React, { useState } from 'react';
import {
  Award,
  Building2,
  Compass,
  CreditCard,
  HeartPulse,
  MapPin,
  Phone,
  Printer,
  ShieldCheck,
  Sparkles,
  Utensils,
} from 'lucide-react';
import { SchoolSettings } from '../types';
import { printStructuredReport } from '../lib/printDocuments';
import {
  MVA_CULTURE_PROGRAMS,
  MVA_DISCLOSURE_FACTS,
  MVA_HIGHLIGHTS_STATS,
  MVA_LEADERSHIP,
  MVA_OFFICIAL_FEE_PRESETS_2027_28,
  MVA_RESIDENTIAL_WINGS,
} from '../lib/mvaOfficialData';

type GuideTabId = 'disclosure' | 'academics' | 'campus_life' | 'admissions_fees';

export const MvaCampusGuideView: React.FC<{ settings: SchoolSettings | null }> = ({ settings }) => {
  const [subTab, setSubTab] = useState<GuideTabId>('disclosure');

  const affiliationNo = settings?.cbseAffiliationNo || MVA_DISCLOSURE_FACTS.cbseAffiliationNo;
  const schoolCode = settings?.schoolCode || MVA_DISCLOSURE_FACTS.schoolCode;
  const principalName = settings?.principalName || 'Mr. Jasvir Singh Parmar (M.A., B.Ed.)';
  const motto = settings?.motto || MVA_DISCLOSURE_FACTS.tagline;

  const printDisclosureSheet = () => {
    printStructuredReport(settings, {
      title: 'CBSE Mandatory Public Disclosure & School Profile',
      badge: 'OFFICIAL CBSE DISCLOSURE',
      subtitle: `${MVA_DISCLOSURE_FACTS.societyName} · Affiliation No. ${affiliationNo} · School Code ${schoolCode}`,
      summaryFields: [
        ['School Name', settings?.schoolName || MVA_DISCLOSURE_FACTS.institutionName],
        ['CBSE Affiliation No.', affiliationNo],
        ['CBSE School Code', schoolCode],
        ['Principal', principalName],
        ['Founder & Chairman', 'Shri Anand Prakash Chouksey'],
        ['Founder & Academic Director', 'Mrs. Manjusha Chouksey'],
        ['Campus Address', settings?.address || MVA_DISCLOSURE_FACTS.address],
        ['Helpline & Email', `${settings?.schoolPhone || '+91 93025 11111'} · ${settings?.schoolEmail || 'contactus@mvaburhanpur.com'}`],
      ],
      tables: [
        {
          heading: 'Official 2027–28 School & Hostel Fee Structure (INR)',
          columns: [
            { label: 'Program / Grade Group' },
            { label: 'Category' },
            { label: 'Annual Amount', align: 'right' },
            { label: 'Notes' },
          ],
          rows: MVA_OFFICIAL_FEE_PRESETS_2027_28.map((f) => [
            f.label,
            f.category,
            `INR ${f.amount.toLocaleString('en-IN')}`,
            f.notes,
          ]),
        },
        {
          heading: 'Campus Residential Wings & Hostels',
          columns: [
            { label: 'Hostel Wing' },
            { label: 'Scope' },
            { label: 'Capacity' },
            { label: 'Key Features' },
          ],
          rows: MVA_RESIDENTIAL_WINGS.map((h) => [h.name, h.scope, h.capacity, h.highlights]),
        },
      ],
    });
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
            MVA Official Profile, CBSE Disclosure &amp; Campus Ecosystem
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Verified institutional directory from mvaburhanpur.com · CBSE Affiliation No.{' '}
            <span className="font-mono font-semibold text-[#1E3A8A] dark:text-amber-400">{affiliationNo}</span> · School Code{' '}
            <span className="font-mono font-semibold text-[#1E3A8A] dark:text-amber-400">{schoolCode}</span>
          </p>
        </div>
        <button
          type="button"
          onClick={printDisclosureSheet}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F172A] text-xs font-semibold hover:border-[#1E3A8A] shrink-0 self-start sm:self-auto"
        >
          <Printer className="w-3.5 h-3.5" />
          <span>Print Mandatory Disclosure</span>
        </button>
      </div>

      {/* Philosophy Callout */}
      <div className="rounded-2xl border border-blue-200 dark:border-blue-900/60 bg-gradient-to-r from-[#EFF5FF] via-white to-amber-50/70 dark:from-[#0B1633] dark:via-[#0F172A] dark:to-[#18150D] p-5 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[#1E3A8A] dark:text-amber-300">
          <span>{MVA_DISCLOSURE_FACTS.societyName}</span>
          <span>Est. {settings?.establishedYear || '2002'} · 50+ Acres · Apple Distinguished School (2015)</span>
        </div>
        <div className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
          “{MVA_DISCLOSURE_FACTS.moolMantra}”
        </div>
        <div className="text-xs text-slate-600 dark:text-slate-300">
          Motto: <strong>{motto}</strong> · Founder’s Belief: “{MVA_DISCLOSURE_FACTS.foundersBelief}”
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-1.5 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800">
        {(
          [
            { id: 'disclosure', label: 'CBSE Disclosure & Leadership', icon: <ShieldCheck className="w-3.5 h-3.5" /> },
            { id: 'academics', label: 'Chronosphere & MVA Culture', icon: <Sparkles className="w-3.5 h-3.5" /> },
            { id: 'campus_life', label: 'Hostels, Swad Sansad & Hospital', icon: <Utensils className="w-3.5 h-3.5" /> },
            { id: 'admissions_fees', label: '2027–28 Fee Schedule & Visit', icon: <CreditCard className="w-3.5 h-3.5" /> },
          ] as Array<{ id: GuideTabId; label: string; icon: React.ReactNode }>
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              subTab === t.id
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {t.icon}
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      {/* TAB 1: CBSE DISCLOSURE & LEADERSHIP */}
      {subTab === 'disclosure' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {MVA_HIGHLIGHTS_STATS.map((st) => (
              <div key={st.label} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4">
                <div className="text-lg font-bold font-mono tabular-nums text-[#1E3A8A] dark:text-amber-400">
                  {st.value}
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">{st.label}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold">
                <Award className="w-4 h-4 text-[#1E3A8A] dark:text-amber-400" />
                <span>Statutory CBSE Disclosure Details</span>
              </div>
              <dl className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                <div className="py-2 flex justify-between gap-3">
                  <dt className="text-slate-500">Affiliation Number</dt>
                  <dd className="font-mono font-bold text-[#1E3A8A] dark:text-amber-400">{affiliationNo}</dd>
                </div>
                <div className="py-2 flex justify-between gap-3">
                  <dt className="text-slate-500">CBSE School Code</dt>
                  <dd className="font-mono font-bold">{schoolCode}</dd>
                </div>
                <div className="py-2 flex justify-between gap-3">
                  <dt className="text-slate-500">Principal</dt>
                  <dd className="font-semibold text-right">{principalName}</dd>
                </div>
                <div className="py-2 flex justify-between gap-3">
                  <dt className="text-slate-500">Trust / Society</dt>
                  <dd className="font-semibold text-right">Anand Educational Technical &amp; Vocational Society</dd>
                </div>
                <div className="py-2 flex justify-between gap-3">
                  <dt className="text-slate-500">Office Hours</dt>
                  <dd className="font-semibold">{MVA_DISCLOSURE_FACTS.officeHours}</dd>
                </div>
                <div className="py-2 flex justify-between gap-3">
                  <dt className="text-slate-500">Campus Location</dt>
                  <dd className="font-medium text-right">{settings?.address || MVA_DISCLOSURE_FACTS.address}</dd>
                </div>
                <div className="py-2 flex justify-between gap-3">
                  <dt className="text-slate-500">Official Contacts</dt>
                  <dd className="font-mono text-right">
                    {MVA_DISCLOSURE_FACTS.phones.admissions} · {MVA_DISCLOSURE_FACTS.emails.general}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold">
                <Building2 className="w-4 h-4 text-[#1E3A8A] dark:text-amber-400" />
                <span>Founders, Principal &amp; Executive Leadership</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {MVA_LEADERSHIP.map((leader) => (
                  <div
                    key={leader.name}
                    className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/60 p-3 space-y-1"
                  >
                    <div className="text-xs font-bold text-slate-900 dark:text-white">{leader.name}</div>
                    <div className="text-[11px] font-semibold text-[#1E3A8A] dark:text-amber-400">{leader.role}</div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">{leader.note}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: CHRONOSPHERE & MVA CULTURE */}
      {subTab === 'academics' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                stage: 'Classes I–V · Primary',
                wing: 'Mantra Wing',
                focus: 'Foundational literacy, numeracy, storytelling, V-MAT reasoning, and curiosity habits.',
              },
              {
                stage: 'Classes VI–VIII · Middle',
                wing: 'Petal & Divine Wings',
                focus: '1:1 iPad learning, Chronosphere programming, animation, cyber safety & business basics.',
              },
              {
                stage: 'Classes IX–X · Secondary',
                wing: 'Paradise & Divine Wings',
                focus: 'CBSE board mastery, structured doubt-solving & JEE/NEET competitive foundations.',
              },
              {
                stage: 'Classes XI–XII · Senior Sec.',
                wing: 'Udaan & Divine Wings',
                focus: 'NCERT + IIT-JEE, NEET, CLAT, SAT, NDA & CA-CPT; AI/ML, Data Science, Robotics & AWS.',
              },
            ].map((g) => (
              <div key={g.stage} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4 space-y-1.5">
                <div className="text-xs font-bold text-[#1E3A8A] dark:text-amber-400">{g.wing}</div>
                <div className="text-sm font-bold text-slate-900 dark:text-white">{g.stage}</div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{g.focus}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {MVA_CULTURE_PROGRAMS.map((prog) => (
              <div key={prog.title} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-2">
                <div className="text-sm font-bold text-slate-900 dark:text-white">{prog.title}</div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{prog.desc}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: HOSTELS, SWAD SANSAD & HOSPITAL */}
      {subTab === 'campus_life' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {MVA_RESIDENTIAL_WINGS.map((h) => (
              <div key={h.name} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-1.5">
                <div className="text-[11px] font-semibold text-[#1E3A8A] dark:text-amber-400">{h.scope}</div>
                <div className="text-sm font-bold text-slate-900 dark:text-white">{h.name}</div>
                <div className="text-xs font-mono text-emerald-700 dark:text-emerald-400">{h.capacity}</div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed pt-1">{h.highlights}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-2">
              <div className="flex items-center gap-2 text-sm font-bold">
                <Utensils className="w-4 h-4 text-amber-500" />
                <span>Swad Sansad (FSSAI Central Kitchen)</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                16,000 sq ft dining hall seating 1,500+ students preparing 20,000+ fresh, pure-vegetarian meals daily under dietician supervision — breakfast, lunch, evening snacks, dinner, and morning/bedtime milk.
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-2">
              <div className="flex items-center gap-2 text-sm font-bold">
                <HeartPulse className="w-4 h-4 text-rose-500" />
                <span>24×7 Infirmary &amp; All Is Well Hospital</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Round-the-clock on-campus infirmary and trained medical staff sharing boundaries directly with All Is Well Multispeciality Hospital (360-bed NABH-accredited, 33+ OPD departments).
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-2">
              <div className="flex items-center gap-2 text-sm font-bold">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>Ex-Defence Security &amp; Live Classroom Feed</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Secured 24×7 by Ex-Defence &amp; CRPF security personnel, controlled gate access, campus-wide CCTV, and parent-accessible Classroom Live Feed for complete transparency.
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5">
            <div className="text-sm font-bold mb-2">Daily Campus &amp; Residential Routine</div>
            <div className="flex flex-wrap gap-2 text-xs">
              {[
                'Morning Assembly & Yoga',
                'Breakfast at Swad Sansad',
                'Morning CBSE & iPad Classes',
                'Chronosphere Lab',
                'MacField / Josh Club Sports',
                'Performing Arts & Maharath',
                'Darbaar Fortnight Session',
                'Doubt Clearing & Self Study',
                'Bedtime Milk & Movie Night',
              ].map((step, i) => (
                <span
                  key={step}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 font-medium"
                >
                  {i + 1}. {step}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: 2027–28 FEES, ADMISSIONS & VISIT */}
      {subTab === 'admissions_fees' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] overflow-x-auto">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold">Official MVA Fee Structure (2027–28 Session)</h2>
                <p className="text-[11px] text-slate-500">
                  Non-refundable Registration Fee: ₹15,000 · Hostel Boarder Fee (Classes 5–12): ₹2,60,000/yr extra (includes Swad Sansad meals &amp; laundry).
                </p>
              </div>
              <span className="text-xs font-mono font-semibold text-[#1E3A8A] dark:text-amber-400">
                Entrance Exam: Jan 8–10, 2027 · Results: Jan 12, 2027
              </span>
            </div>
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Grade / Fee Head</th>
                  <th className="px-4 py-3 font-semibold">Category</th>
                  <th className="px-4 py-3 text-right font-semibold">Annual Amount</th>
                  <th className="px-4 py-3 font-semibold">Included Scope</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {MVA_OFFICIAL_FEE_PRESETS_2027_28.map((row) => (
                  <tr key={row.id}>
                    <td className="px-4 py-3 font-semibold">{row.label}</td>
                    <td className="px-4 py-3">{row.category}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-bold text-[#1E3A8A] dark:text-amber-400">
                      ₹{row.amount.toLocaleString('en-IN')}
                    </td>
                    <td className="px-4 py-3 text-slate-500 dark:text-slate-400">{row.notes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-2">
              <div className="flex items-center gap-2 text-sm font-bold">
                <Compass className="w-4 h-4 text-[#1E3A8A] dark:text-amber-400" />
                <span>6-Step Admission Journey</span>
              </div>
              <ol className="text-xs text-slate-600 dark:text-slate-300 space-y-1 list-decimal list-inside">
                <li>Counselling &amp; Campus Tour</li>
                <li>Online or Exam-Day Registration (₹15,000)</li>
                <li>2-Hour Entrance Exam (Jan 8–10, 2027) + MVA Kit</li>
                <li>Result Analysis via RMN (Jan 12, 2027)</li>
                <li>First-Come Seat Reservation</li>
                <li>Document Verification &amp; Onboarding</li>
              </ol>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-2">
              <div className="flex items-center gap-2 text-sm font-bold">
                <MapPin className="w-4 h-4 text-emerald-600" />
                <span>How to Reach MVA Burhanpur</span>
              </div>
              <ul className="text-xs text-slate-600 dark:text-slate-300 space-y-1.5">
                <li>
                  <strong>By Train:</strong> Burhanpur Junction (BAU) · ~9 km (Delhi–Mumbai Bhusaval–Itarsi main line).
                </li>
                <li>
                  <strong>By Air (Jalgaon JLG):</strong> ~92 km (~2.5 hr drive via Ichhapur).
                </li>
                <li>
                  <strong>By Air (Indore IDR):</strong> ~180 km (~3.5–4 hr drive via Khandwa–Ichhapur Hwy).
                </li>
              </ul>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 space-y-2">
              <div className="flex items-center gap-2 text-sm font-bold">
                <Phone className="w-4 h-4 text-amber-500" />
                <span>Official Helplines (9 AM – 6 PM)</span>
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1.5">
                <div>
                  <strong>Admissions Call / WhatsApp:</strong>{' '}
                  <span className="font-mono">+91 93025 11111 · +91 93001 10033</span>
                </div>
                <div>
                  <strong>General / Parents Desk:</strong>{' '}
                  <span className="font-mono">+91 77250 44544</span>
                </div>
                <div>
                  <strong>Careers / Faculty HR:</strong>{' '}
                  <span className="font-mono">+91 70493 11488 · cv@mvaburhanpur.com</span>
                </div>
                <div>
                  <strong>Official Email:</strong>{' '}
                  <span className="font-mono">contactus@mvaburhanpur.com</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
