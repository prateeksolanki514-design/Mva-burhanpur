import { FeeInvoice, MarkRecord, SchoolSettings, StudentRecord } from '../types';

const DOC_CSS = `
  #mva-print-sheet {
    font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
    color: #0f172a;
    background: #ffffff;
    line-height: 1.45;
  }
  #mva-print-sheet * { box-sizing: border-box; }
  #mva-print-sheet .mva-doc-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 16px;
    border-bottom: 2px solid #1e3a8a;
    padding-bottom: 12px;
    margin-bottom: 18px;
  }
  #mva-print-sheet .mva-doc-school { font-size: 20px; font-weight: 800; color: #1e3a8a; }
  #mva-print-sheet .mva-doc-sub { font-size: 11px; color: #475569; margin-top: 2px; }
  #mva-print-sheet .mva-doc-badge {
    display: inline-block;
    padding: 4px 10px;
    border-radius: 6px;
    font-size: 11px;
    font-weight: 700;
    border: 1px solid #cbd5e1;
    background: #f8fafc;
    color: #0f172a;
    white-space: nowrap;
  }
  #mva-print-sheet .mva-doc-title {
    font-size: 15px;
    font-weight: 800;
    color: #0f172a;
    margin-bottom: 4px;
  }
  #mva-print-sheet .mva-doc-desc {
    font-size: 11.5px;
    color: #475569;
    margin-bottom: 14px;
  }
  #mva-print-sheet .mva-doc-section-title {
    font-size: 12px;
    font-weight: 800;
    color: #1e3a8a;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    margin: 14px 0 6px;
  }
  #mva-print-sheet .mva-doc-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px 18px;
    margin-bottom: 16px;
    font-size: 12px;
  }
  #mva-print-sheet .mva-doc-label {
    font-size: 10px;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: #64748b;
    display: block;
  }
  #mva-print-sheet .mva-doc-val { font-weight: 700; color: #0f172a; word-break: break-word; }
  #mva-print-sheet table {
    width: 100%;
    border-collapse: collapse;
    font-size: 11.5px;
    margin-top: 6px;
    margin-bottom: 14px;
  }
  #mva-print-sheet th,
  #mva-print-sheet td {
    border: 1px solid #cbd5e1;
    padding: 6px 9px;
    text-align: left;
    vertical-align: top;
    color: #0f172a;
  }
  #mva-print-sheet th { background: #f1f5f9; font-weight: 700; }
  #mva-print-sheet .num { text-align: right; font-variant-numeric: tabular-nums; }
  #mva-print-sheet .mva-doc-box {
    border: 1.5px solid #1e3a8a;
    border-radius: 10px;
    padding: 14px;
    background: #f8fafc;
    margin-bottom: 12px;
    break-inside: avoid;
  }
  #mva-print-sheet .mva-doc-para {
    font-size: 11.5px;
    color: #1e293b;
    margin: 4px 0;
  }
  #mva-print-sheet .mva-doc-footer {
    margin-top: 22px;
    padding-top: 10px;
    border-top: 1px dashed #cbd5e1;
    font-size: 11px;
    color: #475569;
    display: flex;
    justify-content: space-between;
    gap: 12px;
  }
`;

let lastKnownSettings: SchoolSettings | null = null;

export function setCachedPrintSettings(settings: SchoolSettings | null) {
  if (settings) lastKnownSettings = settings;
}

function resolveSettings(settings?: SchoolSettings | null): SchoolSettings | null {
  if (settings) {
    lastKnownSettings = settings;
    return settings;
  }
  return lastKnownSettings;
}

