import type { DatabaseSync } from 'node:sqlite';
import {
  CLASS_9_PARADISE_SECTIONS,
  CLASS_9_PARADISE_STUDENTS,
} from './class9ParadiseData';

const PARADISE_TEACHER_CANDIDATES = [
  { fullName: 'Mr. Vivek Deshpande', dept: 'Mathematics', qual: 'M.Sc., B.Ed.' },
  { fullName: 'Mrs. Pallavi Kulkarni', dept: 'Sciences & Robotics', qual: 'M.Sc., M.Ed.' },
  { fullName: 'Mr. Rohit Sharma', dept: 'English Literature', qual: 'M.A., B.Ed.' },
  { fullName: 'Ms. Ananya Verma', dept: 'Chronosphere AI & CS', qual: 'B.Tech., B.Ed.' },
  { fullName: 'Mr. Rajesh Tiwari', dept: 'Social Studies', qual: 'M.A., NET' },
  { fullName: 'Mrs. Kavita Joshi', dept: 'Hindi & Languages', qual: 'M.A., M.Ed.' },
  { fullName: 'Mr. Deepak Patidar', dept: 'Mathematics', qual: 'M.Sc., B.Ed.' },
  { fullName: 'Ms. Shruti Agrawal', dept: 'Sciences & Robotics', qual: 'M.Sc., B.Ed.' },
  { fullName: 'Mr. Pradeep Rathore', dept: 'Chronosphere AI & CS', qual: 'M.C.A., B.Ed.' },
  { fullName: 'Mrs. Sunita Verma', dept: 'English Literature', qual: 'M.A., M.Ed.' },
  { fullName: 'Mr. Sandeep Kushwah', dept: 'Social Studies', qual: 'M.A., B.Ed.' },
];

const CITIES = ['Burhanpur', 'Khandwa', 'Nepanagar', 'Shahpur', 'Indore', 'Raver'];
const LOCALITIES = [
  'Shanwara Gate', 'Lalbagh Road', 'Sindhi Basti', 'Shikarpura', 'Indira Colony',
  'Mahajan Peth', 'Civil Lines', 'Hatnur Road', 'Renuka Mata Colony', 'Ekta Nagar',
  'Patel Nagar', 'Azad Nagar',
];
const BLOOD_GROUPS = ['O+', 'A+', 'B+', 'AB+', 'O-', 'A-', 'B-'];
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

