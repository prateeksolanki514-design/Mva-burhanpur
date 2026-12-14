import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { seedDemoTeachersAnd60StudentsPerClass } from './demoSeeder';
import { seedClass9ParadiseWing } from './seedClass9Paradise';

function resolveWritableDataDir(): string {
  const candidates = [
    process.env.MVA_DATA_DIR ? path.resolve(process.env.MVA_DATA_DIR) : null,
    path.resolve(process.cwd(), 'data'),
    path.join(os.tmpdir(), 'mva-burhanpur-data'),
  ].filter((v): v is string => Boolean(v));

  for (const dir of candidates) {
    try {
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      const probe = path.join(dir, `.write_probe_${process.pid}`);
      fs.writeFileSync(probe, 'ok');
      fs.unlinkSync(probe);
      return dir;
    } catch {
      // try next candidate
    }
  }
  return path.join(os.tmpdir(), 'mva-burhanpur-data');
}

export const DATA_DIR = resolveWritableDataDir();
export const DB_PATH = path.join(DATA_DIR, 'mva_campus.db');
export const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = TRUNCATE;
  PRAGMA synchronous = NORMAL;
  PRAGMA temp_store = MEMORY;
  PRAGMA cache_size = -131072;
  PRAGMA mmap_size = 268435456;