function downloadPrintableHtml(title: string, sheetEl: HTMLElement) {
  const safeName = title.replace(/[^a-z0-9-_]+/gi, '_').replace(/^_+|_+$/g, '') || 'MVA_Document';
  const doc = document.implementation.createHTMLDocument(title);

  const meta = doc.createElement('meta');
  meta.setAttribute('charset', 'utf-8');
  doc.head.appendChild(meta);

  const style = doc.createElement('style');
  style.textContent = `
    @page { size: A4; margin: 12mm; }
    body { margin: 24px; background: #ffffff; color: #0f172a; }
    @media print { body { margin: 0; } }
    ${DOC_CSS}
  `;
  doc.head.appendChild(style);

  const clone = sheetEl.cloneNode(true) as HTMLElement;
  doc.body.appendChild(clone);

  const htmlString = '<!doctype html>\n' + doc.documentElement.outerHTML;
  const blob = new Blob([htmlString], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeName}.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function openPrintDocument(title: string, buildBody: (doc: Document, root: HTMLElement) => void) {
  const existing = document.getElementById('mva-print-overlay');
  if (existing) existing.remove();

  const prevTitle = document.title;
  document.title = title;

  const overlay = document.createElement('div');
  overlay.id = 'mva-print-overlay';
  overlay.className =
    'fixed inset-0 z-[120] bg-slate-950/75 overflow-y-auto p-3 sm:p-6 flex flex-col items-center';

  const styleEl = document.createElement('style');
  styleEl.textContent = DOC_CSS;
  overlay.appendChild(styleEl);

  const toolbar = document.createElement('div');
  toolbar.className =
    'mva-print-toolbar sticky top-0 z-10 w-full max-w-[820px] mb-3 rounded-xl bg-white border border-slate-200 shadow-lg px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-slate-900';

  const titleWrap = document.createElement('div');
  titleWrap.className = 'text-xs font-bold text-slate-800 truncate max-w-xs sm:max-w-md';
  titleWrap.textContent = `Print Preview · ${title}`;
  toolbar.appendChild(titleWrap);

  const btnGroup = document.createElement('div');
  btnGroup.className = 'flex flex-wrap items-center gap-2';

  const sheet = document.createElement('div');
  sheet.id = 'mva-print-sheet';
  sheet.className = 'w-full max-w-[820px] bg-white text-slate-900 rounded-xl shadow-2xl p-6 sm:p-8';

  const closeOverlay = () => {
    document.removeEventListener('keydown', onKeyDown);
    if (document.body.contains(overlay)) {
      document.body.removeChild(overlay);
    }
    document.title = prevTitle;
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') closeOverlay();
  };
  document.addEventListener('keydown', onKeyDown);

  const printBtn = document.createElement('button');
  printBtn.type = 'button';
  printBtn.textContent = 'Print / Save PDF';
  printBtn.className =
    'px-3.5 py-1.5 rounded-lg bg-[#1E3A8A] hover:bg-[#172E6E] text-white text-xs font-semibold cursor-pointer';
  printBtn.addEventListener('click', () => {
    window.focus();
    window.print();
  });

  const downloadBtn = document.createElement('button');
  downloadBtn.type = 'button';
  downloadBtn.textContent = 'Download Printable (.html)';
  downloadBtn.className =
    'px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold cursor-pointer';
  downloadBtn.addEventListener('click', () => {
    downloadPrintableHtml(title, sheet);
  });

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.textContent = 'Close';
  closeBtn.className =
    'px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold cursor-pointer';
  closeBtn.addEventListener('click', closeOverlay);

  btnGroup.appendChild(printBtn);
  btnGroup.appendChild(downloadBtn);
  btnGroup.appendChild(closeBtn);
  toolbar.appendChild(btnGroup);

  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) closeOverlay();
  });

  buildBody(document, sheet);

  overlay.appendChild(toolbar);
  overlay.appendChild(sheet);
  document.body.appendChild(overlay);

  // Invoke native print synchronously within the user click gesture so browsers allow it,
  // while keeping the preview sheet mounted in case an embedded iframe suppresses window.print().
  try {
    window.focus();
    window.print();
  } catch {
    // Print preview remains visible with manual Print & Download buttons.
  }
}

function addText(doc: Document, parent: HTMLElement, tag: string, text: string, className?: string): HTMLElement {
  const el = doc.createElement(tag);
  if (className) el.className = className;
  el.textContent = text;
  parent.appendChild(el);
  return el;
}

