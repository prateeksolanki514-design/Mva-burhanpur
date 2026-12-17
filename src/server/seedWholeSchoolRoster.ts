import type { DatabaseSync } from 'node:sqlite';
import { WHOLE_SCHOOL_CLASSES, WHOLE_SCHOOL_STUDENTS } from './wholeSchoolRosterData';

const TEACHER_FIRST_NAMES = [
  'Mr. Vivek', 'Mrs. Pallavi', 'Mr. Rohit', 'Ms. Ananya', 'Mr. Rajesh', 'Mrs. Kavita',
  'Mr. Deepak', 'Ms. Shruti', 'Mr. Pradeep', 'Mrs. Sunita', 'Mr. Sandeep', 'Mrs. Meenakshi',
  'Dr. Alok', 'Mrs. Deepika', 'Mr. Harishankar', 'Ms. Pallavi', 'Prof. Nitin', 'Mrs. Kalpana',
  'Mr. Devendra', 'Ms. Ritu', 'Mr. Yogeshwar', 'Mrs. Vandana', 'Mr. Sudhir', 'Ms. Swati',
  'Dr. Pramod', 'Mrs. Bhavna', 'Mr. Gaurav', 'Ms. Kritika', 'Mr. Ashutosh', 'Mrs. Shobha',
  'Mr. Tarun', 'Ms. Pooja', 'Mr. Ravindra', 'Mrs. Sarita', 'Dr. Pankaj', 'Ms. Namrata',
  'Mr. Lokesh', 'Mrs. Rashmi', 'Mr. Hemant', 'Ms. Snehal', 'Mr. Abhinav', 'Mrs. Manisha',
  'Mr. Dhiraj', 'Ms. Anushka', 'Dr. Kshitij', 'Mrs. Aparna', 'Mr. Naveen', 'Ms. Shikha',
];

const TEACHER_SURNAMES = [
  'Deshpande', 'Kulkarni', 'Sharma', 'Verma', 'Tiwari', 'Joshi', 'Patidar', 'Agrawal',
  'Rathore', 'Kushwah', 'Saxena', 'Choubey', 'Mishra', 'Shrivastava', 'Raghuwanshi', 'Solanki',
  'Mahajan', 'Pandey', 'Soni', 'Mandloi', 'Shukla', 'Jaiswal', 'Yadav', 'Maheshwari',
  'Pawar', 'Malviya', 'Tripathi', 'Choudhary', 'Bundela', 'Rajput', 'Bhawsar', 'Tomar',
];

const DEPARTMENTS = [
  'Mathematics',
  'Sciences & Robotics',
  'English Literature',
  'Social Studies',
  'Chronosphere AI & CS',
  'Hindi & Languages',
];

const QUALIFICATIONS = [
  'M.Sc., B.Ed.',
  'M.A., M.Ed.',
  'B.Tech., B.Ed.',
  'M.C.A., B.Ed.',
  'M.A., NET',
  'M.Com., B.Ed.',
];

const CHRONO_TRACKS = [
  'AI & Machine Learning',
  'Autonomous Robotics & IoT',
  'Python & Data Science',
  'Apple iMac & Swift Coding',
  'Drone & Embedded Sensors',
  'V-MAT & Algorithmic Logic',
];

const CHRONO_PROJECTS = [
  'Smart Campus Attendance Vision Model',
  'Autonomous Line-Follower & Ultrasonic Rover',
  'Classroom Energy & Solar Telemetry Dashboard',
  'Python Quiz Engine & Flashcard Recommender',
  'Smart Polyhouse Soil Moisture IoT Controller',
  'Waste Segregation Classifier in Python',
];

function feeForGrade(gradeNum: number): number {
  if (gradeNum <= 5) return 58500;
  if (gradeNum <= 8) return 68500;
  if (gradeNum <= 10) return 87500;
  return 96500;
}

function classKey(name: string, section: string): string {
  return `${name.trim().toUpperCase()}||${section.trim().toUpperCase()}`;
}

function buildSectionSlug(section: string): string {
  return section
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'section';
}