`);

const LEGACY_PASSWORD_SALT = 'mva-burhanpur-2026-portal-salt';
function legacyHmacHash(password: string): string {
  return crypto.createHmac('sha256', LEGACY_PASSWORD_SALT).update(password).digest('hex');
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash || storedHash === 'UNASSIGNED') return false;
  if (storedHash.startsWith('scrypt:')) {
    const parts = storedHash.split(':');
    if (parts.length !== 3) return false;
    const [, salt, expectedHex] = parts;
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    const derivedBuf = crypto.scryptSync(password, salt, 64);
    if (expectedBuf.length !== derivedBuf.length) return false;
    return crypto.timingSafeEqual(expectedBuf, derivedBuf);
  }
  const legacyBuf = Buffer.from(legacyHmacHash(password), 'hex');
  const storedBuf = Buffer.from(storedHash, 'hex');
  if (legacyBuf.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(legacyBuf, storedBuf);
}

export function initSchema(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS school_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      schoolName TEXT NOT NULL,
      currentAcademicYear TEXT NOT NULL,
      tagline TEXT NOT NULL,
      schoolEmail TEXT NOT NULL,
      schoolPhone TEXT NOT NULL,
      address TEXT NOT NULL,
      primaryColor TEXT NOT NULL,
      accentColor TEXT NOT NULL,
      merchantUpiId TEXT NOT NULL,
      merchantPayeeName TEXT NOT NULL,
      bankAccountSummary TEXT NOT NULL,
      logoUrl TEXT NOT NULL,
      cbseAffiliationNo TEXT NOT NULL DEFAULT '1030178',
      schoolCode TEXT NOT NULL DEFAULT '50156',
      principalName TEXT NOT NULL DEFAULT 'Mr. Jasvir Singh Parmar (M.A., B.Ed.)',
      motto TEXT NOT NULL DEFAULT 'Beyond the Curriculum. Expanding Horizons. Outshine.',
      establishedYear TEXT NOT NULL DEFAULT '2002'
    );

    CREATE TABLE IF NOT EXISTS wings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      gradeRangeLabel TEXT NOT NULL,
      minGrade INTEGER NOT NULL DEFAULT 1,
      maxGrade INTEGER NOT NULL DEFAULT 12,
      genderScope TEXT NOT NULL DEFAULT 'Both',
      headUserId INTEGER,
      headDesignation TEXT NOT NULL DEFAULT 'Wing Head',
      createdAt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      role TEXT NOT NULL,
      fullName TEXT NOT NULL,
      email TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      passwordHash TEXT NOT NULL,
      assignedClassId INTEGER,
      wingId INTEGER,
      designation TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'ACTIVE',
      mustChangePassword INTEGER NOT NULL DEFAULT 0,
      createdAt TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
    CREATE INDEX IF NOT EXISTS idx_users_class ON users(assignedClassId);
    CREATE INDEX IF NOT EXISTS idx_users_upper_username_role ON users(UPPER(username), role);

    CREATE TABLE IF NOT EXISTS classes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      section TEXT NOT NULL,
      roomNumber TEXT NOT NULL,
      classTeacherId INTEGER,
      wingId INTEGER,
      capacity INTEGER NOT NULL DEFAULT 260,
      UNIQUE(name, section)
    );

    CREATE TABLE IF NOT EXISTS subjects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      code TEXT NOT NULL UNIQUE,
      department TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS class_subjects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      classId INTEGER NOT NULL,
      subjectId INTEGER NOT NULL,
      teacherId INTEGER NOT NULL,
      UNIQUE(classId, subjectId)
    );

    CREATE TABLE IF NOT EXISTS students (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      schoolId TEXT NOT NULL UNIQUE,
      admissionNumber TEXT NOT NULL DEFAULT '',
      academicSession TEXT NOT NULL DEFAULT '2026-2027',
      fullName TEXT NOT NULL,
      classId INTEGER NOT NULL,
      rollNumber INTEGER NOT NULL,
      dob TEXT NOT NULL,
      birthPlace TEXT NOT NULL DEFAULT 'Burhanpur, MP',
      admissionDate TEXT NOT NULL,
      gender TEXT NOT NULL,
      bloodGroup TEXT NOT NULL,
      nationality TEXT NOT NULL DEFAULT 'Indian',
      religion TEXT NOT NULL DEFAULT 'Hindu',
      category TEXT NOT NULL DEFAULT 'General',
      motherTongue TEXT NOT NULL DEFAULT 'Hindi',
      stream TEXT NOT NULL DEFAULT 'General',
      secondLanguage TEXT NOT NULL DEFAULT 'Hindi',
      admissionType TEXT NOT NULL DEFAULT 'Regular Admission',
      aadhaarMasked TEXT NOT NULL DEFAULT '',
      apaarId TEXT NOT NULL DEFAULT '',
      penNumber TEXT NOT NULL DEFAULT '',
      samagraId TEXT NOT NULL DEFAULT '',
      boardRegistrationNo TEXT NOT NULL DEFAULT '',
      fatherName TEXT NOT NULL,
      fatherOccupation TEXT NOT NULL DEFAULT '',
      fatherQualification TEXT NOT NULL DEFAULT '',
      fatherPhone TEXT NOT NULL DEFAULT '',
      motherName TEXT NOT NULL,
      motherOccupation TEXT NOT NULL DEFAULT '',
      motherQualification TEXT NOT NULL DEFAULT '',
      motherPhone TEXT NOT NULL DEFAULT '',
      guardianPhone TEXT NOT NULL,
      alternatePhone TEXT NOT NULL DEFAULT '',
      emergencyContact TEXT NOT NULL,
      guardianEmail TEXT NOT NULL,
      annualFamilyIncome TEXT NOT NULL DEFAULT '',
      previousSchool TEXT NOT NULL,
      previousSchoolBoard TEXT NOT NULL DEFAULT 'CBSE',
      previousSchoolUdise TEXT NOT NULL DEFAULT '',
      previousClassPassed TEXT NOT NULL DEFAULT '',
      tcNumber TEXT NOT NULL DEFAULT '',
      tcIssueDate TEXT NOT NULL DEFAULT '',
      tcStatus TEXT NOT NULL DEFAULT 'Not Applicable',
      address TEXT NOT NULL,
      city TEXT NOT NULL DEFAULT 'Burhanpur',
      district TEXT NOT NULL DEFAULT 'Burhanpur',
      state TEXT NOT NULL DEFAULT 'Madhya Pradesh',
      pinCode TEXT NOT NULL DEFAULT '450331',
      permanentAddress TEXT NOT NULL DEFAULT '',
      studentMode TEXT NOT NULL DEFAULT 'Day Scholar',
      hostelName TEXT NOT NULL DEFAULT 'None (Day Scholar)',
      transportRoute TEXT NOT NULL DEFAULT 'Self / Parent Drop',
      ewsScholarship TEXT NOT NULL DEFAULT 'None',
      medicalNotes TEXT NOT NULL,
      allergies TEXT NOT NULL DEFAULT 'None',
      heightCm TEXT NOT NULL DEFAULT '',
      weightKg TEXT NOT NULL DEFAULT '',
      documentsVerified TEXT NOT NULL DEFAULT 'Birth Certificate, Aadhaar Card, Photos',
      portalEnabled INTEGER NOT NULL DEFAULT 1,
      attendanceRate REAL NOT NULL DEFAULT 94.0,
      avgScore REAL NOT NULL DEFAULT 85.0,
      status TEXT NOT NULL DEFAULT 'ACTIVE'
    );
    CREATE INDEX IF NOT EXISTS idx_students_class_roll ON students(classId, rollNumber);
    CREATE INDEX IF NOT EXISTS idx_students_name ON students(fullName);
    CREATE INDEX IF NOT EXISTS idx_students_school_id ON students(schoolId);
    CREATE INDEX IF NOT EXISTS idx_students_upper_school_id ON students(UPPER(schoolId));
    CREATE INDEX IF NOT EXISTS idx_students_phone ON students(guardianPhone);

    CREATE TABLE IF NOT EXISTS student_class_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      studentId INTEGER NOT NULL,
      fromClassId INTEGER,
      fromClassName TEXT NOT NULL,
      fromRollNumber INTEGER NOT NULL DEFAULT 0,
      toClassId INTEGER NOT NULL,
      toClassName TEXT NOT NULL,
      toRollNumber INTEGER NOT NULL DEFAULT 0,
      reason TEXT NOT NULL DEFAULT 'Section Segregation',
      notes TEXT NOT NULL DEFAULT '',
      academicSession TEXT NOT NULL DEFAULT '2026-2027',
      prevAttendanceRate REAL NOT NULL DEFAULT 0,
      prevAvgScore REAL NOT NULL DEFAULT 0,
      shiftedByUsername TEXT NOT NULL,
      shiftedByRole TEXT NOT NULL,
      shiftedAt TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_student_class_history_student ON student_class_history(studentId);

    CREATE TABLE IF NOT EXISTS parent_links (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      parentUserId INTEGER NOT NULL,
      studentId INTEGER NOT NULL,
      relationship TEXT NOT NULL DEFAULT 'Parent',
      UNIQUE(parentUserId, studentId)
    );
    CREATE INDEX IF NOT EXISTS idx_parent_links_parent ON parent_links(parentUserId);
    CREATE INDEX IF NOT EXISTS idx_parent_links_student ON parent_links(studentId);

    CREATE TABLE IF NOT EXISTS exams (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      classId INTEGER,
      subjectId INTEGER,
      date TEXT NOT NULL,
      startTime TEXT NOT NULL,
      durationMin INTEGER NOT NULL,
      roomHall TEXT NOT NULL,
      maxMarks INTEGER NOT NULL DEFAULT 100
    );

    CREATE TABLE IF NOT EXISTS marks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      studentId INTEGER NOT NULL,
      subjectId INTEGER NOT NULL,
      examId INTEGER NOT NULL,
      marksObtained REAL NOT NULL,
      maxMarks REAL NOT NULL,
      grade TEXT NOT NULL,
      remark TEXT NOT NULL DEFAULT '',
      enteredBy INTEGER,
      createdAt TEXT NOT NULL,
      UNIQUE(studentId, subjectId, examId)
    );
    CREATE INDEX IF NOT EXISTS idx_marks_student ON marks(studentId);

    CREATE TABLE IF NOT EXISTS attendance (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      studentId INTEGER NOT NULL,
      classId INTEGER NOT NULL,
      date TEXT NOT NULL,
      status TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      UNIQUE(studentId, date)
    );
    CREATE INDEX IF NOT EXISTS idx_attendance_student_date ON attendance(studentId, date);
    CREATE INDEX IF NOT EXISTS idx_attendance_class_date ON attendance(classId, date);

    CREATE TABLE IF NOT EXISTS homework (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      classId INTEGER NOT NULL,
      subjectId INTEGER NOT NULL,
      teacherId INTEGER NOT NULL,
      title TEXT NOT NULL,
      instructions TEXT NOT NULL,
      dueDate TEXT NOT NULL,
      priority TEXT NOT NULL DEFAULT 'Medium',
      maxScore INTEGER NOT NULL DEFAULT 20,
      attachmentName TEXT NOT NULL DEFAULT '',
      attachmentUrl TEXT NOT NULL DEFAULT '',
      attachmentSize INTEGER NOT NULL DEFAULT 0,
      attachmentMime TEXT NOT NULL DEFAULT '',
      createdAt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      classId INTEGER NOT NULL,
      subjectId INTEGER NOT NULL,
      teacherId INTEGER NOT NULL,
      chapter TEXT NOT NULL,
      topic TEXT NOT NULL,
      summary TEXT NOT NULL,
      fileName TEXT NOT NULL DEFAULT '',
      fileUrl TEXT NOT NULL DEFAULT '',
      fileSize INTEGER NOT NULL DEFAULT 0,
      fileMime TEXT NOT NULL DEFAULT '',
      createdAt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      category TEXT NOT NULL,
      priority TEXT NOT NULL,
      audience TEXT NOT NULL,
      pinned INTEGER NOT NULL DEFAULT 0,
      authorName TEXT NOT NULL,
      attachmentName TEXT NOT NULL DEFAULT '',
      attachmentUrl TEXT NOT NULL DEFAULT '',
      attachmentSize INTEGER NOT NULL DEFAULT 0,
      attachmentMime TEXT NOT NULL DEFAULT '',
      createdAt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      date TEXT NOT NULL,
      startTime TEXT NOT NULL,
      location TEXT NOT NULL,
      description TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS fees (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      studentId INTEGER NOT NULL,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      amount REAL NOT NULL,
      dueDate TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Pending',
      receiptNumber TEXT,
      utrRef TEXT UNIQUE,
      paymentMethod TEXT,
      payerName TEXT,
      payerMobile TEXT,
      paidAt TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_fees_student ON fees(studentId);
    CREATE INDEX IF NOT EXISTS idx_fees_status ON fees(status);

    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      senderId INTEGER NOT NULL,
      recipientId INTEGER NOT NULL,
      senderName TEXT NOT NULL,
      senderRole TEXT NOT NULL,
      subject TEXT NOT NULL,
      body TEXT NOT NULL,
      attachmentName TEXT NOT NULL DEFAULT '',
      attachmentUrl TEXT NOT NULL DEFAULT '',
      attachmentSize INTEGER NOT NULL DEFAULT 0,
      attachmentMime TEXT NOT NULL DEFAULT '',
      createdAt TEXT NOT NULL,
      readAt TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_messages_participants ON messages(senderId, recipientId);

    CREATE TABLE IF NOT EXISTS gallery (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      date TEXT NOT NULL,
      description TEXT NOT NULL,
      mediaUrl TEXT NOT NULL,
      mediaType TEXT NOT NULL DEFAULT 'image',
      uploadedBy TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS activities (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      studentId INTEGER NOT NULL,
      title TEXT NOT NULL,
      date TEXT NOT NULL,
      description TEXT NOT NULL,
      mediaUrl TEXT NOT NULL,
      mediaType TEXT NOT NULL DEFAULT 'image',
      uploadedBy TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS performance_videos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      studentId INTEGER NOT NULL,
      classId INTEGER,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      date TEXT NOT NULL,
      mediaUrl TEXT NOT NULL,
      webUrl TEXT NOT NULL DEFAULT '',
      mediaType TEXT NOT NULL DEFAULT 'video',
      fileName TEXT NOT NULL DEFAULT '',
      mimeType TEXT NOT NULL DEFAULT '',
      sizeBytes INTEGER NOT NULL DEFAULT 0,
      uploadedBy TEXT NOT NULL,
      uploadedById INTEGER,
      createdAt TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_performance_videos_student ON performance_videos(studentId);

    CREATE TABLE IF NOT EXISTS remarks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      studentId INTEGER NOT NULL,
      teacherId INTEGER NOT NULL,
      teacherName TEXT NOT NULL,
      category TEXT NOT NULL,
      priority TEXT NOT NULL,
      note TEXT NOT NULL,
      createdAt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS chronosphere_feedback (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      studentId INTEGER NOT NULL,
      teacherId INTEGER NOT NULL,
      teacherName TEXT NOT NULL,
      labTrack TEXT NOT NULL,
      termLabel TEXT NOT NULL,
      projectTitle TEXT NOT NULL,
      technicalScore INTEGER NOT NULL DEFAULT 85,
      codingRating INTEGER NOT NULL DEFAULT 4,
      roboticsRating INTEGER NOT NULL DEFAULT 4,
      innovationRating INTEGER NOT NULL DEFAULT 4,
      proficiencyLevel TEXT NOT NULL DEFAULT 'Proficient',
      strengths TEXT NOT NULL DEFAULT '',
      areasToImprove TEXT NOT NULL DEFAULT '',
      mentorComment TEXT NOT NULL,
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_chronosphere_student ON chronosphere_feedback(studentId);

    CREATE TABLE IF NOT EXISTS timetable (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      classId INTEGER NOT NULL,
      dayOfWeek TEXT NOT NULL,
      periodNo INTEGER NOT NULL,
      timeSlot TEXT NOT NULL,
      subjectName TEXT NOT NULL,
      teacherName TEXT NOT NULL,
      room TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      userId INTEGER NOT NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      category TEXT NOT NULL,
      targetTab TEXT NOT NULL,
      isRead INTEGER NOT NULL DEFAULT 0,
      createdAt TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(userId, isRead);

    CREATE TABLE IF NOT EXISTS cloud_notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      studentId INTEGER NOT NULL,
      category TEXT NOT NULL,
      content TEXT NOT NULL,
      attachmentName TEXT NOT NULL DEFAULT '',
      attachmentUrl TEXT NOT NULL DEFAULT '',
      attachmentSize INTEGER NOT NULL DEFAULT 0,
      attachmentMime TEXT NOT NULL DEFAULT '',
      createdAt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS uploaded_files (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      storedName TEXT NOT NULL UNIQUE,
      originalName TEXT NOT NULL,
      mimeType TEXT NOT NULL DEFAULT 'application/octet-stream',
      ext TEXT NOT NULL DEFAULT '',
      sizeBytes INTEGER NOT NULL DEFAULT 0,
      uploaderUserId INTEGER NOT NULL,
      uploaderUsername TEXT NOT NULL,
      uploaderRole TEXT NOT NULL,
      contextTag TEXT NOT NULL DEFAULT 'general',
      createdAt TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_uploaded_files_stored ON uploaded_files(storedName);

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actorUsername TEXT NOT NULL,
      actorRole TEXT NOT NULL,
      action TEXT NOT NULL,
      target TEXT NOT NULL,
      details TEXT NOT NULL,
      createdAt TEXT NOT NULL
    );
  `);

  const userCols = db.prepare('PRAGMA table_info(users)').all() as Array<{ name: string }>;
  if (!userCols.some((c) => c.name === 'mustChangePassword')) {
    db.exec('ALTER TABLE users ADD COLUMN mustChangePassword INTEGER NOT NULL DEFAULT 0');
  }
  if (!userCols.some((c) => c.name === 'wingId')) {
    db.exec('ALTER TABLE users ADD COLUMN wingId INTEGER');
  }
  if (!userCols.some((c) => c.name === 'designation')) {
    db.exec("ALTER TABLE users ADD COLUMN designation TEXT NOT NULL DEFAULT ''");
  }
  const extraUserCols: Array<[string, string]> = [
    ['department', "TEXT NOT NULL DEFAULT ''"],
    ['qualification', "TEXT NOT NULL DEFAULT ''"],
    ['address', "TEXT NOT NULL DEFAULT ''"],
    ['joiningDate', "TEXT NOT NULL DEFAULT ''"],
    ['notes', "TEXT NOT NULL DEFAULT ''"],
  ];
  for (const [colName, colDef] of extraUserCols) {
    if (!userCols.some((c) => c.name === colName)) {
      db.exec(`ALTER TABLE users ADD COLUMN ${colName} ${colDef}`);
    }
  }
  db.exec('CREATE INDEX IF NOT EXISTS idx_users_wing ON users(wingId);');

  const classCols = db.prepare('PRAGMA table_info(classes)').all() as Array<{ name: string }>;
  if (!classCols.some((c) => c.name === 'wingId')) {
    db.exec('ALTER TABLE classes ADD COLUMN wingId INTEGER');
  }
  db.exec('CREATE INDEX IF NOT EXISTS idx_classes_wing ON classes(wingId);');

  const ensureCols = (table: string, cols: Array<[string, string]>) => {
    const existing = new Set((db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>).map((c) => c.name));
    for (const [colName, colDef] of cols) {
      if (!existing.has(colName)) {
        db.exec(`ALTER TABLE ${table} ADD COLUMN ${colName} ${colDef}`);
      }
    }
  };
  ensureCols('homework', [
    ['attachmentUrl', "TEXT NOT NULL DEFAULT ''"],
    ['attachmentSize', 'INTEGER NOT NULL DEFAULT 0'],
    ['attachmentMime', "TEXT NOT NULL DEFAULT ''"],
  ]);
  ensureCols('notes', [
    ['fileUrl', "TEXT NOT NULL DEFAULT ''"],
    ['fileSize', 'INTEGER NOT NULL DEFAULT 0'],
    ['fileMime', "TEXT NOT NULL DEFAULT ''"],
  ]);
  ensureCols('notices', [
    ['attachmentName', "TEXT NOT NULL DEFAULT ''"],
    ['attachmentUrl', "TEXT NOT NULL DEFAULT ''"],
    ['attachmentSize', 'INTEGER NOT NULL DEFAULT 0'],
    ['attachmentMime', "TEXT NOT NULL DEFAULT ''"],
  ]);
  ensureCols('messages', [
    ['attachmentName', "TEXT NOT NULL DEFAULT ''"],
    ['attachmentUrl', "TEXT NOT NULL DEFAULT ''"],
    ['attachmentSize', 'INTEGER NOT NULL DEFAULT 0'],
    ['attachmentMime', "TEXT NOT NULL DEFAULT ''"],
  ]);
  ensureCols('cloud_notes', [
    ['attachmentName', "TEXT NOT NULL DEFAULT ''"],
    ['attachmentUrl', "TEXT NOT NULL DEFAULT ''"],
    ['attachmentSize', 'INTEGER NOT NULL DEFAULT 0'],
    ['attachmentMime', "TEXT NOT NULL DEFAULT ''"],
  ]);
  ensureCols('performance_videos', [
    ['webUrl', "TEXT NOT NULL DEFAULT ''"],
    ['fileName', "TEXT NOT NULL DEFAULT ''"],
    ['mimeType', "TEXT NOT NULL DEFAULT ''"],
    ['sizeBytes', 'INTEGER NOT NULL DEFAULT 0'],
    ['uploadedById', 'INTEGER'],
  ]);
  ensureCols('fees', [
    ['payerEmail', "TEXT NOT NULL DEFAULT ''"],
    ['payerUpiId', "TEXT NOT NULL DEFAULT ''"],
    ['transactionRef', "TEXT NOT NULL DEFAULT ''"],
    ['verifiedSignature', "TEXT NOT NULL DEFAULT ''"],
    ['reconciliationNote', "TEXT NOT NULL DEFAULT ''"],
    ['verifiedBy', "TEXT NOT NULL DEFAULT ''"],
    ['verifiedAt', "TEXT NOT NULL DEFAULT ''"],
  ]);

  // Migrate school_settings with official CBSE & institutional fields from mvaburhanpur.com
  const settingCols = db.prepare('PRAGMA table_info(school_settings)').all() as Array<{ name: string }>;
  const extraSettingCols: Array<[string, string]> = [
    ['cbseAffiliationNo', "TEXT NOT NULL DEFAULT '1030178'"],
    ['schoolCode', "TEXT NOT NULL DEFAULT '50156'"],
    ['principalName', "TEXT NOT NULL DEFAULT 'Mr. Jasvir Singh Parmar (M.A., B.Ed.)'"],
    ['motto', "TEXT NOT NULL DEFAULT 'Beyond the Curriculum. Expanding Horizons. Outshine.'"],
    ['establishedYear', "TEXT NOT NULL DEFAULT '2002'"],
  ];
  for (const [colName, colDef] of extraSettingCols) {
    if (!settingCols.some((c) => c.name === colName)) {
      db.exec(`ALTER TABLE school_settings ADD COLUMN ${colName} ${colDef}`);
    }
  }

  // Upgrade students table safely if migrating from older schema (remove house, add deep profile/TC/address fields)
  const studentCols = db.prepare('PRAGMA table_info(students)').all() as Array<{ name: string }>;
  const existingStuColSet = new Set(studentCols.map((c) => c.name));
  if (existingStuColSet.has('house')) {
    db.exec('DROP INDEX IF EXISTS idx_students_house;');
    try {
      db.exec('ALTER TABLE students DROP COLUMN house;');
    } catch {
      // Fallback ignored if SQLite build prevents dropping column
    }
  }

  const deepStudentColumns: Array<[string, string]> = [
    ['admissionNumber', "TEXT NOT NULL DEFAULT ''"],
    ['academicSession', "TEXT NOT NULL DEFAULT '2026-2027'"],
    ['birthPlace', "TEXT NOT NULL DEFAULT 'Burhanpur, MP'"],
    ['nationality', "TEXT NOT NULL DEFAULT 'Indian'"],
    ['religion', "TEXT NOT NULL DEFAULT 'Hindu'"],
    ['category', "TEXT NOT NULL DEFAULT 'General'"],
    ['motherTongue', "TEXT NOT NULL DEFAULT 'Hindi'"],
    ['stream', "TEXT NOT NULL DEFAULT 'General'"],
    ['secondLanguage', "TEXT NOT NULL DEFAULT 'Hindi'"],
    ['admissionType', "TEXT NOT NULL DEFAULT 'Regular Admission'"],
    ['aadhaarMasked', "TEXT NOT NULL DEFAULT ''"],
    ['apaarId', "TEXT NOT NULL DEFAULT ''"],
    ['penNumber', "TEXT NOT NULL DEFAULT ''"],
    ['samagraId', "TEXT NOT NULL DEFAULT ''"],
    ['boardRegistrationNo', "TEXT NOT NULL DEFAULT ''"],
    ['fatherOccupation', "TEXT NOT NULL DEFAULT ''"],
    ['fatherQualification', "TEXT NOT NULL DEFAULT ''"],
    ['fatherPhone', "TEXT NOT NULL DEFAULT ''"],
    ['motherOccupation', "TEXT NOT NULL DEFAULT ''"],
    ['motherQualification', "TEXT NOT NULL DEFAULT ''"],
    ['motherPhone', "TEXT NOT NULL DEFAULT ''"],
    ['alternatePhone', "TEXT NOT NULL DEFAULT ''"],
    ['annualFamilyIncome', "TEXT NOT NULL DEFAULT ''"],
    ['previousSchoolBoard', "TEXT NOT NULL DEFAULT 'CBSE'"],
    ['previousSchoolUdise', "TEXT NOT NULL DEFAULT ''"],
    ['previousClassPassed', "TEXT NOT NULL DEFAULT ''"],
    ['tcNumber', "TEXT NOT NULL DEFAULT ''"],
    ['tcIssueDate', "TEXT NOT NULL DEFAULT ''"],
    ['tcStatus', "TEXT NOT NULL DEFAULT 'Not Applicable'"],
    ['city', "TEXT NOT NULL DEFAULT 'Burhanpur'"],
    ['district', "TEXT NOT NULL DEFAULT 'Burhanpur'"],
    ['state', "TEXT NOT NULL DEFAULT 'Madhya Pradesh'"],
    ['pinCode', "TEXT NOT NULL DEFAULT '450331'"],
    ['permanentAddress', "TEXT NOT NULL DEFAULT ''"],
    ['studentMode', "TEXT NOT NULL DEFAULT 'Day Scholar'"],
    ['hostelName', "TEXT NOT NULL DEFAULT 'None (Day Scholar)'"],
    ['transportRoute', "TEXT NOT NULL DEFAULT 'Self / Parent Drop'"],
    ['ewsScholarship', "TEXT NOT NULL DEFAULT 'None'"],
    ['allergies', "TEXT NOT NULL DEFAULT 'None'"],
    ['heightCm', "TEXT NOT NULL DEFAULT ''"],
    ['weightKg', "TEXT NOT NULL DEFAULT ''"],
    ['documentsVerified', "TEXT NOT NULL DEFAULT 'Birth Certificate, Aadhaar Card, Photos'"],
  ];

  let addedDeepCols = false;
  for (const [colName, colDef] of deepStudentColumns) {
    if (!existingStuColSet.has(colName)) {
      db.exec(`ALTER TABLE students ADD COLUMN ${colName} ${colDef};`);
      addedDeepCols = true;
    }
  }
  db.exec('CREATE INDEX IF NOT EXISTS idx_students_mode ON students(studentMode);');
  db.exec('CREATE INDEX IF NOT EXISTS idx_students_tc_class ON students(tcStatus, classId);');
  db.exec('CREATE INDEX IF NOT EXISTS idx_students_adm_no ON students(admissionNumber);');
  db.exec('CREATE INDEX IF NOT EXISTS idx_fees_status_student ON fees(status, studentId);');

  const needsBackfill = db.prepare("SELECT 1 FROM students WHERE admissionNumber = '' LIMIT 1").get();
  if (needsBackfill) {
    db.exec(`
      UPDATE students SET
        admissionNumber = 'MVA-ADM-' || SUBSTR(admissionDate, 1, 4) || '-' || PRINTF('%05d', id),
        fatherPhone = CASE WHEN fatherPhone = '' THEN guardianPhone ELSE fatherPhone END,
        fatherOccupation = CASE WHEN fatherOccupation = '' THEN (CASE (id % 5) WHEN 0 THEN 'Business / Trader' WHEN 1 THEN 'Government Service' WHEN 2 THEN 'Agriculture & Horticulture' WHEN 3 THEN 'Private Sector Executive' ELSE 'Medical / Engineering' END) ELSE fatherOccupation END,
        motherOccupation = CASE WHEN motherOccupation = '' THEN (CASE (id % 4) WHEN 0 THEN 'Homemaker' WHEN 1 THEN 'Educator' WHEN 2 THEN 'Self-Employed' ELSE 'Healthcare Professional' END) ELSE motherOccupation END,
        aadhaarMasked = CASE WHEN aadhaarMasked = '' THEN 'XXXX-XXXX-' || PRINTF('%04d', 1000 + ((id * 173) % 8999)) ELSE aadhaarMasked END,
        apaarId = CASE WHEN apaarId = '' THEN '94' || PRINTF('%010d', 1000000000 + (id * 7919) % 8999999999) ELSE apaarId END,
        penNumber = CASE WHEN penNumber = '' THEN '2348' || PRINTF('%07d', (id * 3571) % 9999999) ELSE penNumber END,
        samagraId = CASE WHEN samagraId = '' THEN '14' || PRINTF('%07d', (id * 2903) % 9999999) ELSE samagraId END,
        permanentAddress = CASE WHEN permanentAddress = '' THEN address || ', Burhanpur, Madhya Pradesh - 450331' ELSE permanentAddress END,
        tcNumber = CASE WHEN previousSchool != 'MVA Junior Wing' AND tcNumber = '' THEN 'TC/' || SUBSTR(admissionDate, 1, 4) || '/' || PRINTF('%04d', id % 9999) ELSE tcNumber END,
        tcIssueDate = CASE WHEN previousSchool != 'MVA Junior Wing' AND tcIssueDate = '' THEN SUBSTR(admissionDate, 1, 4) || '-03-25' ELSE tcIssueDate END,
        tcStatus = CASE WHEN previousSchool != 'MVA Junior Wing' THEN 'Submitted & Verified' ELSE 'Internal Promotion' END,
        admissionType = CASE WHEN previousSchool != 'MVA Junior Wing' THEN 'Transfer / Migration' ELSE 'Regular Admission' END,
        studentMode = CASE WHEN (id % 7) = 0 THEN 'Hostel Boarder' ELSE 'Day Scholar' END,
        hostelName = CASE WHEN (id % 7) = 0 THEN (CASE (id % 4) WHEN 0 THEN 'Vision Mantra Hostel' WHEN 1 THEN 'Udaan Hostel' WHEN 2 THEN 'Divine Hostel' ELSE 'Passion Hostel' END) ELSE 'None (Day Scholar)' END,
        transportRoute = CASE WHEN (id % 7) = 0 THEN 'Campus Hostel Resident' ELSE 'Route ' || PRINTF('%02d', (id % 8) + 1) || ' - Burhanpur City' END,
        heightCm = CAST(135 + (id % 42) AS TEXT),
        weightKg = CAST(32 + (id % 36) AS TEXT),
        documentsVerified = CASE WHEN previousSchool != 'MVA Junior Wing' THEN 'Birth Certificate, Previous TC, Marksheet, Aadhaar Card, Samagra ID, Photos' ELSE 'Birth Certificate, Aadhaar Card, Samagra ID, Photos' END
      WHERE admissionNumber = '';
    `);
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS app_secrets (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      createdAt TEXT NOT NULL
    );
  `);
}

export function getOrCreateAppSecret(key: string): string {
  db.exec(`
    CREATE TABLE IF NOT EXISTS app_secrets (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      createdAt TEXT NOT NULL
    );
  `);
  const row = db.prepare('SELECT value FROM app_secrets WHERE key = ?').get(key) as { value: string } | undefined;
  if (row?.value) {
    return row.value;
  }
  const secret = crypto.randomBytes(32).toString('hex');
  db.prepare('INSERT OR IGNORE INTO app_secrets (key, value, createdAt) VALUES (?, ?, ?)').run(
    key,
    secret,
    new Date().toISOString()
  );
  const stored = db.prepare('SELECT value FROM app_secrets WHERE key = ?').get(key) as { value: string } | undefined;
  return stored?.value || secret;
}

export function computeGrade(pct: number): string {
  if (pct >= 91) return 'A1';
  if (pct >= 81) return 'A2';
  if (pct >= 71) return 'B1';
  if (pct >= 61) return 'B2';
  if (pct >= 51) return 'C1';
  if (pct >= 41) return 'C2';
  if (pct >= 33) return 'D';
  return 'E';
}

export function seedDatabaseIfEmpty(): void {
  initSchema();
  const initialAdminPass = process.env.ADMIN_INITIAL_PASSWORD || 'admin@123';
  const adminPassHash = hashPassword(initialAdminPass);
  const nowIso = new Date().toISOString();

  // Ensure Adminmva exists and uses the configured admin password (admin@123 by default)
  const existingAdmin = db
    .prepare("SELECT id, fullName, designation, passwordHash FROM users WHERE UPPER(username) = 'ADMINMVA'")
    .get() as { id: number; fullName: string; designation: string; passwordHash: string } | undefined;
  if (existingAdmin) {
    if (!existingAdmin.passwordHash.startsWith('scrypt:') || !verifyPassword(initialAdminPass, existingAdmin.passwordHash)) {
      db.prepare("UPDATE users SET username = 'Adminmva', passwordHash = ?, status = 'ACTIVE' WHERE id = ?").run(
        adminPassHash,
        existingAdmin.id
      );
    }
    if (existingAdmin.fullName === 'Dr. Anand Chouksey (Principal & Admin)') {
      db.prepare("UPDATE users SET fullName = 'Shri Anand Prakash Chouksey (Founder & Chairman)', designation = 'Founder & Chairman' WHERE id = ?").run(
        existingAdmin.id
      );
    }
  }

  // Remove any legacy demo password hashes from non-admin accounts so passwords must be assigned via Admin Panel
  const legacyDemoHash = legacyHmacHash('Demo@2026!');
  db.prepare("UPDATE users SET passwordHash = 'UNASSIGNED' WHERE role != 'ADMIN' AND passwordHash = ?").run(
    legacyDemoHash
  );

  // Remove pre-seeded/unassigned demo STUDENT user accounts (students only get portal logins when Admin assigns a password)
  db.prepare(
    "DELETE FROM users WHERE role = 'STUDENT' AND (passwordHash IS NULL OR passwordHash = '' OR passwordHash = 'UNASSIGNED')"
  ).run();

  // Assign active demo passwords for Wing Heads, Enrollment Staff, and Fee Staff when unassigned
  const enrollDemoPassHash = hashPassword(process.env.ENROLL_DEMO_PASSWORD || 'Enroll@123');
  const feeDemoPassHash = hashPassword(process.env.FEE_DEMO_PASSWORD || 'Fee@123');
  const wingHeadDemoPassHash = hashPassword(process.env.WINGHEAD_DEMO_PASSWORD || 'WingHead@123');

  // Ensure Enrollment Staff account IDs exist and are active
  db.prepare(`
    INSERT OR IGNORE INTO users (username, role, fullName, email, phone, passwordHash, assignedClassId, designation, department, qualification, address, joiningDate, notes, status, createdAt)
    VALUES (?, 'ENROLLMENT_STAFF', ?, ?, ?, ?, NULL, 'Admissions Officer', 'Admissions & Student Records', 'MBA (Education Management)', 'MVA Admin Block, Burhanpur', '2021-04-01', 'Primary admissions and transfer certificate desk officer.', 'ACTIVE', ?)
  `).run('ENR-01', 'Mr. Vikram Patidar (Enrollment Desk)', 'enrollment@mvaburhanpur.com', '+91 93025 11112', enrollDemoPassHash, nowIso);
  db.prepare(`
    UPDATE users
    SET passwordHash = CASE WHEN passwordHash IS NULL OR passwordHash = '' OR passwordHash = 'UNASSIGNED' THEN ? ELSE passwordHash END,
        status = 'ACTIVE',
        department = COALESCE(NULLIF(department, ''), 'Admissions & Student Records'),
        qualification = COALESCE(NULLIF(qualification, ''), 'MBA (Education Management)')
    WHERE UPPER(username) = 'ENR-01'
  `).run(enrollDemoPassHash);

  // Ensure Fees Management Staff account ID exists and is active
  db.prepare(`
    INSERT OR IGNORE INTO users (username, role, fullName, email, phone, passwordHash, assignedClassId, designation, department, qualification, address, joiningDate, notes, status, createdAt)
    VALUES (?, 'FEE_STAFF', ?, ?, ?, ?, NULL, 'Accounts Officer', 'Finance & Fee Ledger', 'M.Com, CA Inter', 'MVA Accounts Counter, Burhanpur', '2020-06-15', 'UPI verification, receipt generation, and scholarship concession desk.', 'ACTIVE', ?)
  `).run('FEE-01', 'Mr. Ramesh Patidar (Fee & Accounts Officer)', 'fees@mvaburhanpur.com', '+91 93025 11113', feeDemoPassHash, nowIso);
  db.prepare(`
    UPDATE users
    SET passwordHash = CASE WHEN passwordHash IS NULL OR passwordHash = '' OR passwordHash = 'UNASSIGNED' THEN ? ELSE passwordHash END,
        status = 'ACTIVE',
        department = COALESCE(NULLIF(department, ''), 'Finance & Fee Ledger'),
        qualification = COALESCE(NULLIF(qualification, ''), 'M.Com, CA Inter')
    WHERE UPPER(username) = 'FEE-01'
  `).run(feeDemoPassHash);

  // Ensure all 5 Campus Wings & Dedicated Wing Head accounts exist with active demo passwords & linked wingId
  const wingSeeds: Array<{
    name: string;
    gradeRangeLabel: string;
    minGrade: number;
    maxGrade: number;
    genderScope: 'Both' | 'Boys' | 'Girls';
    username: string;
    fullName: string;
    designation: string;
    email: string;
    phone: string;
  }> = [
    {
      name: 'Mantra Wing',
      gradeRangeLabel: 'Classes 1–5 (Both)',
      minGrade: 1,
      maxGrade: 5,
      genderScope: 'Both',
      username: 'WH-MANTRA',
      fullName: 'Ms. Sheetal Popli',
      designation: 'Deputy Principal',
      email: 'mantra.head@mvaburhanpur.com',
      phone: '+91 93025 11121',
    },
    {
      name: 'Petal Wing',
      gradeRangeLabel: 'Classes 6–8',
      minGrade: 6,
      maxGrade: 8,
      genderScope: 'Both',
      username: 'WH-PETAL',
      fullName: 'Ms. Vibha Jetli',
      designation: 'Deputy Principal',
      email: 'petal.head@mvaburhanpur.com',
      phone: '+91 93025 11122',
    },
    {
      name: 'Paradise Wing',
      gradeRangeLabel: 'Classes 9–10 (Boys)',
      minGrade: 9,
      maxGrade: 10,
      genderScope: 'Boys',
      username: 'WH-PARADISE',
      fullName: 'Ms. Monika Agrawal',
      designation: 'Vice Principal',
      email: 'paradise.head@mvaburhanpur.com',
      phone: '+91 93025 11123',
    },
    {
      name: 'Divine Wing',
      gradeRangeLabel: 'Classes 6–12 (Girls)',
      minGrade: 6,
      maxGrade: 12,
      genderScope: 'Girls',
      username: 'WH-DIVINE',
      fullName: 'Ms. Pratibha Nair',
      designation: 'Deputy Principal',
      email: 'divine.head@mvaburhanpur.com',
      phone: '+91 93025 11124',
    },
    {
      name: 'Udaan Wing',
      gradeRangeLabel: 'Classes 11–12 (Boys)',
      minGrade: 11,
      maxGrade: 12,
      genderScope: 'Boys',
      username: 'WH-UDAAN',
      fullName: 'Mrs. Jasveer Singh Parmar',
      designation: 'Principal',
      email: 'udaan.head@mvaburhanpur.com',
      phone: '+91 93025 11125',
    },
  ];

  const wingIdByName = new Map<string, number>();
  for (const w of wingSeeds) {
    db.prepare(`
      INSERT OR IGNORE INTO users (username, role, fullName, email, phone, passwordHash, assignedClassId, designation, department, qualification, address, joiningDate, notes, status, createdAt)
      VALUES (?, 'WING_HEAD', ?, ?, ?, ?, NULL, ?, ?, 'M.A., M.Ed.', 'Macro Vision Academy Campus, Burhanpur', '2019-04-01', ?, 'ACTIVE', ?)
    `).run(w.username, w.fullName, w.email, w.phone, wingHeadDemoPassHash, w.designation, `${w.name} Leadership`, `Head of ${w.name} (${w.gradeRangeLabel})`, nowIso);

    const headUser = db
      .prepare('SELECT id, passwordHash, wingId FROM users WHERE UPPER(username) = UPPER(?)')
      .get(w.username) as { id: number; passwordHash: string; wingId: number | null } | undefined;

    db.prepare(`
      INSERT OR IGNORE INTO wings (name, gradeRangeLabel, minGrade, maxGrade, genderScope, headUserId, headDesignation, createdAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(w.name, w.gradeRangeLabel, w.minGrade, w.maxGrade, w.genderScope, headUser?.id ?? null, w.designation, nowIso);

    const wingRow = db.prepare('SELECT id, headUserId FROM wings WHERE name = ?').get(w.name) as { id: number; headUserId: number | null } | undefined;
    if (wingRow) {
      wingIdByName.set(w.name, wingRow.id);
      if (headUser) {
        if (!wingRow.headUserId) {
          db.prepare('UPDATE wings SET headUserId = ? WHERE id = ?').run(headUser.id, wingRow.id);
        }
        db.prepare(`
          UPDATE users
          SET wingId = COALESCE(wingId, ?),
              designation = COALESCE(NULLIF(designation, ''), ?),
              department = COALESCE(NULLIF(department, ''), ?),
              qualification = COALESCE(NULLIF(qualification, ''), 'M.A., M.Ed.'),
              passwordHash = CASE WHEN passwordHash IS NULL OR passwordHash = '' OR passwordHash = 'UNASSIGNED' THEN ? ELSE passwordHash END,
              status = 'ACTIVE'
          WHERE id = ?
        `).run(wingRow.id, w.designation, `${w.name} Leadership`, wingHeadDemoPassHash, headUser.id);
      }
    }
  }

  const mapUnassignedClassesToWings = () => {
    const unmappedClasses = db.prepare('SELECT id, name, section FROM classes WHERE wingId IS NULL').all() as Array<{
      id: number;
      name: string;
      section: string;
    }>;
    if (unmappedClasses.length > 0) {
      const updateClsWing = db.prepare('UPDATE classes SET wingId = ? WHERE id = ?');
      for (const cls of unmappedClasses) {
        const gradeNum = parseInt(cls.name.replace(/\D+/g, ''), 10) || 1;
        const secUpper = cls.section.trim().toUpperCase();
        let targetWingName = 'Mantra Wing';
        if (gradeNum >= 1 && gradeNum <= 5) {
          targetWingName = 'Mantra Wing';
        } else if (secUpper === 'D' || secUpper === 'E' || secUpper.includes('GIRL')) {
          targetWingName = 'Divine Wing';
        } else if (gradeNum >= 6 && gradeNum <= 8) {
          targetWingName = 'Petal Wing';
        } else if (gradeNum >= 9 && gradeNum <= 10) {
          targetWingName = 'Paradise Wing';
        } else {
          targetWingName = 'Udaan Wing';
        }
        const wId = wingIdByName.get(targetWingName);
        if (wId) updateClsWing.run(wId, cls.id);
      }
    }
    db.prepare(`
      UPDATE users
      SET wingId = (SELECT c.wingId FROM classes c WHERE c.id = users.assignedClassId)
      WHERE role = 'TEACHER' AND wingId IS NULL AND assignedClassId IS NOT NULL
    `).run();
  };

  mapUnassignedClassesToWings();

  const seededClasses = db.prepare('SELECT COUNT(*) as cnt FROM classes').get() as { cnt: number };
  const seededSettings = db.prepare('SELECT COUNT(*) as cnt FROM school_settings').get() as { cnt: number };
  purgeLegacyParentLogins();
  if (seededClasses.cnt > 0 && seededSettings.cnt > 0) {
    seedDemoTeachersAnd60StudentsPerClass(db, hashPassword, computeGrade);
    seedClass9ParadiseWing(db, hashPassword, computeGrade);
    purgeLegacyParentLogins();
    return;
  }

  const startMs = Date.now();
  const unassignedPassHash = 'UNASSIGNED';

  db.exec('BEGIN TRANSACTION');
  try {
    // 1. School settings
    db.prepare(`
      INSERT OR REPLACE INTO school_settings
      (id, schoolName, currentAcademicYear, tagline, schoolEmail, schoolPhone, address, primaryColor, accentColor, merchantUpiId, merchantPayeeName, bankAccountSummary, logoUrl, cbseAffiliationNo, schoolCode, principalName, motto, establishedYear)
      VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'Macro Vision Academy Burhanpur',
      '2026-2027',
      'Everything about your child’s school journey — in one place.',
      'contactus@mvaburhanpur.com',
      '+91 93025 11111',
      'Renuka Mata Road, Near All Is Well Hospital, Hatnur, Burhanpur, Madhya Pradesh 450331',
      '#1E3A8A',
      '#F59E0B',
      'mvaburhanpur@icici',
      'Macro Vision Academy Burhanpur',
      'ICICI Bank Burhanpur · A/C •••• 4821 · IFSC ICIC0001492',
      '/src/assets/images/mva_crest_1796037002194.jpg',
      '1030178',
      '50156',
      'Mr. Jasvir Singh Parmar (M.A., B.Ed.)',
      'Beyond the Curriculum. Expanding Horizons. Outshine.',
      '2002'
    );

    // 2. Admin user
    db.prepare(`
      INSERT OR IGNORE INTO users (username, role, fullName, email, phone, passwordHash, assignedClassId, designation, status, createdAt)
      VALUES (?, 'ADMIN', ?, ?, ?, ?, NULL, 'Founder & Chairman', 'ACTIVE', ?)
    `).run('Adminmva', 'Shri Anand Prakash Chouksey (Founder & Chairman)', 'admin@mvaburhanpur.com', '+91 93025 11111', adminPassHash, nowIso);

    // 3. Classes: 12 Grades x 5 Sections (A-E) = 60 Classes x 250 Students = 15,000 Students!
    const sections = ['A', 'B', 'C', 'D', 'E'];
    const insertClass = db.prepare(`
      INSERT OR IGNORE INTO classes (name, section, roomNumber, classTeacherId, capacity)
      VALUES (?, ?, ?, NULL, 260)
    `);
    for (let grade = 1; grade <= 12; grade++) {
      for (let sIdx = 0; sIdx < sections.length; sIdx++) {
        const sec = sections[sIdx];
        const room = `${100 + grade * 10 + sIdx + 1}`;
        insertClass.run(`Class ${grade}`, sec, room);
      }
    }

    mapUnassignedClassesToWings();

    const allClasses = db.prepare('SELECT id, name, section FROM classes ORDER BY id').all() as Array<{
      id: number;
      name: string;
      section: string;
    }>;

    // 4. Subjects
    const subjectSeed = [
      ['Mathematics', 'MATH-101', 'Mathematics'],
      ['Science & Robotics', 'SCI-102', 'Sciences'],
      ['English Literature', 'ENG-103', 'Languages'],
      ['Social Studies', 'SST-104', 'Humanities'],
      ['Computer Science & AI', 'CS-105', 'Technology'],
      ['Hindi Sahitya', 'HIN-106', 'Languages'],
    ];
    const insertSubj = db.prepare('INSERT OR IGNORE INTO subjects (name, code, department) VALUES (?, ?, ?)');
    for (const [name, code, dept] of subjectSeed) {
      insertSubj.run(name, code, dept);
    }
    const allSubjects = db.prepare('SELECT id, name, code FROM subjects ORDER BY id').all() as Array<{
      id: number;
      name: string;
      code: string;
    }>;

    // 5. Seed Teachers TCH-01 .. TCH-10 (TCH-01 assigned to Class 10-A!)
    const teacherNames = [
      'Prof. Meera Kulkarni',
      'Mr. Rajesh Deshmukh',
      'Mrs. Sunita Verma',
      'Dr. Arvind Joshi',
      'Ms. Kavita Patidar',
      'Mr. Sanjay Tiwari',
      'Mrs. Neha Sharma',
      'Mr. Pradeep Rathore',
      'Ms. Anjali Dubey',
      'Mr. Vivek Chouhan',
    ];
    const findClass = (gradeNum: number, sec: string) =>
      allClasses.find((c) => c.name === `Class ${gradeNum}` && c.section === sec)?.id ?? allClasses[0].id;

    const teacherTargetClasses = [
      findClass(10, 'A'),
      findClass(10, 'B'),
      findClass(9, 'A'),
      findClass(11, 'A'),
      findClass(12, 'A'),
      findClass(8, 'A'),
      findClass(7, 'A'),
      findClass(6, 'A'),
      findClass(5, 'A'),
      findClass(10, 'C'),
    ];

    const insertUser = db.prepare(`
      INSERT OR IGNORE INTO users (username, role, fullName, email, phone, passwordHash, assignedClassId, status, createdAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?)
    `);

    for (let i = 0; i < 10; i++) {
      const code = `TCH-${String(i + 1).padStart(2, '0')}`;
      const clsId = teacherTargetClasses[i];
      insertUser.run(
        code,
        'TEACHER',
        teacherNames[i],
        `${code.toLowerCase()}@mvaburhanpur.com`,
        `+91 9826${String(100000 + i * 1357).slice(0, 6)}`,
        unassignedPassHash,
        clsId,
        nowIso
      );
    }

    const teacherRows = db.prepare("SELECT id, username, fullName, assignedClassId FROM users WHERE role = 'TEACHER' ORDER BY id").all() as Array<{
      id: number;
      username: string;
      fullName: string;
      assignedClassId: number;
    }>;

    const updateClassTeacher = db.prepare('UPDATE classes SET classTeacherId = ? WHERE id = ?');
    for (const t of teacherRows) {
      if (t.assignedClassId) {
        updateClassTeacher.run(t.id, t.assignedClassId);
      }
    }

    // Class-subject allocations for the hero classes
    const insertAlloc = db.prepare('INSERT OR IGNORE INTO class_subjects (classId, subjectId, teacherId) VALUES (?, ?, ?)');
    for (const clsId of teacherTargetClasses) {
      allSubjects.forEach((subj, idx) => {
        const teacher = teacherRows[idx % teacherRows.length];
        insertAlloc.run(clsId, subj.id, teacher.id);
      });
    }

    const class10AId = findClass(10, 'A');
    const studentIdMap = new Map<string, number>();

    // 7. Seed Exams
    const insertExam = db.prepare(`
      INSERT INTO exams (title, classId, subjectId, date, startTime, durationMin, roomHall, maxMarks)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const examSeeds = [
      ['Mid-Term Assessment 2026', class10AId, allSubjects[0].id, '2026-10-12', '09:00 AM', 180, 'Block A · Hall 201', 100],
      ['Pre-Board Examination 2026', class10AId, allSubjects[1].id, '2026-12-08', '09:00 AM', 180, 'Block A · Hall 201', 100],
      ['Unit Test II · Mathematics', class10AId, allSubjects[0].id, '2026-12-14', '10:00 AM', 90, 'Room 201', 100],
      ['Unit Test II · Computer Science & AI', class10AId, allSubjects[4].id, '2026-12-18', '10:00 AM', 90, 'iMac Lab 1', 100],
    ];
    for (const ex of examSeeds) {
      insertExam.run(...ex);
    }
    const allExams = db.prepare('SELECT id, title FROM exams ORDER BY id').all() as Array<{ id: number; title: string }>;

    // 8. Seed Marks for Class 10-A top 40 students across all subjects & 2 exams
    const insertMark = db.prepare(`
      INSERT OR IGNORE INTO marks (studentId, subjectId, examId, marksObtained, maxMarks, grade, remark, enteredBy, createdAt)
      VALUES (?, ?, ?, ?, 100, ?, ?, ?, ?)
    `);
    const sampleRemarks = [
      'Consistent analytical precision and strong problem solving.',
      'Excellent conceptual clarity in practical lab work.',
      'Active class participation; keep refining speed.',
      'Outstanding presentation and neat derivations.',
      'Good steady improvement since last unit test.',
    ];

    let mIdx = 0;
    for (const [sCode, sRowId] of studentIdMap.entries()) {
      for (const ex of allExams.slice(0, 2)) {
        for (const subj of allSubjects) {
          mIdx++;
          const base = sCode === 'STU-10A-001' ? 88 : 72;
          const score = Math.min(99, base + ((mIdx * 7 + subj.id * 5 + ex.id * 3) % 12));
          insertMark.run(
            sRowId,
            subj.id,
            ex.id,
            score,
            computeGrade(score),
            sampleRemarks[mIdx % sampleRemarks.length],
            teacherRows[0].id,
            nowIso
          );
        }
      }
    }

    // 9. Seed Attendance for Class 10-A top 40 students over past 14 school days
    const insertAtt = db.prepare(`
      INSERT OR IGNORE INTO attendance (studentId, classId, date, status, note)
      VALUES (?, ?, ?, ?, ?)
    `);
    const today = new Date();
    for (let d = 0; d < 18; d++) {
      const dt = new Date(today);
      dt.setDate(today.getDate() - d);
      if (dt.getDay() === 0) continue; // skip Sundays
      const isoDate = dt.toISOString().slice(0, 10);
      let idx = 0;
      for (const [, sRowId] of studentIdMap.entries()) {
        idx++;
        let st = 'Present';
        let note = '';
        if ((idx + d) % 23 === 0) {
          st = 'Absent';
          note = 'Medical leave submitted by parent';
        } else if ((idx + d) % 19 === 0) {
          st = 'Late';
          note = 'Arrived 10 mins after morning assembly';
        }
        insertAtt.run(sRowId, class10AId, isoDate, st, note);
      }
    }

    // 10. Homework, Study Notes, Notices, Events, Gallery, Timetable, Remarks, Activities, Messages, Audit Logs
    const insertHw = db.prepare(`
      INSERT INTO homework (classId, subjectId, teacherId, title, instructions, dueDate, priority, maxScore, attachmentName, createdAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertHw.run(class10AId, allSubjects[0].id, teacherRows[0].id, 'Quadratic Equations Practice Set 4.2', 'Solve questions 1 to 15 in your class notebook and highlight discriminant cases.', '2026-12-05', 'High', 25, 'quadratic_set_4_2.pdf', nowIso);
    insertHw.run(class10AId, allSubjects[1].id, teacherRows[1].id, 'Solar Rover Circuit Diagram & Efficiency Lab', 'Sketch the photovoltaic load circuit and record voltage output readings.', '2026-12-07', 'Medium', 20, 'solar_lab_worksheet.pdf', nowIso);
    insertHw.run(class10AId, allSubjects[4].id, teacherRows[4].id, 'Python Data Structures & Binary Search', 'Implement iterative and recursive binary search on sorted student ID arrays.', '2026-12-09', 'High', 30, 'cs_binary_search.py', nowIso);

    const insertNote = db.prepare(`
      INSERT INTO notes (classId, subjectId, teacherId, chapter, topic, summary, fileName, createdAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertNote.run(class10AId, allSubjects[0].id, teacherRows[0].id, 'Chapter 4 · Quadratics', 'Nature of Roots & Vieta Relations', 'Comprehensive formula sheet covering discriminant analysis, symmetric root functions, and CBSE board exemplar problems.', 'ch4_quadratics_master_notes.pdf', nowIso);
    insertNote.run(class10AId, allSubjects[1].id, teacherRows[1].id, 'Chapter 11 · Electricity & Magnetism', 'Ohm’s Law, Kirchhoff Loops & Practical Circuits', 'Step-by-step solved numericals with circuit diagrams for board and foundation JEE preparation.', 'ch11_electricity_revision.pdf', nowIso);
    insertNote.run(class10AId, allSubjects[4].id, teacherRows[4].id, 'Unit 3 · Database Management', 'SQL Indexing & Relational Normalization', 'How B-Tree indexes accelerate queries across 15,000+ school records in real-time.', 'unit3_sql_indexing.pdf', nowIso);

    const insertNotice = db.prepare(`
      INSERT INTO notices (title, description, category, priority, audience, pinned, authorName, createdAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertNotice.run('Winter Term Parent–Teacher Meeting (PTM)', 'Parents of Classes 1 to 12 are invited to meet homeroom teachers on Saturday, 12 December from 9:00 AM to 1:30 PM at the Main Academic Block.', 'PTM', 'Important', 'All Users', 1, 'Shri Anand Prakash Chouksey', nowIso);
    insertNotice.run('Annual STEM & Robotics Innovation Expo 2026', 'Student project teams from Classes 6–12 will demonstrate solar rovers, IoT weather stations, and AI study tools at the Marble Dome Courtyard.', 'Event', 'Normal', 'All Users', 1, 'Prof. Meera Kulkarni', nowIso);
    insertNotice.run('Pre-Board Date Sheet Released for Class 10 & 12', 'Check the Exam Timetable tab for reporting times, hall numbers, and CBSE practical submission deadlines.', 'Exam', 'Urgent', 'Parents', 0, 'Examination Cell', nowIso);

    const insertEvent = db.prepare(`
      INSERT INTO events (title, category, date, startTime, location, description)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    insertEvent.run('Pre-Board Mathematics Examination', 'Exam', '2026-12-08', '09:00 AM', 'Main Block · Hall 201', 'Three-hour descriptive board pattern assessment.');
    insertEvent.run('Winter Parent–Teacher Meeting', 'PTM', '2026-12-12', '09:00 AM', 'Respective Homerooms', 'Review Term 1 report cards and attendance records.');
    insertEvent.run('Inter-House Robotics & Coding Olympiad', 'Competition', '2026-12-19', '10:30 AM', 'iMac & Robotics Lab', 'Nalanda, Takshashila, Vikramshila, and Ujjaini house teams compete.');
    insertEvent.run('Annual Cultural & Sports Day', 'School Event', '2026-12-23', '08:30 AM', 'Central Stadium Ground', 'March past, track finals, and cultural showcase.');

    const insertGallery = db.prepare(`
      INSERT INTO gallery (title, category, date, description, mediaUrl, mediaType, uploadedBy)
      VALUES (?, ?, ?, ?, ?, 'image', ?)
    `);
    insertGallery.run('Annual STEM & Solar Rover Exhibition', 'Science Fair', '2026-11-18', 'Class 10 innovators demonstrating photovoltaic rover telemetry models.', '/src/assets/images/gallery_science_fair_1796037003790.jpg', 'Prof. Meera Kulkarni');
    insertGallery.run('Apple iMac & Autonomous Robotics Lab', 'Robotics Lab', '2026-11-22', 'Students programming autonomous vision bots at the MVA Technology Center.', '/src/assets/images/gallery_computer_lab_1796037004291.jpg', 'Ms. Kavita Patidar');
    insertGallery.run('Burhanpur Main Campus Aerial Showcase', 'Campus', '2026-11-10', 'Morning view of the Main Academic Block, Marble Dome Pavilion, West Wings, and Bus Courtyard.', '/src/assets/images/campus_aerial_1796037002865.jpg', 'Adminmva');

    const rajveerId = studentIdMap.get('STU-10A-001');
    if (rajveerId) {
      db.prepare(`
        INSERT INTO activities (studentId, title, date, description, mediaUrl, mediaType, uploadedBy)
        VALUES (?, ?, ?, ?, ?, 'image', ?)
      `).run(rajveerId, 'First Prize · Solar Robotics Working Model', '2026-11-18', 'Rajveer led Team Takshashila to 1st place in the Regional STEM Innovation Showcase.', '/src/assets/images/gallery_science_fair_1796037003790.jpg', 'Prof. Meera Kulkarni');

      db.prepare(`
        INSERT INTO remarks (studentId, teacherId, teacherName, category, priority, note, createdAt)
        VALUES (?, ?, ?, 'Academic', 'Medium Priority', ?, ?)
      `).run(rajveerId, teacherRows[0].id, teacherRows[0].fullName, 'Shows strong leadership in STEM lab sessions and maintains 96%+ attendance.', nowIso);

      db.prepare(`
        INSERT INTO cloud_notes (studentId, category, content, createdAt)
        VALUES (?, 'Study', ?, ?)
      `).run(rajveerId, 'Revise Quadratic Equations Chapter 4 and submit Robotics Lab circuit diagram before Friday.', nowIso);
    }

    // Timetable for Class 10-A (and reusable fallback)
    const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const slots = [
      ['08:15 – 09:00', 'Mathematics', 'Prof. Meera Kulkarni', 'Room 201'],
      ['09:00 – 09:45', 'Science & Robotics', 'Mr. Rajesh Deshmukh', 'Physics Lab'],
      ['09:45 – 10:30', 'English Literature', 'Mrs. Sunita Verma', 'Room 201'],
      ['10:45 – 11:30', 'Computer Science & AI', 'Ms. Kavita Patidar', 'iMac Lab 1'],
      ['11:30 – 12:15', 'Social Studies', 'Dr. Arvind Joshi', 'Room 201'],
      ['12:15 – 01:00', 'Hindi Sahitya', 'Mr. Sanjay Tiwari', 'Room 201'],
    ];
    const insertTt = db.prepare(`
      INSERT INTO timetable (classId, dayOfWeek, periodNo, timeSlot, subjectName, teacherName, room)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    days.forEach((day, dIdx) => {
      slots.forEach((slot, pIdx) => {
        const rotated = slots[(pIdx + dIdx) % slots.length];
        insertTt.run(class10AId, day, pIdx + 1, slot[0], rotated[1], rotated[2], rotated[3]);
      });
    });

    // Initial Audit Logs
    const insertAudit = db.prepare(`
      INSERT INTO audit_logs (actorUsername, actorRole, action, target, details, createdAt)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    insertAudit.run('Adminmva', 'ADMIN', 'DATABASE_BOOTSTRAP', 'School Structure', 'Initialized 60 classes (1A–12E), 6 subjects, and 10 faculty accounts (0 students).', nowIso);
    insertAudit.run('Adminmva', 'ADMIN', 'NOTICE_PINNED', 'Winter Term PTM', 'Pinned Winter Term Parent–Teacher Meeting circular for All Users.', nowIso);

    db.exec('COMMIT');
    console.log(`[MVA DB] Initialized campus schema in ${Date.now() - startMs}ms`);
  } catch (err) {
    db.exec('ROLLBACK');
    console.error('[MVA DB] Seed error:', err);
    throw err;
  }

  seedDemoTeachersAnd60StudentsPerClass(db, hashPassword, computeGrade);
  seedClass9ParadiseWing(db, hashPassword, computeGrade);
  purgeLegacyParentLogins();
}

function purgeLegacyParentLogins(): void {
  // Permanently purge any legacy PARENT logins and parent_links from persistent databases
  const legacyParentCount = (
    db.prepare("SELECT COUNT(*) AS cnt FROM users WHERE role = 'PARENT'").get() as { cnt: number }
  ).cnt;
  const legacyParentLinkCount = (
    db.prepare('SELECT COUNT(*) AS cnt FROM parent_links').get() as { cnt: number }
  ).cnt;
  if (legacyParentCount > 0 || legacyParentLinkCount > 0) {
    db.exec('BEGIN TRANSACTION');
    try {
      db.prepare('DELETE FROM parent_links').run();
      if (legacyParentCount > 0) {
        db.prepare("DELETE FROM notifications WHERE userId IN (SELECT id FROM users WHERE role = 'PARENT')").run();
        db.prepare(
          "DELETE FROM messages WHERE senderId IN (SELECT id FROM users WHERE role = 'PARENT') OR recipientId IN (SELECT id FROM users WHERE role = 'PARENT')"
        ).run();
        db.prepare("DELETE FROM users WHERE role = 'PARENT'").run();
      }
      db.exec('COMMIT');
      console.log(`[MVA DB] Purged ${legacyParentCount} legacy parent account(s) and ${legacyParentLinkCount} parent link(s).`);
    } catch (err) {
      db.exec('ROLLBACK');
      console.error('[MVA DB] Legacy parent cleanup error:', err);
    }
  }
}

export function purgeAllStudentsAndRecords(): { deletedStudents: number; deletedParents: number } {
  db.exec('BEGIN TRANSACTION');
  try {
    const deletedStudents = Number(
      (db.prepare('SELECT COUNT(*) as cnt FROM students').get() as { cnt: number }).cnt
    );

    db.prepare('DELETE FROM parent_links').run();
    db.prepare('DELETE FROM student_class_history').run();
    db.prepare('DELETE FROM fees').run();
    db.prepare('DELETE FROM marks').run();
    db.prepare('DELETE FROM attendance').run();
    db.prepare('DELETE FROM activities').run();
    db.prepare('DELETE FROM remarks').run();
    db.prepare('DELETE FROM chronosphere_feedback').run();
    db.prepare('DELETE FROM cloud_notes').run();
    db.prepare("DELETE FROM notifications WHERE userId IN (SELECT id FROM users WHERE role = 'STUDENT')").run();
    db.prepare(
      "DELETE FROM messages WHERE senderId IN (SELECT id FROM users WHERE role = 'STUDENT') OR recipientId IN (SELECT id FROM users WHERE role = 'STUDENT')"
    ).run();
    db.prepare("DELETE FROM users WHERE role = 'STUDENT'").run();
    db.prepare('DELETE FROM students').run();

    db.exec('COMMIT');
    return { deletedStudents, deletedParents: 0 };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function logAudit(actorUsername: string, actorRole: string, action: string, target: string, details: string): void {
  db.prepare(`
    INSERT INTO audit_logs (actorUsername, actorRole, action, target, details, createdAt)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(actorUsername, actorRole, action, target, details, new Date().toISOString());
}

/**
 * Ensures any of the 15,000 students has realistic marks & attendance on first inspection
 * without bloating initial database bootstrap beyond <1s.
 */
export function ensureStudentAcademicRecords(studentId: number, classId: number): void {
  const existingMarks = db.prepare('SELECT COUNT(*) as cnt FROM marks WHERE studentId = ?').get(studentId) as { cnt: number };
  if (existingMarks.cnt === 0) {
    const subjects = db.prepare('SELECT id FROM subjects ORDER BY id').all() as Array<{ id: number }>;
    const exams = db.prepare('SELECT id FROM exams ORDER BY id LIMIT 2').all() as Array<{ id: number }>;
    const ins = db.prepare(`
      INSERT OR IGNORE INTO marks (studentId, subjectId, examId, marksObtained, maxMarks, grade, remark, enteredBy, createdAt)
      VALUES (?, ?, ?, ?, 100, ?, ?, 1, ?)
    `);
    const now = new Date().toISOString();
    db.exec('BEGIN TRANSACTION');
    try {
      exams.forEach((ex, eIdx) => {
        subjects.forEach((subj, sIdx) => {
          const score = 70 + ((studentId * 7 + subj.id * 11 + eIdx * 5 + sIdx * 3) % 28);
          ins.run(studentId, subj.id, ex.id, score, computeGrade(score), 'Consistent classroom performance.', now);
        });
      });
      db.exec('COMMIT');
    } catch {
      db.exec('ROLLBACK');
    }
  }

  const existingAtt = db.prepare('SELECT COUNT(*) as cnt FROM attendance WHERE studentId = ?').get(studentId) as { cnt: number };
  if (existingAtt.cnt === 0) {
    const insAtt = db.prepare(`
      INSERT OR IGNORE INTO attendance (studentId, classId, date, status, note)
      VALUES (?, ?, ?, ?, ?)
    `);
    const today = new Date();
    db.exec('BEGIN TRANSACTION');
    try {
      for (let d = 0; d < 14; d++) {
        const dt = new Date(today);
        dt.setDate(today.getDate() - d);
        if (dt.getDay() === 0) continue;
        const iso = dt.toISOString().slice(0, 10);
        const st = (studentId + d) % 19 === 0 ? 'Absent' : (studentId + d) % 17 === 0 ? 'Late' : 'Present';
        insAtt.run(studentId, classId, iso, st, st === 'Absent' ? 'Parent informed' : '');
      }
      db.exec('COMMIT');
    } catch {
      db.exec('ROLLBACK');
    }
  }
}