function addField(doc: Document, grid: HTMLElement, label: string, value: string) {
  const wrap = doc.createElement('div');
  addText(doc, wrap, 'span', label, 'mva-doc-label');
  addText(doc, wrap, 'span', value || '—', 'mva-doc-val');
  grid.appendChild(wrap);
}

function addHeader(doc: Document, root: HTMLElement, settings: SchoolSettings | null | undefined, docBadge: string) {
  const s = resolveSettings(settings);
  const header = doc.createElement('div');
  header.className = 'mva-doc-header';
  const left = doc.createElement('div');
  addText(doc, left, 'div', s?.schoolName || 'Macro Vision Academy Burhanpur', 'mva-doc-school');
  addText(
    doc,
    left,
    'div',
    `CBSE Affiliation No: ${s?.cbseAffiliationNo || '1030178'} · School Code: ${s?.schoolCode || '50156'} · Est. ${s?.establishedYear || '2002'}`,
    'mva-doc-sub'
  );
  addText(
    doc,
    left,
    'div',
    s?.address || 'Renuka Mata Road, Near All Is Well Hospital, Hatnur, Burhanpur, Madhya Pradesh 450331',
    'mva-doc-sub'
  );
  addText(
    doc,
    left,
    'div',
    `Academic Year ${s?.currentAcademicYear || '2026-2027'} · ${s?.schoolPhone || '+91 93025 11111'} · ${s?.schoolEmail || 'contactus@mvaburhanpur.com'}`,
    'mva-doc-sub'
  );
  header.appendChild(left);
  addText(doc, header, 'div', docBadge, 'mva-doc-badge');
  root.appendChild(header);
}

export interface StructuredReportTable {
  heading?: string;
  columns: Array<{ label: string; align?: 'left' | 'right' }>;
  rows: string[][];
}

export interface StructuredReportSection {
  heading: string;
  fields?: Array<[string, string]>;
  paragraphs?: string[];
}

export interface StructuredReportOptions {
  title: string;
  badge: string;
  subtitle?: string;
  summaryFields?: Array<[string, string]>;
  tables?: StructuredReportTable[];
  sections?: StructuredReportSection[];
  footerLeft?: string;
  footerRight?: string;
}

export function printStructuredReport(
  settings: SchoolSettings | null | undefined,
  options: StructuredReportOptions
) {
  openPrintDocument(options.title, (doc, root) => {
    addHeader(doc, root, settings, options.badge);

    addText(doc, root, 'div', options.title, 'mva-doc-title');
    if (options.subtitle) {
      addText(doc, root, 'div', options.subtitle, 'mva-doc-desc');
    }

    if (options.summaryFields && options.summaryFields.length > 0) {
      const box = doc.createElement('div');
      box.className = 'mva-doc-box';
      const grid = doc.createElement('div');
      grid.className = 'mva-doc-grid';
      grid.style.marginBottom = '0';
      for (const [k, v] of options.summaryFields) {
        addField(doc, grid, k, v);
      }
      box.appendChild(grid);
      root.appendChild(box);
    }

    if (options.sections) {
      for (const sec of options.sections) {
        const box = doc.createElement('div');
        box.className = 'mva-doc-box';
        addText(doc, box, 'div', sec.heading, 'mva-doc-section-title');
        if (sec.fields && sec.fields.length > 0) {
          const grid = doc.createElement('div');
          grid.className = 'mva-doc-grid';
          grid.style.marginBottom = '0';
          for (const [k, v] of sec.fields) {
            addField(doc, grid, k, v);
          }
          box.appendChild(grid);
        }
        if (sec.paragraphs) {
          for (const p of sec.paragraphs) {
            addText(doc, box, 'p', p, 'mva-doc-para');
          }
        }
        root.appendChild(box);
      }
    }

    if (options.tables) {
      for (const tbl of options.tables) {
        if (tbl.heading) {
          addText(doc, root, 'div', tbl.heading, 'mva-doc-section-title');
        }
        const table = doc.createElement('table');
        const thead = doc.createElement('thead');
        const hr = doc.createElement('tr');
        tbl.columns.forEach((col) => {
          addText(doc, hr, 'th', col.label, col.align === 'right' ? 'num' : undefined);
        });
        thead.appendChild(hr);
        table.appendChild(thead);

        const tbody = doc.createElement('tbody');
        if (tbl.rows.length === 0) {
          const emptyTr = doc.createElement('tr');
          const emptyTd = doc.createElement('td');
          emptyTd.colSpan = Math.max(1, tbl.columns.length);
          emptyTd.textContent = 'No records to display.';
          emptyTr.appendChild(emptyTd);
          tbody.appendChild(emptyTr);
        } else {
          for (const row of tbl.rows) {
            const tr = doc.createElement('tr');
            row.forEach((cell, idx) => {
              const align = tbl.columns[idx]?.align;
              addText(doc, tr, 'td', cell || '—', align === 'right' ? 'num' : undefined);
            });
            tbody.appendChild(tr);
          }
        }
        table.appendChild(tbody);
        root.appendChild(table);
      }
    }

    const footer = doc.createElement('div');
    footer.className = 'mva-doc-footer';
    addText(
      doc,
      footer,
      'span',
      options.footerLeft || 'Official Portal Printout · Macro Vision Academy Burhanpur'
    );
    addText(
      doc,
      footer,
      'span',
      options.footerRight || `Printed: ${new Date().toLocaleString()}`
    );
    root.appendChild(footer);
  });
}