export function seedClass9ParadiseWing(
  db: DatabaseSync,
  hashPasswordFn: (password: string) => string,
  computeGradeFn: (pct: number) => string
): void {
  const paradiseWing = db
    .prepare("SELECT id, name FROM wings WHERE name = 'Paradise Wing' LIMIT 1")
    .get() as { id: number; name: string } | undefined;

  if (!paradiseWing) return;

  // The marks-based section reshuffle is applied once. Once this migration has
  // completed, later startups must leave the live roster untouched.
  const newSectionsMigrated = db
    .prepare("SELECT 1 FROM audit_logs WHERE action = 'CLASS_9_PARADISE_NEW_SECTIONS_V2' LIMIT 1")
    .get();

  if (newSectionsMigrated) {
    return;
  }

  const startMs = Date.now();
  const nowIso = new Date().toISOString();

  // Pre-hash section passwords (once per section so startup stays fast while using real scrypt hashes)
  const sectionPassHashMap = new Map<string, string>();
  for (const secMeta of CLASS_9_PARADISE_SECTIONS) {
    sectionPassHashMap.set(secMeta.section, hashPasswordFn(secMeta.section));
  }
  const teacherPassHash = hashPasswordFn('Teacher@123');

  db.exec('BEGIN TRANSACTION');
  try {
    // 1. Clean up synthetic demo Class 9 sections inside Paradise Wing (A, B, C) while preserving Divine Wing (D, E)
    const legacyParadiseClasses = db
      .prepare(
        `SELECT id, name, section, classTeacherId
         FROM classes
         WHERE name = 'Class 9' AND wingId = ? AND UPPER(section) IN ('A', 'B', 'C')`
      )
      .all(paradiseWing.id) as Array<{
      id: number;
      name: string;
      section: string;
      classTeacherId: number | null;
    }>;

    const recycledTeacherIds: number[] = [];
    for (const oldCls of legacyParadiseClasses) {
      if (oldCls.classTeacherId) {
        recycledTeacherIds.push(oldCls.classTeacherId);
      }
      const nonDemoStudent = db
        .prepare("SELECT 1 FROM students WHERE classId = ? AND UPPER(schoolId) NOT LIKE 'STU-09%' LIMIT 1")
        .get(oldCls.id);
      if (nonDemoStudent) continue;

      const demoStudentIds = (
        db.prepare('SELECT id, schoolId FROM students WHERE classId = ?').all(oldCls.id) as Array<{
          id: number;
          schoolId: string;
        }>
      );
      if (demoStudentIds.length > 0) {
        db.prepare(
          `DELETE FROM notifications WHERE userId IN (
             SELECT u.id FROM users u JOIN students s ON UPPER(s.schoolId) = UPPER(u.username)
             WHERE u.role = 'STUDENT' AND s.classId = ?
           )`
        ).run(oldCls.id);
        db.prepare(
          `DELETE FROM messages WHERE senderId IN (
             SELECT u.id FROM users u JOIN students s ON UPPER(s.schoolId) = UPPER(u.username)
             WHERE u.role = 'STUDENT' AND s.classId = ?
           ) OR recipientId IN (
             SELECT u.id FROM users u JOIN students s ON UPPER(s.schoolId) = UPPER(u.username)
             WHERE u.role = 'STUDENT' AND s.classId = ?
           )`
        ).run(oldCls.id, oldCls.id);
        db.prepare(
          `DELETE FROM users WHERE role = 'STUDENT' AND UPPER(username) IN (
             SELECT UPPER(schoolId) FROM students WHERE classId = ?
           )`
        ).run(oldCls.id);
        db.prepare('DELETE FROM parent_links WHERE studentId IN (SELECT id FROM students WHERE classId = ?)').run(oldCls.id);
        db.prepare('DELETE FROM student_class_history WHERE studentId IN (SELECT id FROM students WHERE classId = ?)').run(oldCls.id);
        db.prepare('DELETE FROM fees WHERE studentId IN (SELECT id FROM students WHERE classId = ?)').run(oldCls.id);
        db.prepare('DELETE FROM marks WHERE studentId IN (SELECT id FROM students WHERE classId = ?)').run(oldCls.id);
        db.prepare('DELETE FROM attendance WHERE studentId IN (SELECT id FROM students WHERE classId = ?)').run(oldCls.id);
        db.prepare('DELETE FROM activities WHERE studentId IN (SELECT id FROM students WHERE classId = ?)').run(oldCls.id);
        db.prepare('DELETE FROM remarks WHERE studentId IN (SELECT id FROM students WHERE classId = ?)').run(oldCls.id);
        db.prepare('DELETE FROM chronosphere_feedback WHERE studentId IN (SELECT id FROM students WHERE classId = ?)').run(oldCls.id);
        db.prepare('DELETE FROM cloud_notes WHERE studentId IN (SELECT id FROM students WHERE classId = ?)').run(oldCls.id);
        db.prepare('DELETE FROM students WHERE classId = ?').run(oldCls.id);
      }

      db.prepare('DELETE FROM class_subjects WHERE classId = ?').run(oldCls.id);
      db.prepare('DELETE FROM homework WHERE classId = ?').run(oldCls.id);
      db.prepare('DELETE FROM notes WHERE classId = ?').run(oldCls.id);
      db.prepare('DELETE FROM timetable WHERE classId = ?').run(oldCls.id);
      db.prepare('DELETE FROM exams WHERE classId = ?').run(oldCls.id);
      db.prepare("UPDATE users SET assignedClassId = NULL WHERE assignedClassId = ? AND role = 'TEACHER'").run(oldCls.id);
      db.prepare('DELETE FROM classes WHERE id = ?').run(oldCls.id);
    }

    // 2. Ensure all 7 real Class 9th Paradise Wing sections exist
    const insertClassStmt = db.prepare(`
      INSERT OR IGNORE INTO classes (name, section, roomNumber, classTeacherId, wingId, capacity)
      VALUES ('Class 9', ?, ?, NULL, ?, 80)
    `);
    const classBySection = new Map<
      string,
      { id: number; name: string; section: string; roomNumber: string; classTeacherId: number | null }
    >();

    for (const secMeta of CLASS_9_PARADISE_SECTIONS) {
      insertClassStmt.run(secMeta.section, secMeta.roomNumber, paradiseWing.id);
      const clsRow = db
        .prepare("SELECT id, name, section, roomNumber, classTeacherId FROM classes WHERE name = 'Class 9' AND UPPER(section) = UPPER(?) LIMIT 1")
        .get(secMeta.section) as {
        id: number;
        name: string;
        section: string;
        roomNumber: string;
        classTeacherId: number | null;
      };
      db.prepare(
        'UPDATE classes SET wingId = ?, capacity = MAX(capacity, 80), roomNumber = ? WHERE id = ?'
      ).run(paradiseWing.id, secMeta.roomNumber, clsRow.id);
      clsRow.roomNumber = secMeta.roomNumber;
      classBySection.set(secMeta.section, clsRow);
    }

    // 3. Ensure each of the 7 classes has a Homeroom Teacher in Paradise Wing
    const usedUsernames = new Set(
      (db.prepare('SELECT UPPER(username) AS u FROM users').all() as Array<{ u: string }>).map((r) => r.u)
    );
    let nextTchNum = 61;
    const insertTeacherStmt = db.prepare(`
      INSERT INTO users (
        username, role, fullName, email, phone, passwordHash, assignedClassId, wingId,
        designation, department, qualification, address, joiningDate, notes, status, mustChangePassword, createdAt
      ) VALUES (?, 'TEACHER', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', 0, ?)
    `);

    const uniqueRecycled = Array.from(new Set(recycledTeacherIds));
    CLASS_9_PARADISE_SECTIONS.forEach((secMeta, idx) => {
      const clsRow = classBySection.get(secMeta.section)!;
      if (clsRow.classTeacherId) {
        const tExists = db.prepare("SELECT id FROM users WHERE id = ? AND role = 'TEACHER'").get(clsRow.classTeacherId);
        if (tExists) {
          db.prepare('UPDATE users SET assignedClassId = ?, wingId = ? WHERE id = ?').run(
            clsRow.id,
            paradiseWing.id,
            clsRow.classTeacherId
          );
          return;
        }
      }

      const recycledId = uniqueRecycled[idx];
      if (recycledId) {
        const recycledRow = db.prepare("SELECT id FROM users WHERE id = ? AND role = 'TEACHER'").get(recycledId) as
          | { id: number }
          | undefined;
        if (recycledRow) {
          db.prepare('UPDATE classes SET classTeacherId = ? WHERE id = ?').run(recycledId, clsRow.id);
          db.prepare('UPDATE users SET assignedClassId = ?, wingId = ? WHERE id = ?').run(
            clsRow.id,
            paradiseWing.id,
            recycledId
          );
          clsRow.classTeacherId = recycledId;
          return;
        }
      }

      let code = `TCH-${String(nextTchNum).padStart(2, '0')}`;
      while (usedUsernames.has(code.toUpperCase())) {
        nextTchNum++;
        code = `TCH-${String(nextTchNum).padStart(2, '0')}`;
      }
      usedUsernames.add(code.toUpperCase());
      nextTchNum++;

      const cand = PARADISE_TEACHER_CANDIDATES[idx % PARADISE_TEACHER_CANDIDATES.length];
      const phoneDigits = String(9826400000 + idx * 1931).slice(0, 10);
      const tRes = insertTeacherStmt.run(
        code,
        cand.fullName,
        `${code.toLowerCase()}@mvaburhanpur.com`,
        `+91 ${phoneDigits.slice(0, 5)} ${phoneDigits.slice(5)}`,
        teacherPassHash,
        clsRow.id,
        paradiseWing.id,
        `Homeroom Teacher · Class 9 - ${secMeta.section}`,
        cand.dept,
        cand.qual,
        `${30 + idx * 4}, Faculty Enclave · Macro Vision Academy, Burhanpur`,
        `202${idx % 4}-04-01`,
        `Class Teacher for Paradise Wing (Class 9 - ${secMeta.section})`,
        nowIso
      );
      const newTId = Number(tRes.lastInsertRowid);
      db.prepare('UPDATE classes SET classTeacherId = ? WHERE id = ?').run(newTId, clsRow.id);
      clsRow.classTeacherId = newTId;
    });

    // 4. Ensure Subjects, Class-Subjects, Exams, Homework, Notes & Timetable for the 7 sections
    const subjects = db.prepare('SELECT id, name FROM subjects ORDER BY id ASC').all() as Array<{
      id: number;
      name: string;
    }>;
    const paradiseTeachers = db
      .prepare("SELECT id, fullName FROM users WHERE role = 'TEACHER' AND wingId = ? ORDER BY id ASC")
      .all(paradiseWing.id) as Array<{ id: number; fullName: string }>;
    const fallbackTeacher =
      paradiseTeachers[0] ||
      (db.prepare("SELECT id, fullName FROM users WHERE role = 'TEACHER' ORDER BY id ASC LIMIT 1").get() as {
        id: number;
        fullName: string;
      });
    const teacherNameById = new Map<number, string>(paradiseTeachers.map((t) => [t.id, t.fullName]));

    const insertAlloc = db.prepare('INSERT OR IGNORE INTO class_subjects (classId, subjectId, teacherId) VALUES (?, ?, ?)');
    const insertExam = db.prepare(`
      INSERT INTO exams (title, classId, subjectId, date, startTime, durationMin, roomHall, maxMarks)
      VALUES (?, ?, ?, ?, ?, ?, ?, 100)
    `);
    const insertHw = db.prepare(`
      INSERT INTO homework (classId, subjectId, teacherId, title, instructions, dueDate, priority, maxScore, attachmentName, createdAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertNote = db.prepare(`
      INSERT INTO notes (classId, subjectId, teacherId, chapter, topic, summary, fileName, createdAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertTt = db.prepare(`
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
    for (const secMeta of CLASS_9_PARADISE_SECTIONS) {
      const clsRow = classBySection.get(secMeta.section)!;
      const tId = clsRow.classTeacherId || fallbackTeacher?.id || 1;
      const tName = teacherNameById.get(tId) || fallbackTeacher?.fullName || 'Paradise Wing Faculty';

      subjects.forEach((subj, sIdx) => {
        const assignedTeacher =
          sIdx === 0 || paradiseTeachers.length === 0
            ? tId
            : paradiseTeachers[(clsRow.id + sIdx) % paradiseTeachers.length].id;
        insertAlloc.run(clsRow.id, subj.id, assignedTeacher);
      });

      const existingExam = db
        .prepare('SELECT id FROM exams WHERE classId = ? ORDER BY id ASC LIMIT 1')
        .get(clsRow.id) as { id: number } | undefined;
      if (existingExam) {
        examByClassId.set(clsRow.id, existingExam.id);
      } else if (subjects.length >= 2) {
        const ex1 = insertExam.run(
          'Mid-Term Assessment 2026',
          clsRow.id,
          subjects[0].id,
          '2026-10-12',
          '09:00 AM',
          180,
          `Paradise Wing · Room ${clsRow.roomNumber}`
        );
        insertExam.run(
          'Term-2 Assessment 2026',
          clsRow.id,
          subjects[1].id,
          '2026-12-12',
          '09:00 AM',
          180,
          `Paradise Wing · Room ${clsRow.roomNumber}`
        );
        examByClassId.set(clsRow.id, Number(ex1.lastInsertRowid));
      }

      const hwExists = db.prepare('SELECT 1 FROM homework WHERE classId = ? LIMIT 1').get(clsRow.id);
      if (!hwExists && subjects.length >= 3) {
        insertHw.run(
          clsRow.id,
          subjects[0].id,
          tId,
          'Class 9 Problem Solving Set · Unit 4',
          `Complete practice exercises 1–12 for Class 9 - ${secMeta.section} and verify solutions in class register.`,
          '2026-12-14',
          'High',
          25,
          `math_9_${secMeta.section.toLowerCase()}.pdf`,
          nowIso
        );
        insertHw.run(
          clsRow.id,
          subjects[1].id,
          tId,
          'Class 9 Science Observation & Lab Journal',
          `Record practical diagram, observations, and inference table for this week’s Paradise Wing lab.`,
          '2026-12-16',
          'Medium',
          20,
          `science_9_${secMeta.section.toLowerCase()}.pdf`,
          nowIso
        );
      }

      const noteExists = db.prepare('SELECT 1 FROM notes WHERE classId = ? LIMIT 1').get(clsRow.id);
      if (!noteExists && subjects.length >= 2) {
        insertNote.run(
          clsRow.id,
          subjects[0].id,
          tId,
          'Chapter 4 · Core Concepts',
          `Class 9 - ${secMeta.section} Formula & Concept Digest`,
          `Concise chapter revision notes curated for Class 9 - ${secMeta.section} students.`,
          `notes_math_9_${secMeta.section.toLowerCase()}.pdf`,
          nowIso
        );
        insertNote.run(
          clsRow.id,
          subjects[1].id,
          tId,
          'Unit 3 · Applied Science & Experiments',
          `Class 9 - ${secMeta.section} Visual Summary & Viva Guide`,
          `Key definitions, labelled diagrams, and viva-voce checkpoints for term assessments.`,
          `notes_sci_9_${secMeta.section.toLowerCase()}.pdf`,
          nowIso
        );
      }

      const ttExists = db.prepare('SELECT 1 FROM timetable WHERE classId = ? LIMIT 1').get(clsRow.id);
      if (!ttExists) {
        const roomLabel = `Room ${clsRow.roomNumber}`;
        const periodSpecs = [
          [subjects[0]?.name || 'Mathematics', tName, roomLabel],
          [subjects[1]?.name || 'Science & Robotics', paradiseTeachers[1 % Math.max(1, paradiseTeachers.length)]?.fullName || tName, 'Science Lab'],
          [subjects[2]?.name || 'English Literature', paradiseTeachers[2 % Math.max(1, paradiseTeachers.length)]?.fullName || tName, roomLabel],
          [subjects[4]?.name || 'Computer Science & AI', paradiseTeachers[3 % Math.max(1, paradiseTeachers.length)]?.fullName || tName, 'Chronosphere iMac Lab'],
          [subjects[3]?.name || 'Social Studies', paradiseTeachers[4 % Math.max(1, paradiseTeachers.length)]?.fullName || tName, roomLabel],
          [subjects[5]?.name || 'Hindi Sahitya', paradiseTeachers[5 % Math.max(1, paradiseTeachers.length)]?.fullName || tName, roomLabel],
        ];
        days.forEach((day, dIdx) => {
          timeSlots.forEach((ts, pIdx) => {
            const rot = periodSpecs[(pIdx + dIdx) % periodSpecs.length];
            insertTt.run(clsRow.id, day, pIdx + 1, ts, rot[0], rot[1], rot[2]);
          });
        });
      }
    }

    // 5. Upsert all 326 Class 9th Students & their LMS ID + Section-Name Password Logins
    const findStudentBySchoolId = db.prepare('SELECT id FROM students WHERE UPPER(schoolId) = UPPER(?) LIMIT 1');
    const findUserByUsername = db.prepare('SELECT id FROM users WHERE UPPER(username) = UPPER(?) LIMIT 1');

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
        heightCm, weightKg, documentsVerified, avgScore, attendanceRate, portalEnabled, status
      ) VALUES (
        ?, ?, '2026-2027', ?, ?, ?, ?, ?,
        '2026-04-01', ?, ?, 'Indian', 'Hindu', 'General', 'Hindi',
        'General', 'Hindi', 'Regular Admission', ?, ?, ?, ?,
        ?, 'Business / Service', 'Graduate', ?,
        ?, 'Homemaker', 'Graduate', ?,
        ?, ?, ?, ?, '₹8–15 LPA',
        'MVA Junior Wing', 'CBSE', 'Class 8', '', '', 'Internal Promotion',
        ?, ?, ?, 'Madhya Pradesh', '450331', ?,
        ?, ?, ?, 'None', ?, 'None',
        ?, ?, 'Birth Certificate, Aadhaar Card, Samagra ID, Photos', ?, ?, 1, 'ACTIVE'
      )
    `);

    const updateStudentStmt = db.prepare(`
      UPDATE students SET
        fullName = ?,
        fatherName = ?,
        classId = ?,
        rollNumber = ?,
        gender = ?,
        portalEnabled = 1,
        status = 'ACTIVE'
      WHERE id = ?
    `);

    const insertUserStmt = db.prepare(`
      INSERT INTO users (
        username, role, fullName, email, phone, passwordHash, assignedClassId, wingId,
        designation, status, mustChangePassword, createdAt
      ) VALUES (?, 'STUDENT', ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', 0, ?)
    `);

    const updateUserStmt = db.prepare(`
      UPDATE users SET
        username = ?,
        role = 'STUDENT',
        fullName = ?,
        passwordHash = ?,
        assignedClassId = ?,
        wingId = ?,
        designation = ?,
        status = 'ACTIVE',
        mustChangePassword = 0
      WHERE id = ?
    `);

    const insertMark = db.prepare(`
      INSERT OR IGNORE INTO marks (studentId, subjectId, examId, marksObtained, maxMarks, grade, remark, enteredBy, createdAt)
      VALUES (?, ?, ?, ?, 100, ?, 'Consistent Class 9 performance.', ?, ?)
    `);
    const insertAtt = db.prepare(`
      INSERT OR IGNORE INTO attendance (studentId, classId, date, status, note)
      VALUES (?, ?, ?, ?, ?)
    `);
    const insertChrono = db.prepare(`
      INSERT INTO chronosphere_feedback (
        studentId, teacherId, teacherName, labTrack, termLabel, projectTitle,
        technicalScore, codingRating, roboticsRating, innovationRating, proficiencyLevel,
        strengths, areasToImprove, mentorComment, createdAt, updatedAt
      ) VALUES (?, ?, ?, ?, 'Term 1 · 2026-27', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertFee = db.prepare(`
      INSERT INTO fees (studentId, title, category, amount, dueDate, status, receiptNumber, utrRef, paymentMethod, payerName, payerMobile, paidAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const schoolDates: string[] = [];
    const today = new Date();
    for (let d = 0; schoolDates.length < 8 && d < 20; d++) {
      const dt = new Date(today);
      dt.setDate(today.getDate() - d);
      if (dt.getDay() === 0) continue;
      schoolDates.push(dt.toISOString().slice(0, 10));
    }

    const rollCounterBySection = new Map<string, number>();

    for (const row of CLASS_9_PARADISE_STUDENTS) {
      const clsRow = classBySection.get(row.section);
      if (!clsRow) continue;

      const roll = (rollCounterBySection.get(row.section) || 0) + 1;
      rollCounterBySection.set(row.section, roll);

      const passHash = sectionPassHashMap.get(row.section) || hashPasswordFn(row.section);
      const seed = row.sno * 37 + clsRow.id * 13;
      const city = CITIES[seed % CITIES.length];
      const locality = LOCALITIES[seed % LOCALITIES.length];
      const houseNo = 12 + (seed % 320);
      const address = `${houseNo}, ${locality}, ${city}`;
      const permanentAddress = `${address}, Madhya Pradesh - 450331`;

      const fDigits = String(9826100000 + ((row.sno * 7919) % 89999999)).slice(0, 10);
      const mDigits = String(9755100000 + ((row.sno * 6133) % 89999999)).slice(0, 10);
      const fatherPhone = `+91 ${fDigits.slice(0, 5)} ${fDigits.slice(5)}`;
      const motherPhone = `+91 ${mDigits.slice(0, 5)} ${mDigits.slice(5)}`;
      const emailLocal = row.lmsId.toLowerCase().replace(/[^a-z0-9]/g, '');
      const guardianEmail = `${emailLocal}.parent@family.mvaburhanpur.com`;
      const studentEmail = `${emailLocal}@student.mvaburhanpur.com`;

      const birthYear = 2011 + (row.sno % 2);
      const birthMonth = String(((row.sno * 3) % 12) + 1).padStart(2, '0');
      const birthDay = String(((row.sno * 7) % 28) + 1).padStart(2, '0');
      const dob = `${birthYear}-${birthMonth}-${birthDay}`;

      const fatherName = row.fatherName.trim();
      const surnameParts = fatherName.split(/\s+/).filter(Boolean);
      const surname = surnameParts[surnameParts.length - 1] || '';
      // Do not invent a parent name when the source list did not provide one.
      const motherName = surname ? `Mrs. ${surname}` : '';

      const isHostel = row.sno % 5 < 2;
      const studentMode = isHostel ? 'Hostel Boarder' : 'Day Scholar';
      const hostelName = isHostel ? 'Vision Paradise Hostel' : 'None (Day Scholar)';
      const transportRoute = isHostel
        ? 'Campus Hostel Resident'
        : `Route ${String((seed % 12) + 1).padStart(2, '0')} - ${locality}`;

      const aadhaarMasked = `XXXX-XXXX-${String(1000 + ((seed * 17) % 8999))}`;
      const apaarId = `94${String(1000000000 + ((seed * 7919) % 8999999999)).padStart(10, '0')}`;
      const penNumber = `2348${String(1000000 + ((seed * 3571) % 9999999)).padStart(7, '0')}`;
      const samagraId = `14${String(1000000 + ((seed * 2903) % 9999999)).padStart(7, '0')}`;

      const admissionNumber = `MVA-ADM-2026-9${String(row.sno).padStart(4, '0')}`;
      const bloodGroup = BLOOD_GROUPS[seed % BLOOD_GROUPS.length];
      const avgScore = Number((70 + ((seed * 7) % 27) + ((row.sno % 9) * 0.1)).toFixed(1));
      const attendanceRate = Number((85 + ((seed * 5) % 14) + ((row.sno % 8) * 0.1)).toFixed(1));
      const heightCm = String(155 + (seed % 16));
      const weightKg = String(46 + (seed % 16));
      const medicalNotes = `Paradise Wing · Class 9 - ${row.section} · Fit`;

      const existingStu = findStudentBySchoolId.get(row.lmsId) as { id: number } | undefined;
      let studentId: number;
      if (existingStu) {
        studentId = existingStu.id;
        updateStudentStmt.run(row.studentName, row.fatherName, clsRow.id, roll, row.gender, studentId);
      } else {
        const res = insertStudentStmt.run(
          row.lmsId,
          admissionNumber,
          row.studentName,
          clsRow.id,
          roll,
          dob,
          city,
          row.gender,
          bloodGroup,
          aadhaarMasked,
          apaarId,
          penNumber,
          samagraId,
          row.fatherName,
          fatherPhone,
          motherName,
          motherPhone,
          fatherPhone,
          motherPhone,
          motherPhone,
          guardianEmail,
          address,
          city,
          city === 'Burhanpur' || city === 'Nepanagar' || city === 'Shahpur' ? 'Burhanpur' : city,
          permanentAddress,
          studentMode,
          hostelName,
          transportRoute,
          medicalNotes,
          heightCm,
          weightKg,
          avgScore,
          attendanceRate
        );
        studentId = Number(res.lastInsertRowid);
      }

      const designation = `Student · Class 9 - ${row.section}`;
      const existingUser = findUserByUsername.get(row.lmsId) as { id: number } | undefined;
      if (existingUser) {
        updateUserStmt.run(
          row.lmsId,
          row.studentName,
          passHash,
          clsRow.id,
          paradiseWing.id,
          designation,
          existingUser.id
        );
      } else {
        insertUserStmt.run(
          row.lmsId,
          row.studentName,
          studentEmail,
          fatherPhone,
          passHash,
          clsRow.id,
          paradiseWing.id,
          designation,
          nowIso
        );
      }

      // Academic Marks (if absent)
      const hasMarks = db.prepare('SELECT 1 FROM marks WHERE studentId = ? LIMIT 1').get(studentId);
      if (!hasMarks && subjects.length > 0) {
        const exId = examByClassId.get(clsRow.id) || 1;
        const tId = clsRow.classTeacherId || fallbackTeacher?.id || 1;
        subjects.forEach((subj, sIdx) => {
          const score = 70 + ((studentId * 7 + subj.id * 11 + sIdx * 5) % 28);
          insertMark.run(studentId, subj.id, exId, score, computeGradeFn(score), tId, nowIso);
        });
      }

      // Attendance (if absent)
      const hasAtt = db.prepare('SELECT 1 FROM attendance WHERE studentId = ? LIMIT 1').get(studentId);
      if (!hasAtt) {
        schoolDates.forEach((isoDate, dIdx) => {
          const mod = (studentId * 13 + dIdx * 7) % 41;
          const status = mod === 0 || mod === 21 ? 'Absent' : mod === 11 ? 'Late' : 'Present';
          const note = status === 'Absent' ? 'Leave note submitted' : status === 'Late' ? 'Arrived after assembly' : '';
          insertAtt.run(studentId, clsRow.id, isoDate, status, note);
        });
      }

      // Chronosphere Feedback (if absent)
      const hasChrono = db.prepare('SELECT 1 FROM chronosphere_feedback WHERE studentId = ? LIMIT 1').get(studentId);
      if (!hasChrono) {
        const tId = clsRow.classTeacherId || fallbackTeacher?.id || 1;
        const tName = teacherNameById.get(tId) || fallbackTeacher?.fullName || 'Paradise Wing Faculty';
        const techScore = 74 + (seed % 24);
        const proficiency = techScore >= 90 ? 'Exemplary' : techScore >= 78 ? 'Proficient' : 'Developing';
        const track = CHRONO_TRACKS[seed % CHRONO_TRACKS.length];
        const projectTitle = CHRONO_PROJECTS[seed % CHRONO_PROJECTS.length];
        insertChrono.run(
          studentId,
          tId,
          tName,
          track,
          projectTitle,
          techScore,
          techScore >= 90 ? 5 : 4,
          techScore >= 88 ? 5 : 4,
          techScore >= 92 ? 5 : 4,
          proficiency,
          'Structured Python pipeline, clear logic decomposition, confident lab delivery',
          'Continue refining algorithmic complexity and lab documentation',
          `${row.studentName.split(' ')[0]} shows ${proficiency.toLowerCase()} focus in ${track} in Class 9 - ${row.section}.`,
          nowIso,
          nowIso
        );
      }

      // Fees (Class 9 Tuition Fee ₹87,500 — Term 1 Paid + Term 2 Pending/Overdue/Paid so Online UPI Fee Pay works)
      const hasFees = db.prepare('SELECT 1 FROM fees WHERE studentId = ? LIMIT 1').get(studentId);
      if (!hasFees) {
        const termFee = 87500;
        insertFee.run(
          studentId,
          `Term 1 Tuition Fee (Class 9 - ${row.section})`,
          'Tuition',
          termFee,
          '2026-07-15',
          'Paid',
          `MVA-REC-2026-9T1-${String(row.sno).padStart(4, '0')}`,
          `UTR9T1${String(studentId).padStart(6, '0')}`,
          'UPI Verified',
          row.fatherName,
          fatherPhone,
          '2026-07-12T10:15:00.000Z'
        );

        const feeSlot = row.sno % 10;
        if (feeSlot === 0) {
          insertFee.run(
            studentId,
            'Term 2 Tuition & Chronosphere Lab Fee',
            'Tuition',
            termFee,
            '2026-12-20',
            'Paid',
            `MVA-REC-2026-9T2-${String(row.sno).padStart(4, '0')}`,
            `UTR9T2${String(studentId).padStart(6, '0')}`,
            'UPI Verified',
            row.fatherName,
            fatherPhone,
            '2026-11-28T11:20:00.000Z'
          );
        } else if (feeSlot === 1) {
          insertFee.run(
            studentId,
            'Term 2 Tuition & Annual Lab Charge',
            'Annual',
            termFee,
            '2026-11-15',
            'Overdue',
            null,
            null,
            null,
            null,
            null,
            null
          );
        } else {
          insertFee.run(
            studentId,
            'Term 2 Tuition & Chronosphere Lab Fee',
            'Tuition',
            termFee,
            '2026-12-20',
            'Pending',
            null,
            null,
            null,
            null,
            null,
            null
          );
        }
      }
    }

    // 6. Drop every old Class 9 Paradise section and any student who is not on
    // the marks-based new section list. Students on the new list have already
    // been moved to their new section by the upsert above, so their histories
    // stay attached to the same student record.
    const rosterSchoolIds = new Set(
      CLASS_9_PARADISE_STUDENTS.map((student) => student.lmsId.trim().toUpperCase())
    );
    const desiredSections = new Set(
      CLASS_9_PARADISE_SECTIONS.map((sectionMeta) => sectionMeta.section.trim().toUpperCase())
    );

    const paradiseClass9Rows = db
      .prepare("SELECT id, section FROM classes WHERE name = 'Class 9' AND wingId = ?")
      .all(paradiseWing.id) as Array<{ id: number; section: string }>;
    const paradiseClassIds = paradiseClass9Rows.map((cls) => cls.id);

    if (paradiseClassIds.length > 0) {
      const extraStudents = db
        .prepare(
          `SELECT id, schoolId
           FROM students
           WHERE classId IN (${paradiseClassIds.map(() => '?').join(',')})`
        )
        .all(...paradiseClassIds) as Array<{ id: number; schoolId: string }>;

      const studentTablesWithStudentId = [
        'parent_links',
        'student_class_history',
        'fees',
        'marks',
        'attendance',
        'activities',
        'remarks',
        'chronosphere_feedback',
        'cloud_notes',
      ];

      for (const student of extraStudents) {
        if (rosterSchoolIds.has(student.schoolId.trim().toUpperCase())) continue;

        const studentUser = db
          .prepare("SELECT id FROM users WHERE role = 'STUDENT' AND UPPER(username) = UPPER(?) LIMIT 1")
          .get(student.schoolId) as { id: number } | undefined;
        if (studentUser) {
          db.prepare('DELETE FROM notifications WHERE userId = ?').run(studentUser.id);
          db.prepare('DELETE FROM messages WHERE senderId = ? OR recipientId = ?').run(
            studentUser.id,
            studentUser.id
          );
          db.prepare('DELETE FROM uploaded_files WHERE uploaderUserId = ?').run(studentUser.id);
          db.prepare('DELETE FROM users WHERE id = ?').run(studentUser.id);
        }
        for (const table of studentTablesWithStudentId) {
          db.prepare(`DELETE FROM ${table} WHERE studentId = ?`).run(student.id);
        }
        db.prepare('DELETE FROM students WHERE id = ?').run(student.id);
      }
    }

    for (const oldClass of paradiseClass9Rows) {
      if (desiredSections.has(oldClass.section.trim().toUpperCase())) continue;
      db.prepare('DELETE FROM class_subjects WHERE classId = ?').run(oldClass.id);
      db.prepare('DELETE FROM homework WHERE classId = ?').run(oldClass.id);
      db.prepare('DELETE FROM notes WHERE classId = ?').run(oldClass.id);
      db.prepare('DELETE FROM timetable WHERE classId = ?').run(oldClass.id);
      db.prepare('DELETE FROM exams WHERE classId = ?').run(oldClass.id);
      db.prepare("UPDATE users SET assignedClassId = NULL WHERE assignedClassId = ? AND role = 'TEACHER'").run(
        oldClass.id
      );
      db.prepare('DELETE FROM classes WHERE id = ?').run(oldClass.id);
    }

    db.prepare(`
      INSERT INTO audit_logs (actorUsername, actorRole, action, target, details, createdAt)
      VALUES ('System', 'ADMIN', 'CLASS_9_PARADISE_NEW_SECTIONS_V2', 'Paradise Wing · Class 9 (7 Sections · 326 Students)', ?, ?)
    `).run(
      `Applied the marks-based IX new section list: ${CLASS_9_PARADISE_STUDENTS.length} students across ${CLASS_9_PARADISE_SECTIONS.length} Paradise Wing sections (${CLASS_9_PARADISE_SECTIONS.map(
        (sectionMeta) => `${sectionMeta.section} · Room ${sectionMeta.roomNumber}`
      ).join(', ')}) with section-name passwords in ${Date.now() - startMs}ms. Old sections were removed.`,
      nowIso
    );

    db.exec('COMMIT');
    console.log(
      `[MVA DB] Seeded ${CLASS_9_PARADISE_STUDENTS.length} real Class 9th Paradise Wing students across ${CLASS_9_PARADISE_SECTIONS.length} sections in ${Date.now() - startMs}ms.`
    );
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    console.error('[MVA DB] Class 9th Paradise Wing seeder error:', err);
    throw err;
  }
}