export function seedWholeSchoolRealRoster(
  db: DatabaseSync,
  hashPasswordFn: (password: string) => string,
  computeGradeFn: (pct: number) => string
): void {
  const alreadyMigrated = db
    .prepare("SELECT 1 FROM audit_logs WHERE action = 'WHOLE_SCHOOL_REAL_ROSTER_CSV_V1' LIMIT 1")
    .get();
  if (alreadyMigrated) {
    return;
  }

  const startMs = Date.now();
  const nowIso = new Date().toISOString();

  // Pre-hash each unique current section name once using scrypt (keeps startup ~1-2s instead of 2m)
  const sectionPassHashMap = new Map<string, string>();
  for (const clsMeta of WHOLE_SCHOOL_CLASSES) {
    if (!sectionPassHashMap.has(clsMeta.section)) {
      sectionPassHashMap.set(clsMeta.section, hashPasswordFn(clsMeta.section));
    }
  }
  const teacherPassHash = hashPasswordFn('Teacher@123');
  const enrollDemoPassHash = hashPasswordFn(process.env.ENROLL_DEMO_PASSWORD || 'Enroll@123');
  const feeDemoPassHash = hashPasswordFn(process.env.FEE_DEMO_PASSWORD || 'Fee@123');

  db.exec('BEGIN TRANSACTION');
  try {
    // 1. Purge ALL old/demo students and their student-scoped tables so zero demo student data remains
    db.prepare('DELETE FROM parent_links').run();
    db.prepare('DELETE FROM student_class_history').run();
    db.prepare('DELETE FROM fees').run();
    db.prepare('DELETE FROM marks').run();
    db.prepare('DELETE FROM attendance').run();
    db.prepare('DELETE FROM activities').run();
    db.prepare('DELETE FROM remarks').run();
    db.prepare('DELETE FROM chronosphere_feedback').run();
    db.prepare('DELETE FROM cloud_notes').run();
    db.prepare('DELETE FROM performance_videos').run();
    db.prepare("DELETE FROM notifications WHERE userId IN (SELECT id FROM users WHERE role = 'STUDENT')").run();
    db.prepare(
      "DELETE FROM messages WHERE senderId IN (SELECT id FROM users WHERE role = 'STUDENT') OR recipientId IN (SELECT id FROM users WHERE role = 'STUDENT')"
    ).run();
    db.prepare("DELETE FROM users WHERE role = 'STUDENT'").run();
    db.prepare('DELETE FROM students').run();

    // 2. Ensure Enrollment & Fee desk support accounts exist (non-student staff)
    const staffSeeds: Array<[string, 'ENROLLMENT_STAFF' | 'FEE_STAFF', string, string, string, string, string]> = [
      ['ENR-02', 'ENROLLMENT_STAFF', 'Mrs. Snehal Deshpande (Admissions Coordinator)', 'admissions.west@mvaburhanpur.com', '+91 93025 11114', enrollDemoPassHash, 'Senior Admissions Officer'],
      ['ENR-03', 'ENROLLMENT_STAFF', 'Mr. Kamlesh Solanki (TC & Records Desk)', 'records@mvaburhanpur.com', '+91 93025 11115', enrollDemoPassHash, 'Transfer & CBSE Registration Officer'],
      ['FEE-02', 'FEE_STAFF', 'Ms. Kavita Mahajan (UPI Reconciliation Officer)', 'upi.accounts@mvaburhanpur.com', '+91 93025 11116', feeDemoPassHash, 'Deputy Accounts Officer'],
      ['FEE-03', 'FEE_STAFF', 'Mr. Prakash Raghuwanshi (Hostel & Scholarship Ledger)', 'hostelfees@mvaburhanpur.com', '+91 93025 11117', feeDemoPassHash, 'Accounts & Scholarship Coordinator'],
    ];
    const insStaff = db.prepare(`
      INSERT OR IGNORE INTO users (
        username, role, fullName, email, phone, passwordHash, assignedClassId, wingId,
        designation, department, qualification, address, joiningDate, notes, status, mustChangePassword, createdAt
      ) VALUES (?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?, 'M.Com, B.Ed.', 'Macro Vision Academy, Burhanpur', '2021-04-01', 'Campus staff portal account.', 'ACTIVE', 0, ?)
    `);
    for (const [uname, role, fullName, email, phone, pHash, desig] of staffSeeds) {
      insStaff.run(uname, role, fullName, email, phone, pHash, desig, role === 'ENROLLMENT_STAFF' ? 'Admissions & Student Records' : 'Finance & Fee Ledger', nowIso);
    }

    // 3. Load 5 Campus Wings and remove synthetic demo classes not in the 96 real classes
    const wingRows = db.prepare('SELECT id, name FROM wings').all() as Array<{ id: number; name: string }>;
    const wingIdByName = new Map(wingRows.map((w) => [w.name, w.id]));

    const realClassKeySet = new Set(WHOLE_SCHOOL_CLASSES.map((c) => classKey(c.name, c.section)));
    const existingClasses = db
      .prepare('SELECT id, name, section, classTeacherId FROM classes ORDER BY id ASC')
      .all() as Array<{ id: number; name: string; section: string; classTeacherId: number | null }>;

    for (const oldCls of existingClasses) {
      if (realClassKeySet.has(classKey(oldCls.name, oldCls.section))) {
        continue;
      }
      db.prepare('DELETE FROM class_subjects WHERE classId = ?').run(oldCls.id);
      db.prepare('DELETE FROM homework WHERE classId = ?').run(oldCls.id);
      db.prepare('DELETE FROM notes WHERE classId = ?').run(oldCls.id);
      db.prepare('DELETE FROM timetable WHERE classId = ?').run(oldCls.id);
      db.prepare('DELETE FROM exams WHERE classId = ?').run(oldCls.id);
      db.prepare("UPDATE users SET assignedClassId = NULL WHERE assignedClassId = ? AND role = 'TEACHER'").run(oldCls.id);
      db.prepare('DELETE FROM classes WHERE id = ?').run(oldCls.id);
    }

    // 4. Upsert all 96 real school sections from the official roster
    const insertClassStmt = db.prepare(`
      INSERT OR IGNORE INTO classes (name, section, roomNumber, classTeacherId, wingId, capacity)
      VALUES (?, ?, ?, NULL, ?, ?)
    `);
    const findClassStmt = db.prepare(
      'SELECT id, name, section, roomNumber, classTeacherId, wingId FROM classes WHERE UPPER(name) = UPPER(?) AND UPPER(section) = UPPER(?) LIMIT 1'
    );
    const updateClassStmt = db.prepare(
      'UPDATE classes SET name = ?, section = ?, wingId = ?, roomNumber = ?, capacity = ? WHERE id = ?'
    );

    const realClassMap = new Map<
      string,
      { id: number; name: string; section: string; roomNumber: string; classTeacherId: number | null; wingId: number | null; wingName: string; gradeNum: number; stream: string }
    >();

    for (const meta of WHOLE_SCHOOL_CLASSES) {
      const wingId = wingIdByName.get(meta.wingName) ?? null;
      const cap = Math.max(85, meta.count + 20);
      insertClassStmt.run(meta.name, meta.section, meta.roomNumber, wingId, cap);
      const row = findClassStmt.get(meta.name, meta.section) as {
        id: number;
        name: string;
        section: string;
        roomNumber: string;
        classTeacherId: number | null;
        wingId: number | null;
      };
      updateClassStmt.run(meta.name, meta.section, wingId, meta.roomNumber, cap, row.id);
      realClassMap.set(meta.rawClass, {
        id: row.id,
        name: meta.name,
        section: meta.section,
        roomNumber: meta.roomNumber,
        classTeacherId: row.classTeacherId,
        wingId,
        wingName: meta.wingName,
        gradeNum: meta.gradeNum,
        stream: meta.stream,
      });
    }

    // 5. Assign 1-to-1 Homeroom Teachers across all 96 real sections (reusing existing teachers first)
    const validClassIds = new Set(Array.from(realClassMap.values()).map((c) => c.id));
    db.prepare("UPDATE users SET assignedClassId = NULL WHERE role = 'TEACHER' AND assignedClassId IS NOT NULL").run();
    db.prepare('UPDATE classes SET classTeacherId = NULL').run();

    const existingTeachers = db
      .prepare("SELECT id, username, fullName, passwordHash FROM users WHERE role = 'TEACHER' ORDER BY id ASC")
      .all() as Array<{ id: number; username: string; fullName: string; passwordHash: string }>;

    const usedUsernames = new Set(
      (db.prepare('SELECT UPPER(username) AS u FROM users').all() as Array<{ u: string }>).map((r) => r.u)
    );
    const updateTeacherAssign = db.prepare(
      "UPDATE users SET assignedClassId = ?, wingId = ?, passwordHash = CASE WHEN passwordHash IS NULL OR passwordHash = '' OR passwordHash = 'UNASSIGNED' THEN ? ELSE passwordHash END, designation = ?, status = 'ACTIVE', mustChangePassword = 0 WHERE id = ?"
    );
    const updateClassTeacher = db.prepare('UPDATE classes SET classTeacherId = ? WHERE id = ?');
    const insertTeacher = db.prepare(`
      INSERT INTO users (
        username, role, fullName, email, phone, passwordHash, assignedClassId, wingId,
        designation, department, qualification, address, joiningDate, notes, status, mustChangePassword, createdAt
      ) VALUES (?, 'TEACHER', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', 0, ?)
    `);

    const orderedClasses = WHOLE_SCHOOL_CLASSES.map((m) => realClassMap.get(m.rawClass)!);
    let nextTchCode = 1;

    orderedClasses.forEach((cls, idx) => {
      const existingT = existingTeachers[idx];
      if (existingT) {
        updateTeacherAssign.run(
          cls.id,
          cls.wingId,
          teacherPassHash,
          `Homeroom Teacher · ${cls.name} - ${cls.section}`,
          existingT.id
        );
        updateClassTeacher.run(existingT.id, cls.id);
        cls.classTeacherId = existingT.id;
        return;
      }

      let code = `TCH-${String(nextTchCode).padStart(2, '0')}`;
      while (usedUsernames.has(code.toUpperCase())) {
        nextTchCode++;
        code = `TCH-${String(nextTchCode).padStart(2, '0')}`;
      }
      usedUsernames.add(code.toUpperCase());
      nextTchCode++;

      const first = TEACHER_FIRST_NAMES[idx % TEACHER_FIRST_NAMES.length];
      const sur = TEACHER_SURNAMES[(idx * 3 + Math.floor(idx / TEACHER_FIRST_NAMES.length)) % TEACHER_SURNAMES.length];
      const fullName = `${first} ${sur}`;
      const phoneDigits = String(9826500000 + idx * 1429).slice(0, 10);
      const tRes = insertTeacher.run(
        code,
        fullName,
        `${code.toLowerCase()}@mvaburhanpur.com`,
        `+91 ${phoneDigits.slice(0, 5)} ${phoneDigits.slice(5)}`,
        teacherPassHash,
        cls.id,
        cls.wingId,
        `Homeroom Teacher · ${cls.name} - ${cls.section}`,
        DEPARTMENTS[idx % DEPARTMENTS.length],
        QUALIFICATIONS[idx % QUALIFICATIONS.length],
        `${20 + (idx % 120)}, Faculty Enclave · Macro Vision Academy, Burhanpur`,
        `202${idx % 5}-04-01`,
        `Class Teacher for ${cls.wingName} (${cls.name} - ${cls.section})`,
        nowIso
      );
      const newTId = Number(tRes.lastInsertRowid);
      updateClassTeacher.run(newTId, cls.id);
      cls.classTeacherId = newTId;
    });

    // Clear any extra teacher links outside the 96 classes just in case
    if (existingTeachers.length > orderedClasses.length) {
      for (let i = orderedClasses.length; i < existingTeachers.length; i++) {
        const extra = existingTeachers[i];
        const hostCls = orderedClasses[i % orderedClasses.length];
        if (validClassIds.has(hostCls.id)) {
          db.prepare('UPDATE users SET wingId = ? WHERE id = ?').run(hostCls.wingId, extra.id);
        }
      }
    }

    // 6. Ensure Subjects, Class-Subjects, Exams, Starter Homework/Notes & Timetable for all 96 classes
    const subjects = db.prepare('SELECT id, name FROM subjects ORDER BY id ASC').all() as Array<{ id: number; name: string }>;
    const allTeachers = db
      .prepare("SELECT id, fullName FROM users WHERE role = 'TEACHER' ORDER BY id ASC")
      .all() as Array<{ id: number; fullName: string }>;
    const teacherNameById = new Map(allTeachers.map((t) => [t.id, t.fullName]));

    const insAlloc = db.prepare('INSERT OR IGNORE INTO class_subjects (classId, subjectId, teacherId) VALUES (?, ?, ?)');
    const insExam = db.prepare(`
      INSERT INTO exams (title, classId, subjectId, date, startTime, durationMin, roomHall, maxMarks)
      VALUES (?, ?, ?, ?, ?, ?, ?, 100)
    `);
    const insHw = db.prepare(`
      INSERT INTO homework (classId, subjectId, teacherId, title, instructions, dueDate, priority, maxScore, attachmentName, createdAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insNote = db.prepare(`
      INSERT INTO notes (classId, subjectId, teacherId, chapter, topic, summary, fileName, createdAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insTt = db.prepare(`
      INSERT INTO timetable (classId, dayOfWeek, periodNo, timeSlot, subjectName, teacherName, room)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const timeSlots = [
      '08:15 – 09:00',
      '09:00 – 09:45',
      '09:45 – 10:30',
      '10:45 – 11:30',
      '11:30 – 12:15',
      '12:15 – 01:00',
    ];

    const examByClassId = new Map<number, number>();
    for (const cls of orderedClasses) {
      const tId = cls.classTeacherId || allTeachers[0]?.id || 1;
      const tName = teacherNameById.get(tId) || 'MVA Faculty';

      subjects.forEach((subj, sIdx) => {
        const assignedT = sIdx === 0 || allTeachers.length === 0 ? tId : allTeachers[(cls.id + sIdx) % allTeachers.length].id;
        insAlloc.run(cls.id, subj.id, assignedT);
      });

      const existingEx = db
        .prepare('SELECT id FROM exams WHERE classId = ? ORDER BY id ASC LIMIT 1')
        .get(cls.id) as { id: number } | undefined;
      if (existingEx) {
        examByClassId.set(cls.id, existingEx.id);
      } else if (subjects.length >= 2) {
        const ex1 = insExam.run(
          'Mid-Term Assessment 2026',
          cls.id,
          subjects[0].id,
          '2026-10-12',
          '09:00 AM',
          180,
          `${cls.wingName} · Room ${cls.roomNumber}`
        );
        insExam.run(
          'Term-2 Assessment 2026',
          cls.id,
          subjects[1].id,
          '2026-12-12',
          '09:00 AM',
          180,
          `${cls.wingName} · Room ${cls.roomNumber}`
        );
        examByClassId.set(cls.id, Number(ex1.lastInsertRowid));
      }

      const slug = buildSectionSlug(cls.section);
      const hasHw = db.prepare('SELECT 1 FROM homework WHERE classId = ? LIMIT 1').get(cls.id);
      if (!hasHw && subjects.length >= 2) {
        insHw.run(
          cls.id,
          subjects[0].id,
          tId,
          `${cls.name} Problem Solving Practice`,
          `Complete practice worksheet exercises for ${cls.name} - ${cls.section} and submit in notebook.`,
          '2026-12-18',
          'High',
          25,
          `hw_${cls.gradeNum}_${slug}.pdf`,
          nowIso
        );
        insHw.run(
          cls.id,
          subjects[1].id,
          tId,
          `${cls.name} Science & Lab Observation`,
          `Review classroom activity observations and key definitions for ${cls.name} - ${cls.section}.`,
          '2026-12-20',
          'Medium',
          20,
          `lab_${cls.gradeNum}_${slug}.pdf`,
          nowIso
        );
      }

      const hasNotes = db.prepare('SELECT 1 FROM notes WHERE classId = ? LIMIT 1').get(cls.id);
      if (!hasNotes && subjects.length >= 2) {
        insNote.run(
          cls.id,
          subjects[0].id,
          tId,
          'Unit 4 · Core Concepts',
          `${cls.name} - ${cls.section} Formula & Revision Digest`,
          `Structured study digest and solved examples curated for ${cls.name} - ${cls.section}.`,
          `notes_math_${cls.gradeNum}_${slug}.pdf`,
          nowIso
        );
        insNote.run(
          cls.id,
          subjects[1].id,
          tId,
          'Unit 3 · Applied Concepts & Viva',
          `${cls.name} - ${cls.section} Chapter Summary`,
          `Concise concepts, key diagrams, and exam checkpoints for term revision.`,
          `notes_sci_${cls.gradeNum}_${slug}.pdf`,
          nowIso
        );
      }

      const hasTt = db.prepare('SELECT 1 FROM timetable WHERE classId = ? LIMIT 1').get(cls.id);
      if (!hasTt) {
        const roomLabel = `Room ${cls.roomNumber}`;
        const periodSpecs = [
          [subjects[0]?.name || 'Mathematics', tName, roomLabel],
          [subjects[1]?.name || 'Science & Robotics', allTeachers[(cls.id + 1) % Math.max(1, allTeachers.length)]?.fullName || tName, 'Science Lab'],
          [subjects[2]?.name || 'English Literature', allTeachers[(cls.id + 2) % Math.max(1, allTeachers.length)]?.fullName || tName, roomLabel],
          [subjects[4]?.name || 'Computer Science & AI', allTeachers[(cls.id + 4) % Math.max(1, allTeachers.length)]?.fullName || tName, 'Chronosphere iMac Lab'],
          [subjects[3]?.name || 'Social Studies', allTeachers[(cls.id + 3) % Math.max(1, allTeachers.length)]?.fullName || tName, roomLabel],
          [subjects[5]?.name || 'Hindi Sahitya', allTeachers[(cls.id + 5) % Math.max(1, allTeachers.length)]?.fullName || tName, roomLabel],
        ];
        days.forEach((day, dIdx) => {
          timeSlots.forEach((ts, pIdx) => {
            const rot = periodSpecs[(pIdx + dIdx) % periodSpecs.length];
            insTt.run(cls.id, day, pIdx + 1, ts, rot[0], rot[1], rot[2]);
          });
        });
      }
    }

    // 7. Insert ALL 3,952 real students from Student_ID_Google_AI_Studio.csv
    //    - Login Username (users.username & students.schoolId & students.admissionNumber) = Admission No.
    //    - Password (users.passwordHash) = Current Section Name (classes.section)
    const insertStudentStmt = db.prepare(`
      INSERT INTO students (
        schoolId, admissionNumber, academicSession, fullName, classId, rollNumber, dob, birthPlace,
        admissionDate, gender, bloodGroup, nationality, religion, category, motherTongue,
        stream, secondLanguage, admissionType, aadhaarMasked, apaarId, penNumber, samagraId,
        fatherName, fatherOccupation, fatherQualification, fatherPhone,
        motherName, motherOccupation, motherQualification, motherPhone,
        guardianPhone, alternatePhone, emergencyContact, guardianEmail, annualFamilyIncome,
        previousSchool, previousSchoolBoard, previousClassPassed, tcNumber, tcIssueDate, tcStatus,
        address, city, district, state, pinCode, permanentAddress,
        studentMode, hostelName, transportRoute, ewsScholarship, medicalNotes, allergies,
        heightCm, weightKg, documentsVerified, portalEnabled, attendanceRate, avgScore, status
      ) VALUES (
        ?, ?, '2026-2027', ?, ?, ?, ?, 'Burhanpur, MP',
        '2026-04-01', ?, 'O+', 'Indian', 'Indian', 'General', 'Hindi',
        ?, 'Hindi', 'Regular Admission', '', '', '', '',
        ?, '', '', '',
        '', '', '', '',
        '', '', '', '', '',
        'Macro Vision Academy', ?, ?, '', '', 'Verified',
        'Burhanpur, Madhya Pradesh', 'Burhanpur', 'Burhanpur', 'Madhya Pradesh', '450331', 'Burhanpur, Madhya Pradesh - 450331',
        'Day Scholar', 'None (Day Scholar)', 'Burhanpur Campus Route', 'None', ?, 'None',
        ?, ?, 'Birth Certificate, Previous Marksheet, Aadhaar Card, Photos', 1, ?, ?, 'ACTIVE'
      )
    `);

    const insertStudentUserStmt = db.prepare(`
      INSERT INTO users (
        username, role, fullName, email, phone, passwordHash, assignedClassId, wingId,
        designation, status, mustChangePassword, createdAt
      ) VALUES (?, 'STUDENT', ?, '', '', ?, ?, ?, ?, 'ACTIVE', 0, ?)
    `);

    const insertMarkStmt = db.prepare(`
      INSERT OR IGNORE INTO marks (studentId, subjectId, examId, marksObtained, maxMarks, grade, remark, enteredBy, createdAt)
      VALUES (?, ?, ?, ?, 100, ?, ?, ?, ?)
    `);

    const insertAttStmt = db.prepare(`
      INSERT OR IGNORE INTO attendance (studentId, classId, date, status, note)
      VALUES (?, ?, ?, ?, ?)
    `);

    const insertChronoStmt = db.prepare(`
      INSERT INTO chronosphere_feedback (
        studentId, teacherId, teacherName, labTrack, termLabel, projectTitle,
        technicalScore, codingRating, roboticsRating, innovationRating, proficiencyLevel,
        strengths, areasToImprove, mentorComment, createdAt, updatedAt
      ) VALUES (?, ?, ?, ?, 'Term 1 · 2026-27', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertFeeStmt = db.prepare(`
      INSERT INTO fees (studentId, title, category, amount, dueDate, status, receiptNumber, utrRef, paymentMethod, payerName, payerMobile, paidAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    // Build last 6 non-Sunday school dates for initial attendance view
    const schoolDates: string[] = [];
    const today = new Date();
    for (let d = 0; schoolDates.length < 6 && d < 16; d++) {
      const dt = new Date(today);
      dt.setDate(today.getDate() - d);
      if (dt.getDay() === 0) continue;
      schoolDates.push(dt.toISOString().slice(0, 10));
    }

    const markRemarks = [
      'Consistent conceptual accuracy and neat working steps.',
      'Good participation across theory and classroom exercises.',
      'Steady academic progress; keep practicing numerical problems.',
      'Strong analytical clarity and well-organized class notes.',
    ];

    let insertedCount = 0;
    for (const row of WHOLE_SCHOOL_STUDENTS) {
      const cls = realClassMap.get(row.rawClass);
      if (!cls) continue;

      const seed = row.rollNumber * 31 + cls.id * 17 + row.admissionNo.length * 13;
      const avgScore = Number((74 + (seed % 23) + ((row.rollNumber % 9) * 0.1)).toFixed(1));
      const attendanceRate = Number((87 + ((seed * 3) % 12) + ((row.rollNumber % 8) * 0.1)).toFixed(1));
      const birthYear = Math.max(2007, 2026 - (5 + cls.gradeNum));
      const birthMonth = String(((seed + row.rollNumber) % 12) + 1).padStart(2, '0');
      const birthDay = String(((seed * 3 + row.rollNumber) % 28) + 1).padStart(2, '0');
      const dob = `${birthYear}-${birthMonth}-${birthDay}`;
      const prevClassPassed = cls.gradeNum > 1 ? `Class ${cls.gradeNum - 1}` : 'UKG / Pre-Primary';
      const heightCm = String(110 + cls.gradeNum * 5 + (seed % 10));
      const weightKg = String(20 + cls.gradeNum * 3 + (seed % 9));
      const fatherLabel = row.fatherName || 'Guardian';
      const medicalNotes = `${cls.wingName} · Board: ${row.board}`;

      const stuRes = insertStudentStmt.run(
        row.admissionNo,
        row.admissionNo,
        row.fullName,
        cls.id,
        row.rollNumber,
        dob,
        row.gender,
        cls.stream,
        fatherLabel,
        row.board,
        prevClassPassed,
        medicalNotes,
        heightCm,
        weightKg,
        attendanceRate,
        avgScore
      );
      const studentId = Number(stuRes.lastInsertRowid);

      const passHash = sectionPassHashMap.get(cls.section) || hashPasswordFn(cls.section);
      insertStudentUserStmt.run(
        row.admissionNo,
        row.fullName,
        passHash,
        cls.id,
        cls.wingId,
        `Student · ${cls.name} - ${cls.section}`,
        nowIso
      );

      // Seed marks across all core subjects for Mid-Term exam
      const exId = examByClassId.get(cls.id) || 1;
      const teacherId = cls.classTeacherId || allTeachers[0]?.id || 1;
      const teacherName = teacherNameById.get(teacherId) || 'MVA Faculty';
      subjects.forEach((subj, sIdx) => {
        const score = Math.min(99, Math.max(58, Math.round(avgScore - 6 + ((seed + subj.id * 7 + sIdx * 5) % 15))));
        insertMarkStmt.run(
          studentId,
          subj.id,
          exId,
          score,
          computeGradeFn(score),
          markRemarks[(studentId + sIdx) % markRemarks.length],
          teacherId,
          nowIso
        );
      });

      // Seed recent 6-day attendance
      schoolDates.forEach((isoDate, dIdx) => {
        const mod = (studentId * 11 + dIdx * 7) % 37;
        const status = mod === 0 ? 'Absent' : mod === 13 ? 'Late' : 'Present';
        const note = status === 'Absent' ? 'Parent leave note submitted' : '';
        insertAttStmt.run(studentId, cls.id, isoDate, status, note);
      });

      // Seed Chronosphere evaluation
      const techScore = Math.min(98, Math.max(70, Math.round(avgScore + ((seed % 7) - 3))));
      const codingRating = techScore >= 90 ? 5 : techScore >= 78 ? 4 : 3;
      const roboticsRating = techScore >= 88 ? 5 : techScore >= 76 ? 4 : 3;
      const innovationRating = techScore >= 91 ? 5 : techScore >= 80 ? 4 : 3;
      const proficiency = techScore >= 90 ? 'Exemplary' : techScore >= 78 ? 'Proficient' : 'Developing';
      const track = CHRONO_TRACKS[seed % CHRONO_TRACKS.length];
      const projectTitle = CHRONO_PROJECTS[seed % CHRONO_PROJECTS.length];
      insertChronoStmt.run(
        studentId,
        teacherId,
        teacherName,
        track,
        projectTitle,
        techScore,
        codingRating,
        roboticsRating,
        innovationRating,
        proficiency,
        'Clear practical fundamentals and steady classroom participation.',
        'Continue timed practice ahead of upcoming term assessments.',
        `${row.fullName} completed Term 1 milestones in ${track} (${cls.name} - ${cls.section}).`,
        nowIso,
        nowIso
      );

      // Seed Term 1 Paid + Term 2 Fee invoice
      const termFee = feeForGrade(cls.gradeNum);
      insertFeeStmt.run(
        studentId,
        `Term 1 Tuition Fee (${cls.name})`,
        'Tuition',
        termFee,
        '2026-07-15',
        'Paid',
        `MVA-REC-2026-${String(studentId).padStart(5, '0')}`,
        `UTR26T1${String(studentId).padStart(6, '0')}`,
        'UPI Verified',
        fatherLabel,
        '',
        '2026-07-12T10:15:00.000Z'
      );

      const feeSlot = studentId % 10;
      if (feeSlot < 2) {
        insertFeeStmt.run(
          studentId,
          'Term 2 Tuition & Chronosphere Lab Fee',
          'Tuition',
          termFee,
          '2026-12-20',
          'Paid',
          `MVA-REC-2026-T2-${String(studentId).padStart(5, '0')}`,
          `UTR26T2${String(studentId).padStart(6, '0')}`,
          'UPI Verified',
          fatherLabel,
          '',
          '2026-11-28T11:20:00.000Z'
        );
      } else {
        insertFeeStmt.run(
          studentId,
          'Term 2 Tuition & Chronosphere Lab Fee',
          'Tuition',
          termFee,
          '2026-12-20',
          feeSlot === 9 ? 'Overdue' : 'Pending',
          null,
          null,
          null,
          null,
          null,
          null
        );
      }

      insertedCount++;
    }

    db.prepare(`
      INSERT INTO audit_logs (actorUsername, actorRole, action, target, details, createdAt)
      VALUES ('Adminmva', 'ADMIN', 'WHOLE_SCHOOL_REAL_ROSTER_CSV_V1', '96 Sections · 3,952 Real Students', ?, ?)
    `).run(
      `Replaced all demo student data with ${insertedCount} real students across ${WHOLE_SCHOOL_CLASSES.length} real sections using Admission No. login IDs and current section name passwords.`,
      nowIso
    );

    db.exec('COMMIT');
    console.log(
      `[MVA DB] Loaded ${insertedCount} real students across ${WHOLE_SCHOOL_CLASSES.length} real sections in ${Date.now() - startMs}ms`
    );
  } catch (err) {
    db.exec('ROLLBACK');
    console.error('[MVA DB] Whole-school roster migration failed:', err);
    throw err;
  }
}