export function printFeeReceipt(settings: SchoolSettings | null, student: StudentRecord | null, fee: FeeInvoice) {
  openPrintDocument(`Fee Receipt - ${fee.receiptNumber || fee.id}`, (doc, root) => {
    addHeader(doc, root, settings, fee.status === 'Paid' ? 'OFFICIAL FEE RECEIPT' : 'FEE ACKNOWLEDGEMENT / CHALLAN');
    const grid = doc.createElement('div');
    grid.className = 'mva-doc-grid';
    addField(doc, grid, 'Receipt / Ref Number', fee.receiptNumber || `MVA-REC-${fee.id}`);
    addField(doc, grid, 'Payment Status', fee.status);
    addField(doc, grid, 'Student Name', student?.fullName || fee.studentName || 'Student');
    addField(doc, grid, 'Student School ID', student?.schoolId || fee.studentSchoolId || '');
    addField(
      doc,
      grid,
      'Class & Roll',
      `${student?.className || fee.className || ''}${student?.rollNumber ? ` · Roll ${student.rollNumber}` : ''}`
    );
    addField(doc, grid, 'UTR / Reference ID', fee.utrRef || 'N/A');
    addField(doc, grid, 'Payment Method', fee.paymentMethod || 'UPI / Fee Desk');
    addField(
      doc,
      grid,
      'Payer Details',
      `${fee.payerName || 'Parent / Student'}${fee.payerMobile ? ` (${fee.payerMobile})` : ''}${
        fee.payerEmail ? ` · ${fee.payerEmail}` : ''
      }`
    );
    if (fee.payerUpiId) {
      addField(doc, grid, 'Payer UPI Handle', fee.payerUpiId);
    }
    if (fee.transactionRef) {
      addField(doc, grid, 'Merchant Order Ref', fee.transactionRef);
    }
    if (fee.verifiedBy) {
      addField(doc, grid, 'Accounts Verified By', fee.verifiedBy);
    }
    addField(
      doc,
      grid,
      fee.status === 'Paid' ? 'Paid Date' : 'Due Date',
      fee.paidAt ? new Date(fee.paidAt).toLocaleString() : fee.dueDate || new Date().toLocaleDateString()
    );
    root.appendChild(grid);

    const table = doc.createElement('table');
    const thead = doc.createElement('thead');
    const hr = doc.createElement('tr');
    addText(doc, hr, 'th', 'Fee Description');
    addText(doc, hr, 'th', 'Category');
    addText(doc, hr, 'th', 'Amount', 'num');
    thead.appendChild(hr);
    table.appendChild(thead);

    const tbody = doc.createElement('tbody');
    const tr = doc.createElement('tr');
    addText(doc, tr, 'td', fee.title);
    addText(doc, tr, 'td', fee.category);
    addText(doc, tr, 'td', `INR ${Number(fee.amount).toLocaleString('en-IN')}`, 'num');
    tbody.appendChild(tr);
    table.appendChild(tbody);
    root.appendChild(table);

    const footer = doc.createElement('div');
    footer.className = 'mva-doc-footer';
    addText(
      doc,
      footer,
      'span',
      fee.verifiedSignature
        ? `HMAC Verified Seal: ${fee.verifiedSignature} · 0% convenience fee`
        : 'Digitally verified by Macro Vision Academy Ledger (0% convenience fee)'
    );
    addText(doc, footer, 'span', `Printed: ${new Date().toLocaleDateString()}`);
    root.appendChild(footer);
  });
}

export function printReportCard(
  settings: SchoolSettings | null,
  student: StudentRecord,
  marks: MarkRecord[],
  examTitle: string,
  attendanceRate: number
) {
  openPrintDocument(`Report Card - ${student.schoolId}`, (doc, root) => {
    addHeader(doc, root, settings, `CBSE REPORT CARD · ${examTitle.toUpperCase()}`);
    const grid = doc.createElement('div');
    grid.className = 'mva-doc-grid';
    addField(doc, grid, 'Student Name', student.fullName);
    addField(doc, grid, 'Student School ID', student.schoolId);
    addField(doc, grid, 'Class & Roll', `${student.className} · Roll ${student.rollNumber}`);
    addField(doc, grid, 'Admission No. & DOB', `${student.admissionNumber || '—'} · ${student.dob}`);
    addField(doc, grid, 'Father / Guardian', student.fatherName);
    addField(doc, grid, 'Attendance Rate', `${attendanceRate}%`);
    root.appendChild(grid);

    const table = doc.createElement('table');
    const thead = doc.createElement('thead');
    const hr = doc.createElement('tr');
    ['Subject', 'Exam', 'Obtained', 'Max Marks', 'Percentage', 'Grade', 'Remark'].forEach((h, idx) => {
      addText(doc, hr, 'th', h, idx >= 2 && idx <= 4 ? 'num' : undefined);
    });
    thead.appendChild(hr);
    table.appendChild(thead);

    const tbody = doc.createElement('tbody');
    let sumPct = 0;
    marks.forEach((m) => {
      sumPct += Number(m.percentage || 0);
      const tr = doc.createElement('tr');
      addText(doc, tr, 'td', m.subjectName);
      addText(doc, tr, 'td', m.examTitle);
      addText(doc, tr, 'td', String(m.marksObtained), 'num');
      addText(doc, tr, 'td', String(m.maxMarks), 'num');
      addText(doc, tr, 'td', `${m.percentage}%`, 'num');
      addText(doc, tr, 'td', m.grade);
      addText(doc, tr, 'td', m.remark || '—');
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    root.appendChild(table);

    const overall = marks.length ? (sumPct / marks.length).toFixed(1) : String(student.avgScore);
    const footer = doc.createElement('div');
    footer.className = 'mva-doc-footer';
    addText(doc, footer, 'span', `Overall Average: ${overall}% · Evaluated Subjects: ${marks.length}`);
    addText(doc, footer, 'span', 'Principal / Class Teacher Verified');
    root.appendChild(footer);
  });
}

export function printStudentIdCard(settings: SchoolSettings | null, student: StudentRecord) {
  openPrintDocument(`Student ID Card - ${student.schoolId}`, (doc, root) => {
    addHeader(doc, root, settings, 'STUDENT IDENTITY & ADMIT CARD');
    const box = doc.createElement('div');
    box.className = 'mva-doc-box';
    const grid = doc.createElement('div');
    grid.className = 'mva-doc-grid';
    grid.style.marginBottom = '0';
    addField(doc, grid, 'Student Full Name', student.fullName);
    addField(doc, grid, 'Official School ID', student.schoolId);
    addField(doc, grid, 'Admission Register No.', student.admissionNumber || '—');
    addField(doc, grid, 'Class & Section', `${student.className} · Roll ${student.rollNumber}`);
    addField(doc, grid, 'Date of Birth', student.dob);
    addField(doc, grid, 'Gender & Blood Group', `${student.gender} · ${student.bloodGroup}`);
    addField(doc, grid, 'Father / Mother', `${student.fatherName} / ${student.motherName}`);
    addField(doc, grid, 'Emergency Contact', student.emergencyContact || student.guardianPhone);
    addField(
      doc,
      grid,
      'Campus Mode / Route',
      student.studentMode === 'Hostel Boarder' ? `${student.hostelName}` : `${student.transportRoute || 'Day Scholar'}`
    );
    addField(
      doc,
      grid,
      'Present Address',
      `${student.address}, ${student.city || 'Burhanpur'}, ${student.state || 'MP'} - ${student.pinCode || '450331'}`
    );
    box.appendChild(grid);
    root.appendChild(box);

    const footer = doc.createElement('div');
    footer.className = 'mva-doc-footer';
    addText(doc, footer, 'span', 'Valid for Campus Entry & CBSE Examinations');
    addText(doc, footer, 'span', 'Authorized Signatory · Macro Vision Academy');
    root.appendChild(footer);
  });
}

export function printStudentDossier(settings: SchoolSettings | null, student: StudentRecord) {
  openPrintDocument(`Student Admission Dossier - ${student.schoolId}`, (doc, root) => {
    addHeader(doc, root, settings, 'COMPREHENSIVE STUDENT ADMISSION & TC DOSSIER');

    const sections: Array<{ title: string; fields: Array<[string, string]> }> = [
      {
        title: 'Identity & Academic Enrollment',
        fields: [
          ['Student Full Name', student.fullName],
          ['School Login ID', student.schoolId],
          ['Admission Number', student.admissionNumber || '—'],
          ['Admission Date & Session', `${student.admissionDate} (${student.academicSession || '2026-2027'})`],
          ['Class & Roll Number', `${student.className} · Roll ${student.rollNumber}`],
          ['Stream & 2nd Language', `${student.stream || 'General'} · ${student.secondLanguage || 'Hindi'}`],
          ['Date & Place of Birth', `${student.dob} · ${student.birthPlace || 'Burhanpur, MP'}`],
          ['Gender & Blood Group', `${student.gender} · ${student.bloodGroup}`],
          ['Category & Religion', `${student.category || 'General'} · ${student.religion || '—'}`],
          ['Mother Tongue & Nationality', `${student.motherTongue || 'Hindi'} · ${student.nationality || 'Indian'}`],
        ],
      },
      {
        title: 'Government & Board Identifiers',
        fields: [
          ['APAAR ID (NEP 2020)', student.apaarId || '—'],
          ['UDISE+ PEN', student.penNumber || '—'],
          ['MP Samagra ID', student.samagraId || '—'],
          ['Aadhaar (Masked)', student.aadhaarMasked || '—'],
          ['CBSE Board Reg. No.', student.boardRegistrationNo || 'Not Applicable'],
          ['Scholarship / EWS', student.ewsScholarship || 'None'],
        ],
      },
      {
        title: 'Transfer Certificate (TC) & Previous Schooling',
        fields: [
          ['Admission Type', student.admissionType || 'Regular Admission'],
          ['TC Verification Status', student.tcStatus || 'Not Applicable'],
          ['Previous TC / SLC Number', student.tcNumber || 'N/A'],
          ['TC Issue Date', student.tcIssueDate || 'N/A'],
          ['Previous School Name', student.previousSchool || 'N/A'],
          ['Previous Board & Last Class', `${student.previousSchoolBoard || '—'} · ${student.previousClassPassed || '—'}`],
          ['Previous School UDISE', student.previousSchoolUdise || '—'],
          ['Verified Documents', student.documentsVerified || '—'],
        ],
      },
      {
        title: 'Present & Permanent Address',
        fields: [
          ['Present Residential Address', student.address],
          [
            'City / District / State / PIN',
            `${student.city || 'Burhanpur'}, ${student.district || 'Burhanpur'}, ${student.state || 'Madhya Pradesh'} - ${student.pinCode || '450331'}`,
          ],
          ['Permanent Address', student.permanentAddress || student.address],
        ],
      },
      {
        title: 'Parents, Emergency & Health Profile',
        fields: [
          ['Father Name & Qualification', `${student.fatherName} (${student.fatherQualification || '—'})`],
          ['Father Occupation & Phone', `${student.fatherOccupation || '—'} · ${student.fatherPhone || student.guardianPhone}`],
          ['Mother Name & Qualification', `${student.motherName} (${student.motherQualification || '—'})`],
          ['Mother Occupation & Phone', `${student.motherOccupation || '—'} · ${student.motherPhone || '—'}`],
          ['Primary Guardian & Alternate', `${student.guardianPhone} · Alt: ${student.alternatePhone || '—'}`],
          ['Emergency Contact & Email', `${student.emergencyContact} · ${student.guardianEmail || '—'}`],
          [
            'Boarding / Hostel / Transport',
            `${student.studentMode || 'Day Scholar'} · ${student.hostelName || '—'} · ${student.transportRoute || '—'}`,
          ],
          [
            'Health Vitals & Allergies',
            `Ht: ${student.heightCm || '—'} cm, Wt: ${student.weightKg || '—'} kg · Allergies: ${student.allergies || 'None'} · ${student.medicalNotes || 'Clear'}`,
          ],
        ],
      },
    ];

    for (const sec of sections) {
      const box = doc.createElement('div');
      box.className = 'mva-doc-box';
      addText(doc, box, 'div', sec.title, 'mva-doc-section-title');
      const grid = doc.createElement('div');
      grid.className = 'mva-doc-grid';
      grid.style.marginBottom = '0';
      for (const [k, v] of sec.fields) {
        addField(doc, grid, k, v);
      }
      box.appendChild(grid);
      root.appendChild(box);
    }

    const footer = doc.createElement('div');
    footer.className = 'mva-doc-footer';
    addText(doc, footer, 'span', 'Official Admission Register & UDISE+ Compliant Record · Macro Vision Academy Burhanpur');
    addText(doc, footer, 'span', `Printed: ${new Date().toLocaleDateString()}`);
    root.appendChild(footer);
  });
}

export function printCredentialSlip(
  settings: SchoolSettings | null,
  info: { roleLabel: string; fullName: string; username: string; password: string; extra?: string }
) {
  openPrintDocument(`Portal Login Slip - ${info.username}`, (doc, root) => {
    addHeader(doc, root, settings, 'OFFICIAL PORTAL CREDENTIAL SLIP');
    const box = doc.createElement('div');
    box.className = 'mva-doc-box';
    const grid = doc.createElement('div');
    grid.className = 'mva-doc-grid';
    grid.style.marginBottom = '0';
    addField(doc, grid, 'Portal Role', info.roleLabel);
    addField(doc, grid, 'Account Holder', info.fullName);
    addField(doc, grid, 'Login Username / School ID', info.username);
    addField(doc, grid, 'Assigned Password', info.password);
    if (info.extra) {
      addField(doc, grid, 'Details', info.extra);
    }
    box.appendChild(grid);
    root.appendChild(box);

    const footer = doc.createElement('div');
    footer.className = 'mva-doc-footer';
    addText(
      doc,
      footer,
      'span',
      'Keep this slip confidential. Update your password from the portal sidebar after signing in.'
    );
    addText(doc, footer, 'span', `Issued: ${new Date().toLocaleDateString()}`);
    root.appendChild(footer);
  });
}
