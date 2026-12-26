import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { createServer as createViteServer } from 'vite';
import { handleAssistantAsk } from './src/server/assistantEngine.ts';
import { parseAttendanceFile, parseClassAttendanceFile } from './src/server/attendanceImport.ts';
import {
  db,
  DATA_DIR,
  seedDatabaseIfEmpty,
  getOrCreateAppSecret,
  hashPassword,
  verifyPassword,
  computeGrade,
  logAudit,
  ensureStudentAcademicRecords,
  purgeAllStudentsAndRecords,
} from './src/server/db.ts';

seedDatabaseIfEmpty();

const UPLOAD_DIR = path.resolve(DATA_DIR, 'uploads');
const UPLOAD_CHUNKS_DIR = path.resolve(DATA_DIR, 'upload_chunks');
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}
if (!fs.existsSync(UPLOAD_CHUNKS_DIR)) {
  fs.mkdirSync(UPLOAD_CHUNKS_DIR, { recursive: true });
}

const app = express();
app.set('trust proxy', 1);

app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
  }
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});

app.use(express.json({ limit: '15mb' }));

const PORT = Number(process.env.PORT || 3000);
const SESSION_SECRET = process.env.SESSION_SECRET || getOrCreateAppSecret('SESSION_SECRET');
const FEE_HMAC_SECRET = process.env.FEE_HMAC_SECRET || getOrCreateAppSecret('FEE_HMAC_SECRET');

const AUTH_WINDOW_MS = 5 * 60 * 1000;
const AUTH_MAX_ATTEMPTS = 15;
const authAttempts = new Map<string, number[]>();

function isRateLimited(key: string): boolean {
  const now = Date.now();
  const timestamps = (authAttempts.get(key) || []).filter((ts) => now - ts < AUTH_WINDOW_MS);
  authAttempts.set(key, timestamps);
  return timestamps.length >= AUTH_MAX_ATTEMPTS;
}

function recordFailedAttempt(key: string): void {
  const now = Date.now();
  const timestamps = (authAttempts.get(key) || []).filter((ts) => now - ts < AUTH_WINDOW_MS);
  timestamps.push(now);
  authAttempts.set(key, timestamps);
}

function clearRateLimit(key: string): void {
  authAttempts.delete(key);
}

type PortalUserRole =
  | 'ADMIN'
  | 'WING_HEAD'
  | 'TEACHER'
  | 'ENROLLMENT_STAFF'
  | 'FEE_STAFF'
  | 'STUDENT';

interface SessionPayload {
  userId: number;
  username: string;
  role: PortalUserRole;
  exp: number;
}

function signToken(payload: SessionPayload): string {
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyToken(token: string): SessionPayload | null {
  try {
    const [data, sig] = token.split('.');
    if (!data || !sig) return null;
    const expected = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
    if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8')) as SessionPayload;
    if (parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

function parseCookies(req: Request): Record<string, string> {
  const raw = req.headers.cookie || '';
  const out: Record<string, string> = {};
  raw.split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx > 0) {
      try {
        out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
      } catch {
        out[part.slice(0, idx).trim()] = part.slice(idx + 1).trim();
      }
    }
  });
  return out;
}

function isHttpsRequest(req: Request): boolean {
  const xfProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  const origin = String(req.headers.origin || '').toLowerCase();
  return Boolean(req.secure || xfProto === 'https' || origin.startsWith('https://'));
}

function buildSessionCookie(req: Request, token: string, maxAgeSeconds: number): string {
  const base = `mva_session=${encodeURIComponent(token)}; Path=/; HttpOnly; Max-Age=${maxAgeSeconds}`;
  if (isHttpsRequest(req)) {
    return `${base}; SameSite=None; Secure; Partitioned`;
  }
  return `${base}; SameSite=Lax`;
}

interface AuthedRequest extends Request {
  user?: {
    id: number;
    username: string;
    role: PortalUserRole;
    fullName: string;
    email: string;
    phone: string;
    assignedClassId: number | null;
    assignedClassName: string | null;
    wingId: number | null;
    wingName: string | null;
    wingGradeRange: string | null;
    designation: string;
    department: string;
    qualification: string;
    address: string;
    joiningDate: string;
    notes: string;
    status: 'ACTIVE' | 'DISABLED';
    mustChangePassword: boolean;
  };
}

function buildUserResponse(userId: number) {
  const u = db
    .prepare(`
      SELECT u.id, u.username, u.role, u.fullName, u.email, u.phone, u.assignedClassId,
             COALESCE(u.wingId, (SELECT w2.id FROM wings w2 WHERE w2.headUserId = u.id LIMIT 1)) AS wingId,
             u.designation, u.department, u.qualification, u.address, u.joiningDate, u.notes, u.status, u.mustChangePassword,
             CASE WHEN c.id IS NOT NULL THEN (c.name || ' - ' || c.section) ELSE NULL END AS assignedClassName,
             w.name AS wingName,
             w.gradeRangeLabel AS wingGradeRange
      FROM users u
      LEFT JOIN classes c ON c.id = u.assignedClassId
      LEFT JOIN wings w ON w.id = COALESCE(u.wingId, (SELECT w2.id FROM wings w2 WHERE w2.headUserId = u.id LIMIT 1))
      WHERE u.id = ?
    `)
    .get(userId) as (Omit<NonNullable<AuthedRequest['user']>, 'mustChangePassword'> & { mustChangePassword: number }) | undefined;

  if (!u) return null;

  let linkedStudents: unknown[] = [];
  if (u.role === 'STUDENT') {
    linkedStudents = db
      .prepare(`
        SELECT s.*, (c.name || ' - ' || c.section) AS className
        FROM students s
        JOIN classes c ON c.id = s.classId
        WHERE UPPER(s.schoolId) = UPPER(?)
      `)
      .all(u.username);
  }

  return {
    ...u,
    mustChangePassword: Boolean(u.mustChangePassword),
    linkedStudents,
  };
}

function parseIdList(raw: unknown, maxBatch = 500): number[] | null {
  if (!Array.isArray(raw)) return null;
  const unique = Array.from(
    new Set(
      raw
        .map((v) => Number(v))
        .filter((n) => Number.isInteger(n) && n > 0)
    )
  );
  if (unique.length === 0 || unique.length > maxBatch) return null;
  return unique;
}

function deleteStudentCascade(studentId: number): { schoolId: string; fullName: string } | null {
  const st = db
    .prepare('SELECT id, schoolId, fullName FROM students WHERE id = ?')
    .get(studentId) as { id: number; schoolId: string; fullName: string } | undefined;
  if (!st) return null;
  db.prepare('DELETE FROM parent_links WHERE studentId = ?').run(studentId);
  db.prepare('DELETE FROM student_class_history WHERE studentId = ?').run(studentId);
  db.prepare('DELETE FROM fees WHERE studentId = ?').run(studentId);
  db.prepare('DELETE FROM marks WHERE studentId = ?').run(studentId);
  db.prepare('DELETE FROM attendance WHERE studentId = ?').run(studentId);
  db.prepare('DELETE FROM activities WHERE studentId = ?').run(studentId);
  db.prepare('DELETE FROM remarks WHERE studentId = ?').run(studentId);
  db.prepare('DELETE FROM chronosphere_feedback WHERE studentId = ?').run(studentId);
  db.prepare('DELETE FROM cloud_notes WHERE studentId = ?').run(studentId);
  db.prepare("DELETE FROM users WHERE UPPER(username) = UPPER(?) AND role = 'STUDENT'").run(st.schoolId);
  db.prepare('DELETE FROM students WHERE id = ?').run(studentId);
  return st;
}

function canAccessStudent(user: NonNullable<AuthedRequest['user']>, studentId: number): boolean {
  if (user.role === 'ADMIN' || user.role === 'ENROLLMENT_STAFF') return true;
  if (user.role === 'STUDENT') {
    return Boolean(
      db.prepare('SELECT 1 FROM students WHERE id = ? AND UPPER(schoolId) = UPPER(?)').get(studentId, user.username)
    );
  }
  if (user.role === 'TEACHER') {
    if (!user.assignedClassId) return true;
    const st = db.prepare('SELECT classId FROM students WHERE id = ?').get(studentId) as { classId: number } | undefined;
    if (!st) return false;
    if (st.classId === user.assignedClassId) return true;
    // Allow both old and new homeroom teachers after any class/section shift
    const shiftedLink = db
      .prepare('SELECT 1 FROM student_class_history WHERE studentId = ? AND (fromClassId = ? OR toClassId = ?) LIMIT 1')
      .get(studentId, user.assignedClassId, user.assignedClassId);
    if (shiftedLink) return true;
    return Boolean(
      db.prepare('SELECT 1 FROM class_subjects WHERE teacherId = ? AND classId = ?').get(user.id, st.classId)
    );
  }
  if (user.role === 'WING_HEAD') {
    if (!user.wingId) return false;
    const st = db
      .prepare('SELECT c.wingId FROM students s JOIN classes c ON c.id = s.classId WHERE s.id = ?')
      .get(studentId) as { wingId: number | null } | undefined;
    return Boolean(st && st.wingId === user.wingId);
  }
  return false;
}

function annotateStudentsWithShift<T extends { id: number; classId: number }>(
  rows: T[],
  viewerClassId?: number | null
): Array<T & { shiftRelation: 'CURRENT' | 'SHIFTED_IN' | 'SHIFTED_OUT'; latestShift: any; classHistory: any[] }> {
  if (!rows.length) return [];
  const ids = Array.from(new Set(rows.map((r) => Number(r.id)).filter((n) => Number.isInteger(n) && n > 0)));
  const historyByStudent = new Map<number, any[]>();
  if (ids.length > 0) {
    const ph = ids.map(() => '?').join(',');
    const histRows = db
      .prepare(`SELECT * FROM student_class_history WHERE studentId IN (${ph}) ORDER BY id DESC`)
      .all(...ids) as Array<any>;
    for (const h of histRows) {
      const arr = historyByStudent.get(Number(h.studentId)) || [];
      arr.push(h);
      historyByStudent.set(Number(h.studentId), arr);
    }
  }
  return rows.map((r) => {
    const history = historyByStudent.get(Number(r.id)) || [];
    const latestShift = history[0] || null;
    let shiftRelation: 'CURRENT' | 'SHIFTED_IN' | 'SHIFTED_OUT' = 'CURRENT';
    if (viewerClassId) {
      if (Number(r.classId) === Number(viewerClassId)) {
        if (history.some((h) => Number(h.toClassId) === Number(viewerClassId))) {
          shiftRelation = 'SHIFTED_IN';
        }
      } else if (history.some((h) => Number(h.fromClassId) === Number(viewerClassId) || Number(h.toClassId) === Number(viewerClassId))) {
        shiftRelation = 'SHIFTED_OUT';
      }
    } else if (latestShift) {
      shiftRelation = 'SHIFTED_IN';
    }
    return {
      ...r,
      shiftRelation,
      latestShift,
      classHistory: history,
    };
  });
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const cookies = parseCookies(req);
  const bearer = req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.slice(7) : '';
  const token = bearer || cookies['mva_session'];
  if (!token) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  const payload = verifyToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Session expired or invalid' });
    return;
  }
  const row = db
    .prepare(`
      SELECT u.id, u.username, u.role, u.fullName, u.email, u.phone, u.assignedClassId,
             COALESCE(u.wingId, (SELECT w2.id FROM wings w2 WHERE w2.headUserId = u.id LIMIT 1)) AS wingId,
             u.designation, u.department, u.qualification, u.address, u.joiningDate, u.notes, u.status, u.mustChangePassword,
             CASE WHEN c.id IS NOT NULL THEN (c.name || ' - ' || c.section) ELSE NULL END AS assignedClassName,
             w.name AS wingName,
             w.gradeRangeLabel AS wingGradeRange
      FROM users u
      LEFT JOIN classes c ON c.id = u.assignedClassId
      LEFT JOIN wings w ON w.id = COALESCE(u.wingId, (SELECT w2.id FROM wings w2 WHERE w2.headUserId = u.id LIMIT 1))
      WHERE u.id = ?
    `)
    .get(payload.userId) as (Omit<NonNullable<AuthedRequest['user']>, 'mustChangePassword'> & { mustChangePassword: number }) | undefined;
  if (!row || row.status !== 'ACTIVE' || (row.role as string) === 'PARENT') {
    res.status(403).json({ error: 'Account is disabled or unavailable' });
    return;
  }
  req.user = {
    ...row,
    mustChangePassword: Boolean(row.mustChangePassword),
  };
  next();
}

function requireRoles(...roles: PortalUserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) {
      res.status(403).json({ error: 'Insufficient portal permissions' });
      return;
    }
    next();
  };
}

// ---------- Public School Settings ----------
app.get('/api/school/settings', (_req, res) => {
  const settings = db.prepare('SELECT * FROM school_settings WHERE id = 1').get() as Record<string, unknown> | undefined;
  const totalStudents = (db.prepare('SELECT COUNT(*) as cnt FROM students').get() as { cnt: number }).cnt;
  const totalClasses = (db.prepare('SELECT COUNT(*) as cnt FROM classes').get() as { cnt: number }).cnt;
  res.json({ ...(settings || {}), totalStudents, totalClasses });
});

// ---------- Auth Routes ----------
app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body as { username?: string; password?: string };
  if (!username || !password) {
    res.status(400).json({ error: 'Please enter both your School ID / Username and password.' });
    return;
  }
  const cleanUser = username.trim().replace(/\s+/g, ' ');
  if (cleanUser.includes('@')) {
    res.status(400).json({
      error: 'Email login is disabled. Please sign in with your Admission Number (for students) or assigned Staff/Teacher ID.',
    });
    return;
  }

  const rateKey = `login:${req.ip || 'unknown'}:${cleanUser.toUpperCase()}`;
  if (isRateLimited(rateKey)) {
    res.status(429).json({ error: 'Too many sign-in attempts. Please wait a few minutes and try again.' });
    return;
  }

  const user = db
    .prepare('SELECT id, username, role, passwordHash, status FROM users WHERE UPPER(TRIM(username)) = UPPER(?)')
    .get(cleanUser) as
    | {
        id: number;
        username: string;
        role: PortalUserRole;
        passwordHash: string;
        status: string;
      }
    | undefined;

  if (!user || (user.role as string) === 'PARENT') {
    recordFailedAttempt(rateKey);
    res.status(401).json({
      error:
        user && (user.role as string) === 'PARENT'
          ? 'Separate Parent logins have been removed. Parents can sign in using their child’s Admission Number.'
          : 'Invalid Admission Number / School ID or password. Check your issued credentials and try again.',
    });
    return;
  }
  if (user.status !== 'ACTIVE') {
    recordFailedAttempt(rateKey);
    res.status(403).json({ error: 'This portal account has been disabled by School Administration.' });
    return;
  }

  if (!user.passwordHash || user.passwordHash === 'UNASSIGNED') {
    recordFailedAttempt(rateKey);
    res.status(401).json({
      error: 'No password has been assigned to this account yet. Please ask the School Administrator to set your password in the Admin Panel.',
    });
    return;
  }

  let passwordMatched = verifyPassword(password, user.passwordHash);
  if (!passwordMatched && user.role === 'STUDENT') {
    const stuCls = db
      .prepare(
        `SELECT c.name AS className, c.section AS section
         FROM students s
         JOIN classes c ON c.id = s.classId
         WHERE UPPER(s.schoolId) = UPPER(?)
         LIMIT 1`
      )
      .get(user.username) as { className: string; section: string } | undefined;
    if (stuCls?.section && verifyPassword(stuCls.section, user.passwordHash)) {
      const submittedNorm = password.trim().toUpperCase().replace(/\s+/g, ' ');
      const secUpper = stuCls.section.trim().toUpperCase().replace(/\s+/g, ' ');
      const gradeDigits = stuCls.className.replace(/\D+/g, '');
      const streamPart = stuCls.className.replace(/^Class\s+\d+\s*/i, '').trim().toUpperCase();
      const allowedAliases = new Set([
        secUpper,
        `${gradeDigits}-${secUpper}`,
        `${gradeDigits} - ${secUpper}`,
        `${gradeDigits} ${secUpper}`,
        `${gradeDigits}TH-${secUpper}`,
        `${gradeDigits}TH ${secUpper}`,
        `${gradeDigits}TH - ${secUpper}`,
        `CLASS ${gradeDigits} - ${secUpper}`,
        `${stuCls.className.toUpperCase()} - ${secUpper}`,
      ]);
      if (streamPart) {
        allowedAliases.add(`${gradeDigits}TH ${streamPart} - ${secUpper}`);
        allowedAliases.add(`${streamPart} - ${secUpper}`);
      }
      if (allowedAliases.has(submittedNorm)) {
        passwordMatched = true;
      }
    }
  }

  if (!passwordMatched) {
    recordFailedAttempt(rateKey);
    res.status(401).json({ error: 'Invalid School ID or password.' });
    return;
  }

  clearRateLimit(rateKey);

  const token = signToken({
    userId: user.id,
    username: user.username,
    role: user.role,
    exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
  });

  res.setHeader('Set-Cookie', buildSessionCookie(req, token, 7 * 24 * 3600));
  logAudit(user.username, user.role, 'PORTAL_SIGN_IN', user.username, 'Signed into portal session');
  res.json({ token, user: buildUserResponse(user.id) });
});

app.post('/api/auth/logout', (req, res) => {
  res.setHeader('Set-Cookie', buildSessionCookie(req, '', 0));
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  res.json({ user: buildUserResponse(req.user!.id) });
});

app.post('/api/auth/forgot-password', (req, res) => {
  const { username, note } = req.body as { username?: string; note?: string };
  if (!username?.trim()) {
    res.status(400).json({ error: 'Enter your Username or School ID.' });
    return;
  }
  const rateKey = `forgot:${req.ip || 'unknown'}`;
  if (isRateLimited(rateKey)) {
    res.status(429).json({ error: 'Too many password reset requests. Please try again shortly.' });
    return;
  }
  recordFailedAttempt(rateKey);
  logAudit(username.trim(), 'GUEST', 'PASSWORD_RESET_REQUEST', username.trim(), note || 'Password reset ticket logged');
  res.json({
    ok: true,
    message: `Password reset request recorded for ${username.trim()}. Please contact the MVA Admin Office (+91 93025 11111) or your class teacher for temporary credential verification.`,
  });
});

app.post('/api/auth/change-password', requireAuth, (req: AuthedRequest, res) => {
  const { currentPassword, newPassword } = req.body as { currentPassword?: string; newPassword?: string };
  if (!currentPassword || !newPassword || newPassword.trim().length < 6) {
    res.status(400).json({ error: 'New password must be at least 6 characters long.' });
    return;
  }
  const row = db.prepare('SELECT passwordHash FROM users WHERE id = ?').get(req.user!.id) as { passwordHash: string };
  if (!verifyPassword(currentPassword, row.passwordHash)) {
    res.status(400).json({ error: 'Current password is incorrect.' });
    return;
  }
  db.prepare('UPDATE users SET passwordHash = ?, mustChangePassword = 0 WHERE id = ?').run(
    hashPassword(newPassword.trim()),
    req.user!.id
  );
  logAudit(req.user!.username, req.user!.role, 'PASSWORD_UPDATED', req.user!.username, 'User updated account password');
  res.json({ ok: true, user: buildUserResponse(req.user!.id) });
});

// ---------- Admin Overview, Backup & Settings ----------
app.get('/api/admin/overview', requireAuth, requireRoles('ADMIN'), (_req, res) => {
  const totalStudents = (db.prepare('SELECT COUNT(*) as c FROM students').get() as { c: number }).c;
  const totalTeachers = (db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'TEACHER'").get() as { c: number }).c;
  const totalEnrollmentStaff = (db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'ENROLLMENT_STAFF'").get() as { c: number }).c;
  const totalFeeStaff = (db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'FEE_STAFF'").get() as { c: number }).c;
  const totalClasses = (db.prepare('SELECT COUNT(*) as c FROM classes').get() as { c: number }).c;
  const feeSummary = db
    .prepare(`
      SELECT
        SUM(CASE WHEN status = 'Paid' THEN amount ELSE 0 END) AS collected,
        SUM(CASE WHEN status != 'Paid' THEN amount ELSE 0 END) AS pending,
        SUM(CASE WHEN status = 'Pending Verification' THEN 1 ELSE 0 END) AS pendingVerifications
      FROM fees
    `)
    .get() as { collected: number; pending: number; pendingVerifications: number };

  const today = new Date().toISOString().slice(0, 10);
  const absentToday = (
    db.prepare("SELECT COUNT(*) as c FROM attendance WHERE date = ? AND status = 'Absent'").get(today) as { c: number }
  ).c;
  const lowAttendanceCount = (
    db.prepare('SELECT COUNT(*) as c FROM students WHERE attendanceRate < 75').get() as { c: number }
  ).c;
  const unassignedLogins = (
    db
      .prepare(
        "SELECT COUNT(*) as c FROM users WHERE role IN ('STUDENT', 'TEACHER', 'ENROLLMENT_STAFF', 'FEE_STAFF', 'WING_HEAD') AND (passwordHash IS NULL OR passwordHash = '' OR passwordHash = 'UNASSIGNED')"
      )
      .get() as { c: number }
  ).c;

  const totalWings = (db.prepare('SELECT COUNT(*) as c FROM wings').get() as { c: number }).c;
  const totalWingHeads = (db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'WING_HEAD'").get() as { c: number }).c;

  const classes = db
    .prepare(`
      SELECT c.id, c.name, c.section, c.roomNumber, c.classTeacherId, c.wingId,
             w.name AS wingName,
             u.fullName AS classTeacherName, u.username AS classTeacherSchoolId,
             COUNT(s.id) AS studentCount,
             ROUND(AVG(s.attendanceRate), 1) AS avgAttendance,
             ROUND(AVG(s.avgScore), 1) AS avgScore
      FROM classes c
      LEFT JOIN wings w ON w.id = c.wingId
      LEFT JOIN users u ON u.id = c.classTeacherId
      LEFT JOIN students s ON s.classId = c.id
      GROUP BY c.id
      ORDER BY c.id
    `)
    .all();

  const recentLogs = db.prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 12').all();

  res.json({
    totalStudents,
    totalTeachers,
    totalEnrollmentStaff,
    totalFeeStaff,
    totalWingHeads,
    totalWings,
    totalClasses,
    collectedFees: feeSummary?.collected || 0,
    pendingFees: feeSummary?.pending || 0,
    pendingVerifications: feeSummary?.pendingVerifications || 0,
    absentToday,
    lowAttendanceCount,
    unassignedLogins,
    classes,
    recentLogs,
  });
});

app.get('/api/admin/backup', requireAuth, requireRoles('ADMIN'), (req: AuthedRequest, res) => {
  const safeName = `mva_campus_backup_${new Date().toISOString().slice(0, 10)}_${crypto.randomBytes(4).toString('hex')}.db`;
  const tmpRoot = path.resolve(os.tmpdir());
  const tmpFile = path.resolve(tmpRoot, safeName);
  if (!tmpFile.startsWith(tmpRoot + path.sep)) {
    res.status(400).json({ error: 'Invalid backup destination' });
    return;
  }
  try {
    db.prepare('VACUUM INTO ?').run(tmpFile);
    logAudit(req.user!.username, req.user!.role, 'DATABASE_BACKUP', safeName, 'Exported compressed SQLite snapshot');
    res.download(tmpFile, `mva_campus_backup_${new Date().toISOString().slice(0, 10)}.db`, () => {
      try {
        if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
      } catch {
        // ignore cleanup error
      }
    });
  } catch (err: any) {
    try {
      if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    } catch {
      // ignore
    }
    res.status(500).json({ error: err?.message || 'Backup export failed.' });
  }
});

app.put('/api/admin/settings', requireAuth, requireRoles('ADMIN'), (req: AuthedRequest, res) => {
  const current = db.prepare('SELECT * FROM school_settings WHERE id = 1').get() as Record<string, any>;
  // Merge over the stored row so a partial payload updates only the fields it
  // sends instead of binding undefined values (which used to throw a 500).
  const s = { ...current, ...(req.body || {}) };
  db.prepare(`
    UPDATE school_settings SET
      schoolName = ?, currentAcademicYear = ?, tagline = ?, schoolEmail = ?, schoolPhone = ?,
      address = ?, primaryColor = ?, accentColor = ?, merchantUpiId = ?, merchantPayeeName = ?,
      bankAccountSummary = ?, cbseAffiliationNo = ?, schoolCode = ?, principalName = ?, motto = ?, establishedYear = ?
    WHERE id = 1
  `).run(
    s.schoolName,
    s.currentAcademicYear,
    s.tagline,
    s.schoolEmail,
    s.schoolPhone,
    s.address,
    s.primaryColor,
    s.accentColor,
    s.merchantUpiId,
    s.merchantPayeeName,
    s.bankAccountSummary,
    s.cbseAffiliationNo || '1030178',
    s.schoolCode || '50156',
    s.principalName || 'Mr. Jasvir Singh Parmar (M.A., B.Ed.)',
    s.motto || 'Beyond the Curriculum. Expanding Horizons. Outshine.',
    s.establishedYear || '2002'
  );
  logAudit(req.user!.username, req.user!.role, 'BRANDING_UPDATED', 'School Settings', 'Updated school branding, CBSE metadata, and UPI merchant settings');
  res.json(db.prepare('SELECT * FROM school_settings WHERE id = 1').get());
});

// ---------- Admin 15,000-Student Directory (Fast Paginated & Indexed) ----------
app.get('/api/admin/students/next-id', requireAuth, requireRoles('ENROLLMENT_STAFF', 'WING_HEAD', 'ADMIN'), (req: AuthedRequest, res) => {
  const classId = Number(req.query.classId || 1);
  const cls = db.prepare('SELECT id, name, section, wingId FROM classes WHERE id = ?').get(classId) as
    | { id: number; name: string; section: string; wingId: number | null }
    | undefined;
  if (!cls) {
    res.status(404).json({ error: 'Class not found' });
    return;
  }
  if (req.user!.role === 'WING_HEAD' && cls.wingId !== req.user!.wingId) {
    res.status(403).json({ error: 'You can only generate student IDs for classes in your assigned Wing.' });
    return;
  }
  const gradeNum = parseInt(cls.name.replace(/\D+/g, ''), 10) || cls.id;
  const gradePad = String(gradeNum).padStart(2, '0');
  const maxRollRow = db.prepare('SELECT COALESCE(MAX(rollNumber), 0) AS maxRoll FROM students WHERE classId = ?').get(classId) as {
    maxRoll: number;
  };
  let nextRoll = Number(maxRollRow?.maxRoll || 0) + 1;
  let candidateId = `STU-${gradePad}${cls.section}-${String(nextRoll).padStart(3, '0')}`;
  while (
    db.prepare('SELECT 1 FROM students WHERE UPPER(schoolId) = UPPER(?)').get(candidateId) ||
    db.prepare('SELECT 1 FROM users WHERE UPPER(username) = UPPER(?)').get(candidateId)
  ) {
    nextRoll += 1;
    candidateId = `STU-${gradePad}${cls.section}-${String(nextRoll).padStart(3, '0')}`;
  }
  const maxIdRow = db.prepare('SELECT COALESCE(MAX(id), 0) AS maxId FROM students').get() as { maxId: number };
  const yearStr = new Date().getFullYear().toString();
  let admSeq = Number(maxIdRow?.maxId || 0) + 1;
  let admissionNumber = `MVA-ADM-${yearStr}-${String(admSeq).padStart(5, '0')}`;
  while (db.prepare('SELECT 1 FROM students WHERE UPPER(admissionNumber) = UPPER(?)').get(admissionNumber)) {
    admSeq += 1;
    admissionNumber = `MVA-ADM-${yearStr}-${String(admSeq).padStart(5, '0')}`;
  }
  res.json({ schoolId: candidateId, rollNumber: nextRoll, admissionNumber });
});

app.get('/api/admin/students', requireAuth, requireRoles('ADMIN', 'WING_HEAD', 'TEACHER', 'ENROLLMENT_STAFF'), (req: AuthedRequest, res) => {
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(100, Math.max(10, Number(req.query.limit || 25)));
  const offset = (page - 1) * limit;
  const search = String(req.query.search || '').trim();
  const classId = req.query.classId ? Number(req.query.classId) : null;
  const studentMode = String(req.query.studentMode || '').trim();
  const tcStatus = String(req.query.tcStatus || '').trim();
  const gender = String(req.query.gender || '').trim();
  const loginStatus = String(req.query.loginStatus || '').trim();
  const sort = String(req.query.sort || '').trim();

  const conditions: string[] = [];
  const params: Array<string | number> = [];

  if (req.user!.role === 'TEACHER' && req.user!.assignedClassId) {
    const cid = req.user!.assignedClassId;
    conditions.push('(s.classId = ? OR EXISTS (SELECT 1 FROM student_class_history h WHERE h.studentId = s.id AND (h.fromClassId = ? OR h.toClassId = ?)))');
    params.push(cid, cid, cid);
  } else if (req.user!.role === 'WING_HEAD') {
    conditions.push('c.wingId = ?');
    params.push(req.user!.wingId ?? -1);
    if (classId) {
      conditions.push('s.classId = ?');
      params.push(classId);
    }
  } else if (classId) {
    conditions.push('s.classId = ?');
    params.push(classId);
  }
  if (studentMode) {
    conditions.push('s.studentMode = ?');
    params.push(studentMode);
  }
  if (tcStatus) {
    conditions.push('s.tcStatus = ?');
    params.push(tcStatus);
  }
  if (gender) {
    conditions.push('s.gender = ?');
    params.push(gender);
  }
  if (loginStatus === 'assigned') {
    conditions.push("u.passwordHash IS NOT NULL AND u.passwordHash != '' AND u.passwordHash != 'UNASSIGNED' AND u.status = 'ACTIVE'");
  } else if (loginStatus === 'unassigned') {
    conditions.push("(u.id IS NULL OR u.passwordHash IS NULL OR u.passwordHash = '' OR u.passwordHash = 'UNASSIGNED')");
  } else if (loginStatus === 'disabled') {
    conditions.push("u.status = 'DISABLED'");
  }
  if (search) {
    conditions.push(
      '(s.schoolId LIKE ? OR s.admissionNumber LIKE ? OR s.fullName LIKE ? OR s.fatherName LIKE ? OR s.guardianPhone LIKE ? OR s.tcNumber LIKE ? OR s.penNumber LIKE ? OR s.samagraId LIKE ? OR s.city LIKE ? OR s.pinCode LIKE ?)'
    );
    const like = `%${search}%`;
    params.push(like, like, like, like, like, like, like, like, like, like);
  }

  const joinSql = `
    FROM students s
    JOIN classes c ON c.id = s.classId
    LEFT JOIN users u ON UPPER(u.username) = UPPER(s.schoolId) AND u.role = 'STUDENT'
  `;
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const orderBy = sort === 'newest' ? 'ORDER BY s.id DESC' : 'ORDER BY s.id ASC';

  const needsClassJoinForCount = req.user!.role === 'WING_HEAD';
  const countFrom = loginStatus
    ? `FROM students s ${needsClassJoinForCount ? 'JOIN classes c ON c.id = s.classId ' : ''}LEFT JOIN users u ON UPPER(u.username) = UPPER(s.schoolId) AND u.role = 'STUDENT'`
    : needsClassJoinForCount
    ? `FROM students s JOIN classes c ON c.id = s.classId`
    : `FROM students s`;
  const totalRow = db.prepare(`SELECT COUNT(*) as cnt ${countFrom} ${where}`).get(...params) as { cnt: number };
  const rows = db
    .prepare(`
      SELECT s.*, (c.name || ' - ' || c.section) AS className,
             CASE WHEN u.passwordHash IS NOT NULL AND u.passwordHash != '' AND u.passwordHash != 'UNASSIGNED' THEN 1 ELSE 0 END AS hasPortalPassword,
             COALESCE(u.status, 'NONE') AS portalAccountStatus,
             COALESCE(u.mustChangePassword, 0) AS mustChangePassword
      ${joinSql}
      ${where}
      ${orderBy}
      LIMIT ? OFFSET ?
    `)
    .all(...params, limit, offset);

  const totalStudentsCount = (db.prepare('SELECT COUNT(*) as cnt FROM students').get() as { cnt: number }).cnt;
  const userStatsRow = db
    .prepare(`
      SELECT
        SUM(CASE WHEN passwordHash IS NOT NULL AND passwordHash != '' AND passwordHash != 'UNASSIGNED' AND status = 'ACTIVE' THEN 1 ELSE 0 END) AS activeLogins,
        SUM(CASE WHEN status = 'DISABLED' THEN 1 ELSE 0 END) AS disabledLogins
      FROM users
      WHERE role = 'STUDENT'
    `)
    .get() as { activeLogins: number | null; disabledLogins: number | null };

  const activeLogins = userStatsRow?.activeLogins || 0;
  const disabledLogins = userStatsRow?.disabledLogins || 0;
  const pendingPasswords = Math.max(0, totalStudentsCount - activeLogins - disabledLogins);

  const annotatedRows = annotateStudentsWithShift(
    rows as any[],
    req.user!.role === 'TEACHER' ? req.user!.assignedClassId : classId
  );

  res.json({
    students: annotatedRows.map((r: any) => ({
      ...r,
      portalEnabled: Boolean(r.portalEnabled),
      hasPortalPassword: Boolean(r.hasPortalPassword),
      mustChangePassword: Boolean(r.mustChangePassword),
      portalAccountStatus: r.portalAccountStatus || 'NONE',
    })),
    total: totalRow.cnt,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(totalRow.cnt / limit)),
    loginStats: {
      totalStudents: totalStudentsCount,
      activeLogins,
      pendingPasswords,
      disabledLogins,
    },
  });
});

function csvEscape(val: unknown): string {
  let str = String(val ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  row.push(field.trim());
  if (row.some((c) => c.length > 0)) rows.push(row);
  return rows;
}

function maskAadhaarValue(raw: unknown): string {
  const str = String(raw || '').trim();
  if (!str) return '';
  const digits = str.replace(/\D/g, '');
  if (digits.length >= 4) {
    return `XXXX-XXXX-${digits.slice(-4)}`;
  }
  return str.slice(0, 20);
}

app.get('/api/admin/students/export', requireAuth, requireRoles('ADMIN', 'WING_HEAD', 'TEACHER', 'ENROLLMENT_STAFF'), (req: AuthedRequest, res) => {
  const search = String(req.query.search || '').trim();
  const classId = req.query.classId ? Number(req.query.classId) : null;
  const studentMode = String(req.query.studentMode || '').trim();
  const tcStatus = String(req.query.tcStatus || '').trim();
  const gender = String(req.query.gender || '').trim();
  const loginStatus = String(req.query.loginStatus || '').trim();

  const conditions: string[] = [];
  const params: Array<string | number> = [];

  if (req.user!.role === 'TEACHER' && req.user!.assignedClassId) {
    const cid = req.user!.assignedClassId;
    conditions.push('(s.classId = ? OR EXISTS (SELECT 1 FROM student_class_history h WHERE h.studentId = s.id AND (h.fromClassId = ? OR h.toClassId = ?)))');
    params.push(cid, cid, cid);
  } else if (req.user!.role === 'WING_HEAD') {
    conditions.push('c.wingId = ?');
    params.push(req.user!.wingId ?? -1);
    if (classId) {
      conditions.push('s.classId = ?');
      params.push(classId);
    }
  } else if (classId) {
    conditions.push('s.classId = ?');
    params.push(classId);
  }
  if (studentMode) {
    conditions.push('s.studentMode = ?');
    params.push(studentMode);
  }
  if (tcStatus) {
    conditions.push('s.tcStatus = ?');
    params.push(tcStatus);
  }
  if (gender) {
    conditions.push('s.gender = ?');
    params.push(gender);
  }
  if (loginStatus === 'assigned') {
    conditions.push("u.passwordHash IS NOT NULL AND u.passwordHash != '' AND u.passwordHash != 'UNASSIGNED' AND u.status = 'ACTIVE'");
  } else if (loginStatus === 'unassigned') {
    conditions.push("(u.id IS NULL OR u.passwordHash IS NULL OR u.passwordHash = '' OR u.passwordHash = 'UNASSIGNED')");
  } else if (loginStatus === 'disabled') {
    conditions.push("u.status = 'DISABLED'");
  }
  if (search) {
    conditions.push(
      '(s.schoolId LIKE ? OR s.admissionNumber LIKE ? OR s.fullName LIKE ? OR s.fatherName LIKE ? OR s.guardianPhone LIKE ? OR s.tcNumber LIKE ? OR s.penNumber LIKE ? OR s.samagraId LIKE ? OR s.city LIKE ? OR s.pinCode LIKE ?)'
    );
    const like = `%${search}%`;
    params.push(like, like, like, like, like, like, like, like, like, like);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = db
    .prepare(`
      SELECT s.schoolId, s.admissionNumber, s.academicSession, s.fullName, (c.name || ' - ' || c.section) AS className,
             s.rollNumber, s.gender, s.dob, s.birthPlace, s.bloodGroup, s.category, s.religion, s.motherTongue,
             s.stream, s.secondLanguage, s.admissionType, s.admissionDate,
             s.apaarId, s.penNumber, s.samagraId, s.aadhaarMasked, s.boardRegistrationNo,
             s.tcNumber, s.tcIssueDate, s.tcStatus, s.previousSchool, s.previousSchoolBoard, s.previousClassPassed,
             s.fatherName, s.fatherOccupation, s.fatherPhone, s.motherName, s.motherOccupation, s.motherPhone,
             s.guardianPhone, s.alternatePhone, s.emergencyContact, s.guardianEmail,
             s.address, s.city, s.district, s.state, s.pinCode, s.permanentAddress,
             s.studentMode, s.hostelName, s.transportRoute, s.ewsScholarship, s.medicalNotes, s.allergies,
             s.documentsVerified, s.attendanceRate, s.avgScore,
             CASE WHEN u.status = 'DISABLED' THEN 'Disabled'
                  WHEN u.passwordHash IS NOT NULL AND u.passwordHash != '' AND u.passwordHash != 'UNASSIGNED' THEN 'Password Set'
                  ELSE 'Pending Password' END AS loginState
      FROM students s
      JOIN classes c ON c.id = s.classId
      LEFT JOIN users u ON UPPER(u.username) = UPPER(s.schoolId) AND u.role = 'STUDENT'
      ${where}
      ORDER BY s.classId ASC, s.rollNumber ASC
    `)
    .all(...params) as Array<Record<string, unknown>>;

  const headers = [
    'School ID', 'Admission Number', 'Session', 'Full Name', 'Class', 'Roll Number', 'Gender', 'DOB', 'Birth Place',
    'Blood Group', 'Category', 'Religion', 'Mother Tongue', 'Stream', 'Second Language', 'Admission Type', 'Admission Date',
    'APAAR ID', 'UDISE PEN', 'Samagra ID', 'Aadhaar (Masked)', 'CBSE Reg No',
    'TC Number', 'TC Issue Date', 'TC Status', 'Previous School', 'Previous Board', 'Last Class Passed',
    'Father Name', 'Father Occupation', 'Father Phone', 'Mother Name', 'Mother Occupation', 'Mother Phone',
    'Guardian Phone', 'Alternate Phone', 'Emergency Contact', 'Guardian Email',
    'Present Address', 'City', 'District', 'State', 'PIN Code', 'Permanent Address',
    'Student Mode', 'Hostel Name', 'Transport Route', 'Scholarship / EWS', 'Medical Notes', 'Allergies',
    'Documents Verified', 'Attendance %', 'Avg Score %', 'Portal Login Status',
  ];
  const lines = [headers.map(csvEscape).join(',')];
  for (const r of rows) {
    lines.push(
      [
        r.schoolId, r.admissionNumber, r.academicSession, r.fullName, r.className, r.rollNumber, r.gender, r.dob, r.birthPlace,
        r.bloodGroup, r.category, r.religion, r.motherTongue, r.stream, r.secondLanguage, r.admissionType, r.admissionDate,
        r.apaarId, r.penNumber, r.samagraId, r.aadhaarMasked, r.boardRegistrationNo,
        r.tcNumber, r.tcIssueDate, r.tcStatus, r.previousSchool, r.previousSchoolBoard, r.previousClassPassed,
        r.fatherName, r.fatherOccupation, r.fatherPhone, r.motherName, r.motherOccupation, r.motherPhone,
        r.guardianPhone, r.alternatePhone, r.emergencyContact, r.guardianEmail,
        r.address, r.city, r.district, r.state, r.pinCode, r.permanentAddress,
        r.studentMode, r.hostelName, r.transportRoute, r.ewsScholarship, r.medicalNotes, r.allergies,
        r.documentsVerified, r.attendanceRate, r.avgScore, r.loginState,
      ]
        .map(csvEscape)
        .join(',')
    );
  }

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="mva_students_export.csv"');
  res.send(lines.join('\r\n'));
});

app.post('/api/admin/students/bulk-csv', requireAuth, requireRoles('ENROLLMENT_STAFF', 'WING_HEAD', 'ADMIN'), (req: AuthedRequest, res) => {
  const { csvText, defaultClassId } = req.body as { csvText?: string; defaultClassId?: number };
  if (!csvText || !csvText.trim()) {
    res.status(400).json({ error: 'Paste or upload CSV rows first.' });
    return;
  }
  const parsed = parseCsvRows(csvText);
  if (parsed.length < 2) {
    res.status(400).json({ error: 'CSV must include a header row and at least one student row.' });
    return;
  }

  const headerMap = parsed[0].map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
  const colIdx = (aliases: string[]) => headerMap.findIndex((h) => aliases.includes(h));
  const iName = colIdx(['fullname', 'name', 'studentname']);
  const iId = colIdx(['schoolid', 'studentid', 'id']);
  const iAdmNo = colIdx(['admissionnumber', 'admissionno', 'admno']);
  const iClass = colIdx(['class', 'classname', 'classsection', 'classid']);
  const iRoll = colIdx(['roll', 'rollnumber', 'rollno']);
  const iFather = colIdx(['fathername', 'father', 'guardian', 'guardianname']);
  const iMother = colIdx(['mothername', 'mother']);
  const iPhone = colIdx(['guardianphone', 'phone', 'mobile', 'contact']);
  const iGender = colIdx(['gender']);
  const iDob = colIdx(['dob', 'dateofbirth']);
  const iBlood = colIdx(['bloodgroup', 'blood']);
  const iCategory = colIdx(['category', 'caste']);
  const iTcNo = colIdx(['tcnumber', 'tcno', 'tc']);
  const iTcDate = colIdx(['tcissuedate', 'tcdate']);
  const iTcStatus = colIdx(['tcstatus']);
  const iPrevSchool = colIdx(['previousschool', 'prevschool']);
  const iPrevBoard = colIdx(['previousschoolboard', 'previousboard', 'board']);
  const iAddress = colIdx(['address', 'presentaddress']);
  const iCity = colIdx(['city', 'town']);
  const iState = colIdx(['state']);
  const iPin = colIdx(['pincode', 'pin', 'zip']);
  const iPermAddr = colIdx(['permanentaddress']);
  const iMode = colIdx(['studentmode', 'mode', 'boardingmode']);
  const iApaar = colIdx(['apaarid', 'apaar']);
  const iPen = colIdx(['pennumber', 'pen', 'udisepen']);
  const iSamagra = colIdx(['samagraid', 'samagra']);
  const iPortalPass = colIdx(['portalpassword', 'password', 'loginpassword']);

  if (iName < 0) {
    res.status(400).json({ error: 'CSV header must contain a Full Name (or Name) column.' });
    return;
  }

  const allClasses = (
    req.user!.role === 'WING_HEAD'
      ? db.prepare('SELECT id, name, section, wingId FROM classes WHERE wingId = ?').all(req.user!.wingId ?? -1)
      : db.prepare('SELECT id, name, section, wingId FROM classes').all()
  ) as Array<{
    id: number;
    name: string;
    section: string;
    wingId: number | null;
  }>;
  if (allClasses.length === 0) {
    res.status(400).json({ error: 'No classes are available for CSV import in your scope.' });
    return;
  }
  const fallbackClassId =
    allClasses.find((c) => c.id === Number(defaultClassId))?.id || allClasses[0]?.id || 1;

  const resolveClassId = (rawClass: string | undefined): number => {
    if (!rawClass) return fallbackClassId;
    const trimmed = rawClass.trim();
    if (/^\d+$/.test(trimmed)) {
      const byId = allClasses.find((c) => c.id === Number(trimmed));
      if (byId) return byId.id;
    }
    const norm = trimmed.toLowerCase().replace(/\b(\d{1,2})(?:th|st|nd|rd)\b/g, '$1').replace(/[\s-]+/g, '');
    const match = allClasses.find((c) => {
      const cFull = `${c.name}${c.section}`.toLowerCase().replace(/[\s-]+/g, '');
      const cShort = `${c.name.replace(/^Class\s+/i, '')}${c.section}`.toLowerCase().replace(/[\s-]+/g, '');
      const cNumOnly = `${c.name.replace(/\D+/g, '')}${c.section}`.toLowerCase().replace(/[\s-]+/g, '');
      return cFull === norm || cShort === norm || cNumOnly === norm;
    });
    return match ? match.id : fallbackClassId;
  };

  let imported = 0;
  let skipped = 0;
  const errors: string[] = [];
  const now = new Date().toISOString();
  const yearStr = now.slice(0, 4);
  let admCounter = (db.prepare('SELECT COALESCE(MAX(id), 0) as mid FROM students').get() as { mid: number }).mid;

  db.exec('BEGIN TRANSACTION');
  try {
    for (let rIdx = 1; rIdx < parsed.length; rIdx++) {
      const cols = parsed[rIdx];
      const fullName = String(cols[iName] || '').replace(/\s+/g, ' ').trim();
      if (!fullName) {
        skipped++;
        continue;
      }
      const classId = resolveClassId(iClass >= 0 ? cols[iClass] : undefined);
      const clsObj = allClasses.find((c) => c.id === classId) || allClasses[0];
      const gradeNum = parseInt(clsObj.name.replace(/\D+/g, ''), 10) || clsObj.id;
      const gradePad = String(gradeNum).padStart(2, '0');

      let rollNumber = iRoll >= 0 && Number(cols[iRoll]) > 0 ? Number(cols[iRoll]) : 0;
      if (!rollNumber) {
        const maxRow = db.prepare('SELECT COALESCE(MAX(rollNumber), 0) as mr FROM students WHERE classId = ?').get(classId) as { mr: number };
        rollNumber = (maxRow?.mr || 0) + 1;
      }

      const rawAdm = iAdmNo >= 0 ? String(cols[iAdmNo] || '').replace(/\s+/g, ' ').trim() : '';
      let schoolId = iId >= 0 ? String(cols[iId] || '').replace(/\s+/g, ' ').trim() : rawAdm;
      if (!schoolId) {
        schoolId = `MVA-${gradePad}-${String(rollNumber).padStart(4, '0')}`;
        while (
          db.prepare('SELECT 1 FROM students WHERE UPPER(schoolId) = UPPER(?)').get(schoolId) ||
          db.prepare('SELECT 1 FROM users WHERE UPPER(username) = UPPER(?)').get(schoolId)
        ) {
          rollNumber += 1;
          schoolId = `MVA-${gradePad}-${String(rollNumber).padStart(4, '0')}`;
        }
      }

      if (!/^[A-Za-z0-9][A-Za-z0-9 _/-]{2,39}$/.test(schoolId)) {
        errors.push(`Row ${rIdx + 1}: Invalid Admission No / School ID "${schoolId}"`);
        skipped++;
        continue;
      }

      const dup =
        db.prepare('SELECT 1 FROM students WHERE UPPER(schoolId) = UPPER(?)').get(schoolId) ||
        db.prepare('SELECT 1 FROM users WHERE UPPER(username) = UPPER(?)').get(schoolId);
      if (dup) {
        errors.push(`Row ${rIdx + 1}: "${schoolId}" already exists`);
        skipped++;
        continue;
      }

      admCounter += 1;
      const admissionNumber = rawAdm || schoolId || `MVA-ADM-${yearStr}-${String(admCounter).padStart(5, '0')}`;
      const phone = iPhone >= 0 && cols[iPhone] ? cols[iPhone] : '+91 98260 00000';
      const addr = (iAddress >= 0 && cols[iAddress]) || 'Burhanpur, MP';
      const city = (iCity >= 0 && cols[iCity]) || 'Burhanpur';
      const state = (iState >= 0 && cols[iState]) || 'Madhya Pradesh';
      const pinCode = (iPin >= 0 && cols[iPin]) || '450331';
      const permAddr = (iPermAddr >= 0 && cols[iPermAddr]) || `${addr}, ${city}, ${state} - ${pinCode}`;
      const tcNo = iTcNo >= 0 && cols[iTcNo] ? cols[iTcNo] : '';
      const prevSchool = iPrevSchool >= 0 && cols[iPrevSchool] ? cols[iPrevSchool] : '';
      const tcStatus = (iTcStatus >= 0 && cols[iTcStatus]) || (tcNo ? 'Submitted & Verified' : 'Not Applicable');

      db.prepare(`
        INSERT INTO students (
          schoolId, admissionNumber, academicSession, fullName, classId, rollNumber, dob, birthPlace,
          admissionDate, gender, bloodGroup, category, admissionType,
          apaarId, penNumber, samagraId,
          fatherName, fatherPhone, motherName, guardianPhone, emergencyContact, guardianEmail,
          previousSchool, previousSchoolBoard, tcNumber, tcIssueDate, tcStatus,
          address, city, district, state, pinCode, permanentAddress,
          studentMode, medicalNotes, portalEnabled, attendanceRate, avgScore, status
        ) VALUES (
          ?, ?, '2026-2027', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
          ?, ?, ?,
          ?, ?, ?, ?, ?, '',
          ?, ?, ?, ?, ?,
          ?, ?, ?, ?, ?, ?,
          ?, 'No known medical restrictions', 1, 96.0, 88.0, 'ACTIVE'
        )
      `).run(
        schoolId,
        admissionNumber,
        fullName,
        classId,
        rollNumber,
        (iDob >= 0 && cols[iDob]) || '2011-05-15',
        `${city}, ${state}`,
        now.slice(0, 10),
        (iGender >= 0 && cols[iGender]) || 'Male',
        (iBlood >= 0 && cols[iBlood]) || 'O+',
        (iCategory >= 0 && cols[iCategory]) || 'General',
        prevSchool || tcNo ? 'Transfer / Migration' : 'Regular Admission',
        iApaar >= 0 && cols[iApaar] ? cols[iApaar] : '',
        iPen >= 0 && cols[iPen] ? cols[iPen] : '',
        iSamagra >= 0 && cols[iSamagra] ? cols[iSamagra] : '',
        (iFather >= 0 && cols[iFather]) || 'Guardian',
        phone,
        (iMother >= 0 && cols[iMother]) || 'Guardian',
        phone,
        phone,
        prevSchool,
        (iPrevBoard >= 0 && cols[iPrevBoard]) || 'CBSE',
        tcNo,
        iTcDate >= 0 && cols[iTcDate] ? cols[iTcDate] : '',
        tcStatus,
        addr,
        city,
        city,
        state,
        pinCode,
        permAddr,
        (iMode >= 0 && cols[iMode]) || 'Day Scholar'
      );

      const csvPassRaw = iPortalPass >= 0 ? String(cols[iPortalPass] || '').trim() : '';
      const effectivePass = csvPassRaw.length >= 2 ? csvPassRaw : clsObj.section;
      const csvPassHash = effectivePass.length >= 2 ? hashPassword(effectivePass) : 'UNASSIGNED';

      db.prepare(`
        INSERT INTO users (username, role, fullName, email, phone, passwordHash, assignedClassId, status, mustChangePassword, createdAt)
        VALUES (?, 'STUDENT', ?, '', ?, ?, ?, 'ACTIVE', 0, ?)
      `).run(schoolId, fullName, phone, csvPassHash, classId, now);

      imported++;
    }
    db.exec('COMMIT');
  } catch (err: any) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    res.status(400).json({ error: err?.message || 'Bulk CSV import failed.' });
    return;
  }

  logAudit(req.user!.username, req.user!.role, 'BULK_STUDENT_IMPORT', `${imported} students`, `Imported ${imported} students via CSV (${skipped} skipped)`);
  res.json({ ok: true, imported, skipped, errors: errors.slice(0, 15) });
});

app.post('/api/admin/students', requireAuth, requireRoles('ENROLLMENT_STAFF', 'WING_HEAD', 'ADMIN'), (req: AuthedRequest, res) => {
  const b = req.body;
  const cleanSchoolId = String(b.schoolId || '').replace(/\s+/g, ' ').trim();
  const cleanFullName = String(b.fullName || '').replace(/\s+/g, ' ').trim();
  const classIdNum = Number(b.classId);
  const rollNum = Number(b.rollNumber);

  if (!cleanFullName || !cleanSchoolId || !classIdNum || !rollNum || rollNum < 1) {
    res.status(400).json({ error: 'Full Name, Admission No / School ID, Class, and Roll Number are required.' });
    return;
  }
  if (!/^[A-Za-z0-9][A-Za-z0-9 _/-]{2,39}$/.test(cleanSchoolId)) {
    res.status(400).json({ error: 'Admission No / School ID must be 3–40 characters (letters, numbers, spaces, slashes, hyphens, or underscores).' });
    return;
  }
  const classExists = db.prepare('SELECT id, wingId FROM classes WHERE id = ?').get(classIdNum) as
    | { id: number; wingId: number | null }
    | undefined;
  if (!classExists) {
    res.status(400).json({ error: 'Selected class does not exist.' });
    return;
  }
  if (req.user!.role === 'WING_HEAD' && classExists.wingId !== req.user!.wingId) {
    res.status(403).json({ error: 'Wing Heads can only enroll students into classes inside their assigned Wing.' });
    return;
  }

  const canAssignStudentCreds =
    req.user!.role === 'ENROLLMENT_STAFF' || req.user!.role === 'ADMIN' || req.user!.role === 'WING_HEAD';
  const rawPortalPass = canAssignStudentCreds ? String(b.portalPassword || '').trim() : '';
  if (rawPortalPass.length > 0 && rawPortalPass.length < 3) {
    res.status(400).json({ error: 'Student login password must be at least 3 characters long.' });
    return;
  }
  const requestedStatus = canAssignStudentCreds && b.portalAccountStatus === 'DISABLED' ? 'DISABLED' : 'ACTIVE';
  const createPortalAccount = b.createPortalAccount !== false;
  const requirePwdChange = canAssignStudentCreds && Boolean(b.requirePasswordChange) ? 1 : 0;

  const existingStudent = db.prepare('SELECT id FROM students WHERE UPPER(schoolId) = UPPER(?)').get(cleanSchoolId);
  const existingUser = db.prepare('SELECT id FROM users WHERE UPPER(username) = UPPER(?)').get(cleanSchoolId);
  if (existingStudent || existingUser) {
    res.status(409).json({ error: `School ID "${cleanSchoolId}" is already registered in the directory.` });
    return;
  }

  try {
    db.exec('BEGIN TRANSACTION');
    const maxIdRow = db.prepare('SELECT COALESCE(MAX(id), 0) AS maxId FROM students').get() as { maxId: number };
    const defaultAdmNo = `MVA-ADM-${new Date().getFullYear()}-${String((maxIdRow?.maxId || 0) + 1).padStart(5, '0')}`;
    const cleanAdmNo = String(b.admissionNumber || defaultAdmNo).trim();
    const cleanPresentAddr = String(b.address || 'Burhanpur, MP').trim();
    const cleanCity = String(b.city || 'Burhanpur').trim();
    const cleanDistrict = String(b.district || cleanCity || 'Burhanpur').trim();
    const cleanState = String(b.state || 'Madhya Pradesh').trim();
    const cleanPin = String(b.pinCode || '450331').trim();
    const cleanPermAddr = String(b.permanentAddress || `${cleanPresentAddr}, ${cleanCity}, ${cleanState} - ${cleanPin}`).trim();
    const cleanStudentMode = String(b.studentMode || 'Day Scholar').trim();
    const cleanHostel = cleanStudentMode === 'Hostel Boarder' ? String(b.hostelName || 'Vision Paradise Hostel').trim() : 'None (Day Scholar)';
    const cleanTransport = cleanStudentMode === 'Hostel Boarder' ? 'Campus Hostel Resident' : String(b.transportRoute || 'Self / Parent Drop').trim();
    const cleanTcNo = String(b.tcNumber || '').trim();
    const cleanPrevSchool = String(b.previousSchool || '').trim();
    const cleanTcStatus = String(b.tcStatus || (cleanTcNo ? 'Submitted & Verified' : cleanPrevSchool ? 'Pending Submission' : 'Not Applicable')).trim();

    const info = db
      .prepare(`
        INSERT INTO students (
          schoolId, admissionNumber, academicSession, fullName, classId, rollNumber, dob, birthPlace,
          admissionDate, gender, bloodGroup, nationality, religion, category, motherTongue, stream,
          secondLanguage, admissionType, aadhaarMasked, apaarId, penNumber, samagraId, boardRegistrationNo,
          fatherName, fatherOccupation, fatherQualification, fatherPhone,
          motherName, motherOccupation, motherQualification, motherPhone,
          guardianPhone, alternatePhone, emergencyContact, guardianEmail, annualFamilyIncome,
          previousSchool, previousSchoolBoard, previousSchoolUdise, previousClassPassed, tcNumber, tcIssueDate, tcStatus,
          address, city, district, state, pinCode, permanentAddress,
          studentMode, hostelName, transportRoute, ewsScholarship, medicalNotes, allergies, heightCm, weightKg, documentsVerified,
          portalEnabled, attendanceRate, avgScore, status
        ) VALUES (
          ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
          ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
          ?, ?, ?, ?, ?, ?, ?,
          ?, ?, ?, ?, ?, ?,
          ?, ?, ?, ?, ?, ?, ?, ?, ?,
          ?, 96.0, 88.0, 'ACTIVE'
        )
      `)
      .run(
        cleanSchoolId,
        cleanAdmNo,
        String(b.academicSession || '2026-2027').trim(),
        cleanFullName,
        classIdNum,
        rollNum,
        b.dob || '2011-05-15',
        String(b.birthPlace || `${cleanCity}, ${cleanState}`).trim(),
        b.admissionDate || new Date().toISOString().slice(0, 10),
        b.gender || 'Male',
        b.bloodGroup || 'O+',
        String(b.nationality || 'Indian').trim(),
        String(b.religion || 'Hindu').trim(),
        String(b.category || 'General').trim(),
        String(b.motherTongue || 'Hindi').trim(),
        String(b.stream || 'General').trim(),
        String(b.secondLanguage || 'Hindi').trim(),
        String(b.admissionType || (cleanPrevSchool || cleanTcNo ? 'Transfer / Migration' : 'Regular Admission')).trim(),
        maskAadhaarValue(b.aadhaarMasked),
        String(b.apaarId || '').trim(),
        String(b.penNumber || '').trim(),
        String(b.samagraId || '').trim(),
        String(b.boardRegistrationNo || '').trim(),
        String(b.fatherName || 'Guardian').trim(),
        String(b.fatherOccupation || '').trim(),
        String(b.fatherQualification || '').trim(),
        String(b.fatherPhone || b.guardianPhone || '').trim(),
        String(b.motherName || 'Guardian').trim(),
        String(b.motherOccupation || '').trim(),
        String(b.motherQualification || '').trim(),
        String(b.motherPhone || '').trim(),
        String(b.guardianPhone || '+91 98260 00000').trim(),
        String(b.alternatePhone || '').trim(),
        String(b.emergencyContact || b.guardianPhone || '+91 98260 00000').trim(),
        String(b.guardianEmail || '').trim(),
        String(b.annualFamilyIncome || '').trim(),
        cleanPrevSchool,
        String(b.previousSchoolBoard || 'CBSE').trim(),
        String(b.previousSchoolUdise || '').trim(),
        String(b.previousClassPassed || '').trim(),
        cleanTcNo,
        String(b.tcIssueDate || '').trim(),
        cleanTcStatus,
        cleanPresentAddr,
        cleanCity,
        cleanDistrict,
        cleanState,
        cleanPin,
        cleanPermAddr,
        cleanStudentMode,
        cleanHostel,
        cleanTransport,
        String(b.ewsScholarship || 'None').trim(),
        String(b.medicalNotes || 'No known medical restrictions').trim(),
        String(b.allergies || 'None').trim(),
        String(b.heightCm || '').trim(),
        String(b.weightKg || '').trim(),
        String(b.documentsVerified || 'Birth Certificate, Aadhaar Card, Photos').trim(),
        createPortalAccount && requestedStatus === 'ACTIVE' ? 1 : 0
      );

    const newStudentId = Number(info.lastInsertRowid);
    const hasPortalPassword = canAssignStudentCreds && rawPortalPass.length >= 3;
    if (createPortalAccount) {
      const studentPassHash = hasPortalPassword ? hashPassword(rawPortalPass) : 'UNASSIGNED';
      db.prepare(`
        INSERT INTO users (username, role, fullName, email, phone, passwordHash, assignedClassId, status, mustChangePassword, createdAt)
        VALUES (?, 'STUDENT', ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        cleanSchoolId,
        cleanFullName,
        String(b.guardianEmail || '').trim(),
        String(b.guardianPhone || '').trim(),
        studentPassHash,
        classIdNum,
        requestedStatus,
        hasPortalPassword ? requirePwdChange : 0,
        new Date().toISOString()
      );
    }

    db.exec('COMMIT');
    logAudit(
      req.user!.username,
      req.user!.role,
      'STUDENT_ENROLLED',
      cleanSchoolId,
      hasPortalPassword
        ? `Enrolled ${cleanFullName} with student portal login issued by ${req.user!.role}`
        : `Enrolled ${cleanFullName} (login password pending Class Teacher or Enrollment Staff assignment)`
    );
    res.json({
      id: newStudentId,
      schoolId: cleanSchoolId,
      portalAccountCreated: createPortalAccount,
      hasPortalPassword,
      portalAccountStatus: createPortalAccount ? requestedStatus : 'NONE',
      ok: true,
    });
  } catch (err: any) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    res.status(400).json({ error: err.message || 'Could not enroll student.' });
  }
});

app.patch('/api/admin/students/:id/login-status', requireAuth, requireRoles('TEACHER', 'WING_HEAD', 'ENROLLMENT_STAFF', 'ADMIN'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const nextStatus = req.body?.status === 'DISABLED' ? 'DISABLED' : req.body?.status === 'ACTIVE' ? 'ACTIVE' : null;
  if (!nextStatus) {
    res.status(400).json({ error: 'Status must be ACTIVE or DISABLED.' });
    return;
  }
  const st = db
    .prepare('SELECT s.id, s.schoolId, s.fullName, s.classId, s.guardianEmail, s.guardianPhone, c.wingId FROM students s JOIN classes c ON c.id = s.classId WHERE s.id = ?')
    .get(id) as
    | { id: number; schoolId: string; fullName: string; classId: number; guardianEmail: string; guardianPhone: string; wingId: number | null }
    | undefined;
  if (!st) {
    res.status(404).json({ error: 'Student not found' });
    return;
  }
  if (req.user!.role === 'TEACHER' && !canAccessStudent(req.user!, st.id)) {
    res.status(403).json({ error: 'You can only manage portal logins for students in your assigned or linked class.' });
    return;
  }
  if (req.user!.role === 'WING_HEAD' && st.wingId !== req.user!.wingId) {
    res.status(403).json({ error: 'Wing Heads can only manage portal logins for students inside their assigned Wing.' });
    return;
  }
  const existingUser = db
    .prepare("SELECT id FROM users WHERE UPPER(username) = UPPER(?) AND role = 'STUDENT'")
    .get(st.schoolId) as { id: number } | undefined;
  if (existingUser) {
    db.prepare('UPDATE users SET status = ? WHERE id = ?').run(nextStatus, existingUser.id);
  } else {
    db.prepare(`
      INSERT INTO users (username, role, fullName, email, phone, passwordHash, assignedClassId, status, mustChangePassword, createdAt)
      VALUES (?, 'STUDENT', ?, ?, ?, 'UNASSIGNED', ?, ?, 0, ?)
    `).run(st.schoolId, st.fullName, st.guardianEmail || '', st.guardianPhone || '', st.classId, nextStatus, new Date().toISOString());
  }
  db.prepare('UPDATE students SET portalEnabled = ? WHERE id = ?').run(nextStatus === 'ACTIVE' ? 1 : 0, st.id);
  logAudit(req.user!.username, req.user!.role, 'STUDENT_LOGIN_STATUS', st.schoolId, `Set student portal login status to ${nextStatus}`);
  res.json({ ok: true, status: nextStatus });
});

app.post('/api/admin/students/:id/password', requireAuth, requireRoles('TEACHER', 'WING_HEAD', 'ENROLLMENT_STAFF', 'ADMIN'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const st = db
    .prepare('SELECT s.id, s.schoolId, s.fullName, s.classId, s.guardianEmail, s.guardianPhone, c.wingId FROM students s JOIN classes c ON c.id = s.classId WHERE s.id = ?')
    .get(id) as
    | { id: number; schoolId: string; fullName: string; classId: number; guardianEmail: string; guardianPhone: string; wingId: number | null }
    | undefined;
  if (!st) {
    res.status(404).json({ error: 'Student not found' });
    return;
  }
  if (req.user!.role === 'TEACHER' && !canAccessStudent(req.user!, st.id)) {
    res.status(403).json({ error: 'You can only set portal credentials for students in your assigned or linked class.' });
    return;
  }
  if (req.user!.role === 'WING_HEAD' && st.wingId !== req.user!.wingId) {
    res.status(403).json({ error: 'Wing Heads can only set portal credentials for students inside their assigned Wing.' });
    return;
  }

  const requestedUsername = req.body?.username !== undefined ? String(req.body.username || '').replace(/\s+/g, ' ').trim() : st.schoolId;
  if (!/^[A-Za-z0-9][A-Za-z0-9 _/-]{2,39}$/.test(requestedUsername)) {
    res.status(400).json({ error: 'Student login username must be 3–40 characters (letters, numbers, spaces, slashes, hyphens, or underscores).' });
    return;
  }

  const existingUser = db
    .prepare("SELECT id, passwordHash FROM users WHERE UPPER(username) = UPPER(?) AND role = 'STUDENT'")
    .get(st.schoolId) as { id: number; passwordHash: string } | undefined;

  if (requestedUsername.toUpperCase() !== st.schoolId.toUpperCase()) {
    const dupStudent = db
      .prepare('SELECT id FROM students WHERE UPPER(schoolId) = UPPER(?) AND id != ?')
      .get(requestedUsername, st.id);
    const dupUser = db
      .prepare('SELECT id FROM users WHERE UPPER(username) = UPPER(?) AND id != ?')
      .get(requestedUsername, existingUser?.id ?? -1);
    if (dupStudent || dupUser) {
      res.status(409).json({ error: `Username "${requestedUsername}" is already in use by another account.` });
      return;
    }
  }

  const newPass = String(req.body?.password || '').trim();
  const currentlyHasPassword = Boolean(
    existingUser && existingUser.passwordHash && existingUser.passwordHash !== 'UNASSIGNED'
  );
  if (newPass.length > 0 && newPass.length < 2) {
    res.status(400).json({ error: 'Password must be at least 2 characters long.' });
    return;
  }
  if (newPass.length === 0 && !currentlyHasPassword) {
    res.status(400).json({ error: 'Password must be at least 2 characters long.' });
    return;
  }
  const requirePwdChange = req.body?.requirePasswordChange ? 1 : 0;

  db.exec('BEGIN TRANSACTION');
  try {
    db.prepare('UPDATE students SET schoolId = ?, portalEnabled = 1 WHERE id = ?').run(requestedUsername, st.id);

    if (existingUser) {
      if (newPass.length >= 2) {
        db.prepare(
          "UPDATE users SET username = ?, passwordHash = ?, status = 'ACTIVE', mustChangePassword = ?, assignedClassId = ? WHERE id = ?"
        ).run(requestedUsername, hashPassword(newPass), requirePwdChange, st.classId, existingUser.id);
      } else {
        db.prepare(
          "UPDATE users SET username = ?, status = 'ACTIVE', mustChangePassword = ?, assignedClassId = ? WHERE id = ?"
        ).run(requestedUsername, requirePwdChange, st.classId, existingUser.id);
      }
    } else {
      db.prepare(`
        INSERT INTO users (username, role, fullName, email, phone, passwordHash, assignedClassId, status, mustChangePassword, createdAt)
        VALUES (?, 'STUDENT', ?, ?, ?, ?, ?, 'ACTIVE', ?, ?)
      `).run(
        requestedUsername,
        st.fullName,
        st.guardianEmail || '',
        st.guardianPhone || '',
        hashPassword(newPass),
        st.classId,
        requirePwdChange,
        new Date().toISOString()
      );
    }
    db.exec('COMMIT');
  } catch (err: any) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    res.status(400).json({ error: err?.message || 'Could not update student login credentials.' });
    return;
  }

  const usernameChanged = requestedUsername !== st.schoolId;
  logAudit(
    req.user!.username,
    req.user!.role,
    'STUDENT_PASSWORD_ASSIGNED',
    requestedUsername,
    `${req.user!.role} ${req.user!.username} updated portal credentials for ${st.fullName}${usernameChanged ? ` (username ${st.schoolId} -> ${requestedUsername})` : ''}`
  );
  res.json({ ok: true, schoolId: requestedUsername, hasPortalPassword: true });
});

interface ShiftStudentOptions {
  studentId: number;
  targetClassId: number;
  requestedRollNumber?: number | null;
  autoRoll?: boolean;
  reason?: string;
  notes?: string;
  actorUsername: string;
  actorRole: string;
  enforceWingId?: number | null;
}

class HttpStatusError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function shiftStudentClassInTx(opts: ShiftStudentOptions) {
  const st = db
    .prepare(`
      SELECT s.id, s.schoolId, s.fullName, s.classId, s.rollNumber, s.academicSession,
             s.attendanceRate, s.avgScore,
             c.name AS curClassName, c.section AS curClassSection, c.wingId AS curWingId
      FROM students s
      JOIN classes c ON c.id = s.classId
      WHERE s.id = ?
    `)
    .get(opts.studentId) as
    | {
        id: number;
        schoolId: string;
        fullName: string;
        classId: number;
        rollNumber: number;
        academicSession: string;
        attendanceRate: number;
        avgScore: number;
        curClassName: string;
        curClassSection: string;
        curWingId: number | null;
      }
    | undefined;

  if (!st) {
    throw new HttpStatusError(404, `Student #${opts.studentId} not found.`);
  }

  const targetClass = db
    .prepare('SELECT id, name, section, wingId FROM classes WHERE id = ?')
    .get(opts.targetClassId) as
    | { id: number; name: string; section: string; wingId: number | null }
    | undefined;

  if (!targetClass) {
    throw new HttpStatusError(400, 'Selected target class does not exist.');
  }

  if (opts.enforceWingId !== undefined && opts.enforceWingId !== null) {
    if (st.curWingId !== opts.enforceWingId || targetClass.wingId !== opts.enforceWingId) {
      throw new HttpStatusError(
        403,
        'Wing Heads can only shift or segregate students between classes inside their assigned Wing.'
      );
    }
  }

  const fromClassName = `${st.curClassName} - ${st.curClassSection}`;
  const toClassName = `${targetClass.name} - ${targetClass.section}`;

  let nextRoll: number;
  if (
    !opts.autoRoll &&
    opts.requestedRollNumber !== undefined &&
    opts.requestedRollNumber !== null &&
    Number.isInteger(opts.requestedRollNumber) &&
    opts.requestedRollNumber >= 1
  ) {
    nextRoll = opts.requestedRollNumber;
  } else {
    const maxRollRow = db
      .prepare('SELECT COALESCE(MAX(rollNumber), 0) AS maxRoll FROM students WHERE classId = ? AND id != ?')
      .get(targetClass.id, st.id) as { maxRoll: number };
    nextRoll = Number(maxRollRow?.maxRoll || 0) + 1;
  }

  if (st.classId === targetClass.id && st.rollNumber === nextRoll) {
    return {
      changed: false,
      studentId: st.id,
      schoolId: st.schoolId,
      fullName: st.fullName,
      fromClassName,
      toClassName,
      fromRollNumber: st.rollNumber,
      toRollNumber: nextRoll,
    };
  }

  db.prepare('UPDATE students SET classId = ?, rollNumber = ? WHERE id = ?').run(targetClass.id, nextRoll, st.id);
  db.prepare("UPDATE users SET assignedClassId = ? WHERE UPPER(username) = UPPER(?) AND role = 'STUDENT'").run(
    targetClass.id,
    st.schoolId
  );

  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO student_class_history (
      studentId, fromClassId, fromClassName, fromRollNumber, toClassId, toClassName, toRollNumber,
      reason, notes, academicSession, prevAttendanceRate, prevAvgScore, shiftedByUsername, shiftedByRole, shiftedAt
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    st.id,
    st.classId,
    fromClassName,
    st.rollNumber,
    targetClass.id,
    toClassName,
    nextRoll,
    String(opts.reason || 'Section Segregation').trim() || 'Section Segregation',
    String(opts.notes || '').trim(),
    st.academicSession || '2026-2027',
    Number(st.attendanceRate ?? 0),
    Number(st.avgScore ?? 0),
    opts.actorUsername,
    opts.actorRole,
    now
  );

  return {
    changed: true,
    studentId: st.id,
    schoolId: st.schoolId,
    fullName: st.fullName,
    fromClassName,
    toClassName,
    fromRollNumber: st.rollNumber,
    toRollNumber: nextRoll,
  };
}

app.get('/api/admin/students/:id/class-history', requireAuth, (req: AuthedRequest, res) => {
  const studentId = Number(req.params.id);
  if (!Number.isInteger(studentId) || studentId <= 0) {
    res.status(400).json({ error: 'Invalid student ID.' });
    return;
  }
  if (!canAccessStudent(req.user!, studentId)) {
    res.status(403).json({ error: 'You are not authorized to view class history for this student.' });
    return;
  }
  const rows = db
    .prepare('SELECT * FROM student_class_history WHERE studentId = ? ORDER BY id DESC')
    .all(studentId);
  res.json(rows);
});

app.post('/api/admin/students/:id/shift-class', requireAuth, requireRoles('ADMIN', 'ENROLLMENT_STAFF', 'WING_HEAD'), (req: AuthedRequest, res) => {
  const studentId = Number(req.params.id);
  const targetClassId = Number(req.body?.targetClassId);
  if (!Number.isInteger(studentId) || studentId <= 0 || !Number.isInteger(targetClassId) || targetClassId <= 0) {
    res.status(400).json({ error: 'Valid Student ID and Target Class are required.' });
    return;
  }
  const requestedRoll = req.body?.newRollNumber ? Number(req.body.newRollNumber) : null;
  const autoRoll = req.body?.autoRoll !== false && !(requestedRoll && requestedRoll >= 1);
  const reason = String(req.body?.reason || 'Section Segregation').trim();
  const notes = String(req.body?.notes || '').trim();
  const enforceWingId = req.user!.role === 'WING_HEAD' ? req.user!.wingId ?? -1 : null;

  db.exec('BEGIN TRANSACTION');
  try {
    const result = shiftStudentClassInTx({
      studentId,
      targetClassId,
      requestedRollNumber: requestedRoll,
      autoRoll,
      reason,
      notes,
      actorUsername: req.user!.username,
      actorRole: req.user!.role,
      enforceWingId,
    });
    db.exec('COMMIT');
    if (result.changed) {
      logAudit(
        req.user!.username,
        req.user!.role,
        'STUDENT_CLASS_SHIFTED',
        result.schoolId,
        `Shifted ${result.fullName} from ${result.fromClassName} (Roll ${result.fromRollNumber}) to ${result.toClassName} (Roll ${result.toRollNumber}) · ${reason}`
      );
    }
    res.json({ ok: true, ...result });
  } catch (err: any) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    const status = err instanceof HttpStatusError ? err.status : 400;
    res.status(status).json({ error: err?.message || 'Could not shift student class.' });
  }
});

app.post('/api/admin/students/bulk-shift-class', requireAuth, requireRoles('ADMIN', 'ENROLLMENT_STAFF', 'WING_HEAD'), (req: AuthedRequest, res) => {
  const ids = parseIdList(req.body?.ids);
  const targetClassId = Number(req.body?.targetClassId);
  if (!ids) {
    res.status(400).json({ error: 'Select between 1 and 500 students to shift.' });
    return;
  }
  if (!Number.isInteger(targetClassId) || targetClassId <= 0) {
    res.status(400).json({ error: 'Select a valid destination class.' });
    return;
  }
  const reason = String(req.body?.reason || 'Section Segregation').trim();
  const notes = String(req.body?.notes || '').trim();
  const enforceWingId = req.user!.role === 'WING_HEAD' ? req.user!.wingId ?? -1 : null;

  let shiftedCount = 0;
  let skippedCount = 0;
  let targetClassName = '';

  db.exec('BEGIN TRANSACTION');
  try {
    for (const sid of ids) {
      const result = shiftStudentClassInTx({
        studentId: sid,
        targetClassId,
        autoRoll: true,
        reason,
        notes,
        actorUsername: req.user!.username,
        actorRole: req.user!.role,
        enforceWingId,
      });
      targetClassName = result.toClassName;
      if (result.changed) shiftedCount += 1;
      else skippedCount += 1;
    }
    db.exec('COMMIT');
  } catch (err: any) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    const status = err instanceof HttpStatusError ? err.status : 400;
    res.status(status).json({ error: err?.message || 'Bulk class shift failed.' });
    return;
  }

  logAudit(
    req.user!.username,
    req.user!.role,
    'STUDENTS_BULK_SHIFTED',
    targetClassName || `Class #${targetClassId}`,
    `Shifted ${shiftedCount} student(s) to ${targetClassName} (${skippedCount} already in target class) · ${reason}`
  );
  res.json({ ok: true, shiftedCount, skippedCount, targetClassName });
});

app.put('/api/admin/students/:id', requireAuth, requireRoles('ENROLLMENT_STAFF', 'ADMIN', 'WING_HEAD', 'TEACHER'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const b = req.body || {};

  const existing = db
    .prepare(`
      SELECT s.id, s.schoolId, s.fullName, s.classId, s.rollNumber, s.academicSession, s.attendanceRate, s.avgScore,
             s.aadhaarMasked, s.portalEnabled, s.status,
             c.name AS curClassName, c.section AS curClassSection, c.wingId AS curWingId
      FROM students s
      JOIN classes c ON c.id = s.classId
      WHERE s.id = ?
    `)
    .get(id) as any;

  if (!existing) {
    res.status(404).json({ error: 'Student not found.' });
    return;
  }

  const cleanFullName = String(b.fullName ?? existing.fullName).replace(/\s+/g, ' ').trim();
  const cleanSchoolId = String(b.schoolId ?? existing.schoolId).replace(/\s+/g, ' ').trim();
  const nextClassId = Number(b.classId ?? existing.classId);
  const autoAssignRoll = Boolean(b.autoAssignRoll);
  const requestedRoll = Number(b.rollNumber ?? existing.rollNumber);

  if (!cleanFullName || !cleanSchoolId || !Number.isInteger(nextClassId) || nextClassId <= 0) {
    res.status(400).json({ error: 'Student Admission No / School ID, Full Name, and Class are required.' });
    return;
  }
  if (!/^[A-Za-z0-9][A-Za-z0-9 _/-]{2,39}$/.test(cleanSchoolId)) {
    res.status(400).json({ error: 'Student Admission No / School ID must be 3–40 characters (letters, numbers, spaces, slashes, hyphens, or underscores).' });
    return;
  }

  const targetClass = db
    .prepare('SELECT id, name, section, wingId FROM classes WHERE id = ?')
    .get(nextClassId) as { id: number; name: string; section: string; wingId: number | null } | undefined;
  if (!targetClass) {
    res.status(400).json({ error: 'Selected class does not exist.' });
    return;
  }

  if (req.user!.role === 'WING_HEAD') {
    if (existing.curWingId !== req.user!.wingId || targetClass.wingId !== req.user!.wingId) {
      res.status(403).json({ error: 'Wing Heads can only edit or shift students inside their assigned Wing.' });
      return;
    }
  }
  if (req.user!.role === 'TEACHER') {
    if (!canAccessStudent(req.user!, id)) {
      res.status(403).json({ error: 'Teachers can only edit students in their assigned or shifted homeroom class.' });
      return;
    }
    if (nextClassId !== existing.classId) {
      res.status(403).json({ error: 'Class section transfers can only be performed by Wing Heads, Enrollment Staff, or Principal.' });
      return;
    }
  }

  const existingUser = db
    .prepare("SELECT id, status FROM users WHERE UPPER(username) = UPPER(?) AND role = 'STUDENT'")
    .get(existing.schoolId) as { id: number; status: string } | undefined;

  if (cleanSchoolId.toUpperCase() !== existing.schoolId.toUpperCase()) {
    const dupStudent = db
      .prepare('SELECT id FROM students WHERE UPPER(schoolId) = UPPER(?) AND id != ?')
      .get(cleanSchoolId, id);
    const dupUser = db
      .prepare('SELECT id FROM users WHERE UPPER(username) = UPPER(?) AND id != ?')
      .get(cleanSchoolId, existingUser?.id ?? -1);
    if (dupStudent || dupUser) {
      res.status(409).json({ error: `School ID / Username "${cleanSchoolId}" is already assigned to another account.` });
      return;
    }
  }

  const classChanged = nextClassId !== existing.classId;
  let finalRollNumber = requestedRoll;
  if (autoAssignRoll || !Number.isInteger(finalRollNumber) || finalRollNumber < 1) {
    if (classChanged) {
      const maxRollRow = db
        .prepare('SELECT COALESCE(MAX(rollNumber), 0) AS maxRoll FROM students WHERE classId = ? AND id != ?')
        .get(nextClassId, id) as { maxRoll: number };
      finalRollNumber = Number(maxRollRow?.maxRoll || 0) + 1;
    } else {
      finalRollNumber = existing.rollNumber;
    }
  }

  const studentMode = String(b.studentMode || 'Day Scholar').trim();
  const hostelName =
    studentMode === 'Hostel Boarder'
      ? String(b.hostelName || 'Vision Paradise Hostel').trim()
      : 'None (Day Scholar)';
  const transportRoute =
    studentMode === 'Hostel Boarder'
      ? 'Campus Hostel Resident'
      : String(b.transportRoute || 'Self / Parent Drop').trim();
  const cleanRecordStatus = ['ACTIVE', 'INACTIVE', 'TRANSFERRED'].includes(String(b.status || '').toUpperCase())
    ? String(b.status).toUpperCase()
    : existing.status || 'ACTIVE';
  const nextPortalStatus =
    b.portalAccountStatus === 'DISABLED'
      ? 'DISABLED'
      : b.portalAccountStatus === 'ACTIVE'
      ? 'ACTIVE'
      : existingUser?.status || (cleanRecordStatus === 'ACTIVE' ? 'ACTIVE' : 'DISABLED');
  const nextPortalEnabled = nextPortalStatus === 'ACTIVE' ? 1 : 0;
  const nextAadhaar =
    b.aadhaarMasked !== undefined && String(b.aadhaarMasked).trim() !== ''
      ? maskAadhaarValue(b.aadhaarMasked)
      : existing.aadhaarMasked || '';
  const cleanEmail = String(b.guardianEmail || '').trim();
  const cleanPhone = String(b.guardianPhone || '').trim();

  db.exec('BEGIN TRANSACTION');
  try {
    if (classChanged) {
      const fromClassName = `${existing.curClassName} - ${existing.curClassSection}`;
      const toClassName = `${targetClass.name} - ${targetClass.section}`;
      db.prepare(`
        INSERT INTO student_class_history (
          studentId, fromClassId, fromClassName, fromRollNumber, toClassId, toClassName, toRollNumber,
          reason, notes, academicSession, prevAttendanceRate, prevAvgScore, shiftedByUsername, shiftedByRole, shiftedAt
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        existing.classId,
        fromClassName,
        existing.rollNumber,
        nextClassId,
        toClassName,
        finalRollNumber,
        String(b.shiftReason || 'Class / Section Change').trim() || 'Class / Section Change',
        String(b.shiftNotes || '').trim(),
        String(b.academicSession || existing.academicSession || '2026-2027').trim(),
        Number(existing.attendanceRate ?? 0),
        Number(existing.avgScore ?? 0),
        req.user!.username,
        req.user!.role,
        new Date().toISOString()
      );
    }

    db.prepare(`
      UPDATE students SET
        schoolId = ?, admissionNumber = ?, academicSession = ?, fullName = ?, classId = ?, rollNumber = ?, dob = ?, birthPlace = ?,
        admissionDate = ?, gender = ?, bloodGroup = ?, nationality = ?, religion = ?, category = ?, motherTongue = ?,
        stream = ?, secondLanguage = ?, admissionType = ?, aadhaarMasked = ?, apaarId = ?, penNumber = ?, samagraId = ?, boardRegistrationNo = ?,
        fatherName = ?, fatherOccupation = ?, fatherQualification = ?, fatherPhone = ?,
        motherName = ?, motherOccupation = ?, motherQualification = ?, motherPhone = ?,
        guardianPhone = ?, alternatePhone = ?, emergencyContact = ?, guardianEmail = ?, annualFamilyIncome = ?,
        previousSchool = ?, previousSchoolBoard = ?, previousSchoolUdise = ?, previousClassPassed = ?,
        tcNumber = ?, tcIssueDate = ?, tcStatus = ?,
        address = ?, city = ?, district = ?, state = ?, pinCode = ?, permanentAddress = ?,
        studentMode = ?, hostelName = ?, transportRoute = ?, ewsScholarship = ?,
        medicalNotes = ?, allergies = ?, heightCm = ?, weightKg = ?, documentsVerified = ?,
        portalEnabled = ?, status = ?
      WHERE id = ?
    `).run(
      cleanSchoolId,
      String(b.admissionNumber || '').trim(),
      String(b.academicSession || '2026-2027').trim(),
      cleanFullName,
      nextClassId,
      finalRollNumber,
      b.dob || '2011-05-15',
      String(b.birthPlace || '').trim(),
      b.admissionDate || new Date().toISOString().slice(0, 10),
      b.gender || 'Male',
      b.bloodGroup || 'O+',
      String(b.nationality || 'Indian').trim(),
      String(b.religion || 'Hindu').trim(),
      String(b.category || 'General').trim(),
      String(b.motherTongue || 'Hindi').trim(),
      String(b.stream || 'General').trim(),
      String(b.secondLanguage || 'Hindi').trim(),
      String(b.admissionType || 'Regular Admission').trim(),
      nextAadhaar,
      String(b.apaarId || '').trim(),
      String(b.penNumber || '').trim(),
      String(b.samagraId || '').trim(),
      String(b.boardRegistrationNo || '').trim(),
      String(b.fatherName || '').trim(),
      String(b.fatherOccupation || '').trim(),
      String(b.fatherQualification || '').trim(),
      String(b.fatherPhone || '').trim(),
      String(b.motherName || '').trim(),
      String(b.motherOccupation || '').trim(),
      String(b.motherQualification || '').trim(),
      String(b.motherPhone || '').trim(),
      cleanPhone,
      String(b.alternatePhone || '').trim(),
      String(b.emergencyContact || '').trim(),
      cleanEmail,
      String(b.annualFamilyIncome || '').trim(),
      String(b.previousSchool || '').trim(),
      String(b.previousSchoolBoard || 'CBSE').trim(),
      String(b.previousSchoolUdise || '').trim(),
      String(b.previousClassPassed || '').trim(),
      String(b.tcNumber || '').trim(),
      String(b.tcIssueDate || '').trim(),
      String(b.tcStatus || 'Not Applicable').trim(),
      String(b.address || '').trim(),
      String(b.city || '').trim(),
      String(b.district || '').trim(),
      String(b.state || '').trim(),
      String(b.pinCode || '').trim(),
      String(b.permanentAddress || '').trim(),
      studentMode,
      hostelName,
      transportRoute,
      String(b.ewsScholarship || 'None').trim(),
      String(b.medicalNotes || '').trim(),
      String(b.allergies || 'None').trim(),
      String(b.heightCm || '').trim(),
      String(b.weightKg || '').trim(),
      String(b.documentsVerified || '').trim(),
      nextPortalEnabled,
      cleanRecordStatus,
      id
    );

    if (existingUser) {
      db.prepare(`
        UPDATE users SET username = ?, fullName = ?, email = ?, phone = ?, assignedClassId = ?, status = ?
        WHERE id = ?
      `).run(cleanSchoolId, cleanFullName, cleanEmail, cleanPhone, nextClassId, nextPortalStatus, existingUser.id);
    }

    db.exec('COMMIT');
  } catch (err: any) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    res.status(400).json({ error: err?.message || 'Could not update student record.' });
    return;
  }

  logAudit(
    req.user!.username,
    req.user!.role,
    classChanged ? 'STUDENT_CLASS_SHIFTED' : 'STUDENT_UPDATED',
    cleanSchoolId,
    classChanged
      ? `Updated ${cleanFullName} and shifted class ${existing.curClassName} - ${existing.curClassSection} -> ${targetClass.name} - ${targetClass.section} (all previous academic/fee/attendance data preserved)`
      : `Updated comprehensive profile for ${cleanFullName}`
  );
  res.json({ ok: true, classChanged, rollNumber: finalRollNumber, schoolId: cleanSchoolId });
});

app.delete('/api/admin/students/:id', requireAuth, requireRoles('ADMIN', 'ENROLLMENT_STAFF', 'WING_HEAD'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid student ID.' });
    return;
  }
  if (req.user!.role === 'WING_HEAD') {
    const stWing = db
      .prepare('SELECT c.wingId FROM students s JOIN classes c ON c.id = s.classId WHERE s.id = ?')
      .get(id) as { wingId: number | null } | undefined;
    if (!stWing) {
      res.status(404).json({ error: 'Student not found' });
      return;
    }
    if (stWing.wingId !== req.user!.wingId) {
      res.status(403).json({ error: 'Wing Heads can only remove students enrolled inside their assigned Wing.' });
      return;
    }
  }
  let removed: { schoolId: string; fullName: string } | null = null;
  db.exec('BEGIN TRANSACTION');
  try {
    removed = deleteStudentCascade(id);
    if (!removed) {
      db.exec('ROLLBACK');
      res.status(404).json({ error: 'Student not found' });
      return;
    }
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
  logAudit(req.user!.username, req.user!.role, 'STUDENT_DELETED', removed.schoolId, `Removed student record ${removed.fullName}`);
  res.json({ ok: true });
});

app.post('/api/admin/students/bulk-delete', requireAuth, requireRoles('ADMIN', 'ENROLLMENT_STAFF', 'WING_HEAD'), (req: AuthedRequest, res) => {
  const ids = parseIdList(req.body?.ids);
  if (!ids) {
    res.status(400).json({ error: 'Select between 1 and 500 valid student records to delete.' });
    return;
  }
  const removedIds: string[] = [];
  let skippedForbidden = 0;
  db.exec('BEGIN TRANSACTION');
  try {
    for (const sid of ids) {
      if (req.user!.role === 'WING_HEAD') {
        const stWing = db
          .prepare('SELECT c.wingId FROM students s JOIN classes c ON c.id = s.classId WHERE s.id = ?')
          .get(sid) as { wingId: number | null } | undefined;
        if (!stWing || stWing.wingId !== req.user!.wingId) {
          skippedForbidden++;
          continue;
        }
      }
      const removed = deleteStudentCascade(sid);
      if (removed) removedIds.push(removed.schoolId);
    }
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
  if (removedIds.length === 0 && skippedForbidden > 0) {
    res.status(403).json({ error: 'Wing Heads can only remove students enrolled inside their assigned Wing.' });
    return;
  }
  logAudit(
    req.user!.username,
    req.user!.role,
    'STUDENTS_BULK_DELETED',
    `${removedIds.length} students`,
    `Bulk removed ${removedIds.length} student records`
  );
  res.json({ ok: true, deletedCount: removedIds.length });
});

app.post('/api/admin/students/delete-all', requireAuth, requireRoles('ADMIN', 'ENROLLMENT_STAFF'), (req: AuthedRequest, res) => {
  const { deletedStudents, deletedParents } = purgeAllStudentsAndRecords();
  logAudit(
    req.user!.username,
    req.user!.role,
    'ALL_STUDENTS_PURGED',
    `${deletedStudents} students`,
    `Purged all ${deletedStudents} students, ${deletedParents} parent accounts, and all linked student records`
  );
  res.json({ ok: true, deletedStudents, deletedParents });
});

// ---------- Campus Buildings / Wings & Dedicated Wing Heads ----------
app.get('/api/admin/wings', requireAuth, requireRoles('ADMIN', 'WING_HEAD'), (req: AuthedRequest, res) => {
  const where = req.user!.role === 'WING_HEAD' ? 'WHERE w.id = ?' : '';
  const params = req.user!.role === 'WING_HEAD' ? [req.user!.wingId ?? -1] : [];
  const rows = db
    .prepare(`
      SELECT w.*,
             u.fullName AS headName,
             u.username AS headUsername,
             u.phone AS headPhone,
             u.email AS headEmail,
             u.status AS headStatus,
             CASE WHEN u.passwordHash IS NOT NULL AND u.passwordHash != '' AND u.passwordHash != 'UNASSIGNED' THEN 1 ELSE 0 END AS hasHeadPassword,
             (SELECT COUNT(*) FROM classes c WHERE c.wingId = w.id) AS classCount,
             (SELECT COUNT(*) FROM students s JOIN classes c ON c.id = s.classId WHERE c.wingId = w.id) AS studentCount
      FROM wings w
      LEFT JOIN users u ON u.id = w.headUserId
      ${where}
      ORDER BY w.minGrade ASC, w.id ASC
    `)
    .all(...params) as any[];
  res.json(
    rows.map((r) => ({
      ...r,
      hasHeadPassword: Boolean(r.hasHeadPassword),
    }))
  );
});

app.get('/api/admin/wing-heads/next-id', requireAuth, requireRoles('ADMIN'), (_req, res) => {
  let num = 1;
  let candidateId = `WH-${String(num).padStart(2, '0')}`;
  while (db.prepare('SELECT 1 FROM users WHERE UPPER(username) = UPPER(?)').get(candidateId)) {
    num += 1;
    candidateId = `WH-${String(num).padStart(2, '0')}`;
  }
  res.json({ staffId: candidateId });
});

app.post('/api/admin/wings', requireAuth, requireRoles('ADMIN'), (req: AuthedRequest, res) => {
  const cleanName = String(req.body?.name || '').trim();
  const cleanRange = String(req.body?.gradeRangeLabel || '').trim();
  const minGrade = Math.max(1, Math.min(12, Number(req.body?.minGrade || 1)));
  const maxGrade = Math.max(minGrade, Math.min(12, Number(req.body?.maxGrade || 12)));
  const genderScope = ['Both', 'Boys', 'Girls'].includes(String(req.body?.genderScope))
    ? String(req.body?.genderScope)
    : 'Both';
  const headDesignation = String(req.body?.headDesignation || 'Deputy Principal').trim() || 'Wing Head';

  const headUsername = String(req.body?.headUsername || '').trim();
  const headFullName = String(req.body?.headFullName || '').trim();
  const headPhone = String(req.body?.headPhone || '').trim();
  const headPassword = String(req.body?.headPassword || '').trim();
  const existingHeadUserId = req.body?.headUserId ? Number(req.body.headUserId) : null;

  if (!cleanName || !cleanRange) {
    res.status(400).json({ error: 'Building / Wing Name and Grade Scope Label are required.' });
    return;
  }
  const dupWing = db.prepare('SELECT id FROM wings WHERE UPPER(TRIM(name)) = UPPER(?)').get(cleanName);
  if (dupWing) {
    res.status(409).json({ error: `Wing "${cleanName}" already exists.` });
    return;
  }
  if (headUsername) {
    if (!/^[A-Za-z0-9_-]{3,40}$/.test(headUsername)) {
      res.status(400).json({ error: 'Wing Head Login ID must be 3–40 valid characters.' });
      return;
    }
    if (!headFullName) {
      res.status(400).json({ error: 'Wing Head Full Name is required when creating a login.' });
      return;
    }
    if (headPassword.length < 4) {
      res.status(400).json({ error: 'Assign a password of at least 4 characters for the Wing Head.' });
      return;
    }
    if (db.prepare('SELECT id FROM users WHERE UPPER(username) = UPPER(?)').get(headUsername)) {
      res.status(409).json({ error: `Login ID "${headUsername}" already exists.` });
      return;
    }
  }

  const now = new Date().toISOString();
  db.exec('BEGIN TRANSACTION');
  try {
    const wInfo = db
      .prepare(`
        INSERT INTO wings (name, gradeRangeLabel, minGrade, maxGrade, genderScope, headUserId, headDesignation, createdAt)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(cleanName, cleanRange, minGrade, maxGrade, genderScope, existingHeadUserId, headDesignation, now);
    const wingId = Number(wInfo.lastInsertRowid);
    let finalHeadUserId = existingHeadUserId;

    if (headUsername) {
      const uInfo = db
        .prepare(`
          INSERT INTO users (username, role, fullName, email, phone, passwordHash, assignedClassId, wingId, designation, status, mustChangePassword, createdAt)
          VALUES (?, 'WING_HEAD', ?, '', ?, ?, NULL, ?, ?, 'ACTIVE', 0, ?)
        `)
        .run(headUsername, headFullName, headPhone, hashPassword(headPassword), wingId, headDesignation, now);
      finalHeadUserId = Number(uInfo.lastInsertRowid);
      db.prepare('UPDATE wings SET headUserId = ? WHERE id = ?').run(finalHeadUserId, wingId);
    } else if (existingHeadUserId) {
      db.prepare("UPDATE users SET wingId = ?, designation = ? WHERE id = ? AND role = 'WING_HEAD'").run(
        wingId,
        headDesignation,
        existingHeadUserId
      );
    }
    db.exec('COMMIT');
    logAudit(req.user!.username, req.user!.role, 'WING_CREATED', cleanName, `Created campus wing ${cleanName} (${cleanRange})`);
    res.json({ id: wingId, headUserId: finalHeadUserId, ok: true });
  } catch (err: any) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    res.status(400).json({ error: err?.message || 'Could not create wing.' });
  }
});

app.put('/api/admin/wings/:id', requireAuth, requireRoles('ADMIN'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM wings WHERE id = ?').get(id) as any;
  if (!existing) {
    res.status(404).json({ error: 'Wing not found.' });
    return;
  }
  const cleanName = String(req.body?.name ?? existing.name).trim();
  const cleanRange = String(req.body?.gradeRangeLabel ?? existing.gradeRangeLabel).trim();
  const minGrade = Number(req.body?.minGrade ?? existing.minGrade);
  const maxGrade = Number(req.body?.maxGrade ?? existing.maxGrade);
  const genderScope = ['Both', 'Boys', 'Girls'].includes(String(req.body?.genderScope))
    ? String(req.body?.genderScope)
    : existing.genderScope;
  const headDesignation = String(req.body?.headDesignation ?? existing.headDesignation).trim() || 'Wing Head';
  const headUserId = req.body?.headUserId !== undefined ? (req.body.headUserId ? Number(req.body.headUserId) : null) : existing.headUserId;

  if (!cleanName || !cleanRange) {
    res.status(400).json({ error: 'Wing Name and Grade Range are required.' });
    return;
  }
  const dup = db.prepare('SELECT id FROM wings WHERE UPPER(TRIM(name)) = UPPER(?) AND id != ?').get(cleanName, id);
  if (dup) {
    res.status(409).json({ error: `Wing "${cleanName}" already exists.` });
    return;
  }
  db.exec('BEGIN TRANSACTION');
  try {
    db.prepare(`
      UPDATE wings SET name = ?, gradeRangeLabel = ?, minGrade = ?, maxGrade = ?, genderScope = ?, headUserId = ?, headDesignation = ?
      WHERE id = ?
    `).run(cleanName, cleanRange, minGrade, maxGrade, genderScope, headUserId, headDesignation, id);
    db.prepare("UPDATE users SET wingId = NULL WHERE wingId = ? AND role = 'WING_HEAD' AND id != ?").run(id, headUserId ?? -1);
    if (headUserId) {
      db.prepare("UPDATE users SET wingId = ?, designation = ? WHERE id = ? AND role = 'WING_HEAD'").run(id, headDesignation, headUserId);
    }
    db.exec('COMMIT');
    logAudit(req.user!.username, req.user!.role, 'WING_UPDATED', cleanName, `Updated wing settings for ${cleanName}`);
    res.json({ ok: true });
  } catch (err: any) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    res.status(400).json({ error: err?.message || 'Could not update wing.' });
  }
});

app.delete('/api/admin/wings/:id', requireAuth, requireRoles('ADMIN'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const clsCount = (db.prepare('SELECT COUNT(*) as cnt FROM classes WHERE wingId = ?').get(id) as { cnt: number }).cnt;
  if (clsCount > 0) {
    res.status(409).json({
      error: `Cannot delete this wing while ${clsCount} class(es) are assigned to it. Reassign or remove those classes first.`,
    });
    return;
  }
  db.exec('BEGIN TRANSACTION');
  try {
    db.prepare("UPDATE users SET wingId = NULL WHERE wingId = ? AND role = 'WING_HEAD'").run(id);
    db.prepare('DELETE FROM wings WHERE id = ?').run(id);
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
  logAudit(req.user!.username, req.user!.role, 'WING_DELETED', `Wing #${id}`, 'Deleted campus wing');
  res.json({ ok: true });
});

app.post('/api/admin/wing-heads', requireAuth, requireRoles('ADMIN'), (req: AuthedRequest, res) => {
  const cleanUser = String(req.body?.username || '').trim();
  const cleanFullName = String(req.body?.fullName || '').trim();
  const cleanDesignation = String(req.body?.designation || 'Deputy Principal').trim() || 'Wing Head';
  const cleanPhone = String(req.body?.phone || '').trim();
  const cleanEmail = String(req.body?.email || '').trim();
  const cleanPass = String(req.body?.password || '').trim();
  const wingIdNum = req.body?.wingId ? Number(req.body.wingId) : null;

  if (!cleanUser || !cleanFullName || !wingIdNum) {
    res.status(400).json({ error: 'Login Username, Full Name, and Campus Wing are required.' });
    return;
  }
  if (!/^[A-Za-z0-9_-]{3,40}$/.test(cleanUser)) {
    res.status(400).json({ error: 'Login Username must be 3–40 characters (letters, numbers, hyphens, or underscores).' });
    return;
  }
  if (cleanPass.length < 4) {
    res.status(400).json({ error: 'Please assign a password (at least 4 characters).' });
    return;
  }
  const wing = db.prepare('SELECT id, name FROM wings WHERE id = ?').get(wingIdNum) as { id: number; name: string } | undefined;
  if (!wing) {
    res.status(404).json({ error: 'Selected Wing / Building does not exist.' });
    return;
  }
  if (db.prepare('SELECT id FROM users WHERE UPPER(username) = UPPER(?)').get(cleanUser)) {
    res.status(409).json({ error: `Account ID "${cleanUser}" already exists.` });
    return;
  }

  db.exec('BEGIN TRANSACTION');
  try {
    const info = db
      .prepare(`
        INSERT INTO users (username, role, fullName, email, phone, passwordHash, assignedClassId, wingId, designation, status, mustChangePassword, createdAt)
        VALUES (?, 'WING_HEAD', ?, ?, ?, ?, NULL, ?, ?, 'ACTIVE', 0, ?)
      `)
      .run(cleanUser, cleanFullName, cleanEmail, cleanPhone, hashPassword(cleanPass), wingIdNum, cleanDesignation, new Date().toISOString());
    const userId = Number(info.lastInsertRowid);
    db.prepare('UPDATE wings SET headUserId = ?, headDesignation = ? WHERE id = ?').run(userId, cleanDesignation, wingIdNum);
    db.exec('COMMIT');
    logAudit(req.user!.username, req.user!.role, 'WING_HEAD_CREATED', cleanUser, `Issued ${wing.name} Head login for ${cleanFullName} (${cleanDesignation})`);
    res.json({ id: userId, username: cleanUser, wingId: wingIdNum, wingName: wing.name, ok: true });
  } catch (err: any) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    res.status(400).json({ error: err?.message || 'Could not create Wing Head login.' });
  }
});

// ---------- Dedicated Wing Head Portal Overview & Faculty Helpers ----------
app.get('/api/wing-head/overview', requireAuth, requireRoles('WING_HEAD', 'ADMIN'), (req: AuthedRequest, res) => {
  let targetWingId =
    req.user!.role === 'WING_HEAD' ? req.user!.wingId : req.query.wingId ? Number(req.query.wingId) : null;
  if (!targetWingId && req.user!.role === 'WING_HEAD') {
    const ownedWing = db.prepare('SELECT id FROM wings WHERE headUserId = ? LIMIT 1').get(req.user!.id) as { id: number } | undefined;
    targetWingId = ownedWing?.id ?? null;
  }
  if (!targetWingId) {
    res.status(400).json({ error: 'No campus building / wing is linked to this Wing Head account.' });
    return;
  }
  const wing = db
    .prepare(`
      SELECT w.*, u.fullName AS headName, u.username AS headUsername, u.phone AS headPhone, u.email AS headEmail, u.status AS headStatus
      FROM wings w
      LEFT JOIN users u ON u.id = w.headUserId
      WHERE w.id = ?
    `)
    .get(targetWingId);
  if (!wing) {
    res.status(404).json({ error: 'Assigned campus wing not found.' });
    return;
  }
  const classes = db
    .prepare(`
      SELECT c.*, w.name AS wingName, u.fullName AS classTeacherName, u.username AS classTeacherSchoolId,
             COUNT(s.id) AS studentCount,
             ROUND(AVG(s.attendanceRate), 1) AS avgAttendance,
             ROUND(AVG(s.avgScore), 1) AS avgScore
      FROM classes c
      LEFT JOIN wings w ON w.id = c.wingId
      LEFT JOIN users u ON u.id = c.classTeacherId
      LEFT JOIN students s ON s.classId = c.id
      WHERE c.wingId = ?
      GROUP BY c.id
      ORDER BY c.id
    `)
    .all(targetWingId);

  const teachers = db
    .prepare(`
      SELECT u.id, u.username, u.role, u.fullName, u.phone, u.email, u.assignedClassId, u.wingId, u.designation,
             u.department, u.qualification, u.address, u.joiningDate, u.notes, u.status, u.mustChangePassword, u.createdAt,
             CASE WHEN u.passwordHash IS NOT NULL AND u.passwordHash != '' AND u.passwordHash != 'UNASSIGNED' THEN 1 ELSE 0 END AS hasPassword,
             CASE WHEN c.id IS NOT NULL THEN (c.name || ' - ' || c.section) ELSE NULL END AS assignedClassName,
             c.wingId AS assignedClassWingId
      FROM users u
      LEFT JOIN classes c ON c.id = u.assignedClassId
      WHERE u.role = 'TEACHER'
      ORDER BY u.id ASC
    `)
    .all()
    .map((t: any) => ({ ...t, hasPassword: Boolean(t.hasPassword), mustChangePassword: Boolean(t.mustChangePassword) }));

  const allocations = db
    .prepare(`
      SELECT cs.id, cs.classId, (c.name || ' - ' || c.section) AS className,
             cs.subjectId, s.name AS subjectName, s.code AS subjectCode,
             cs.teacherId, u.fullName AS teacherName, u.username AS teacherSchoolId
      FROM class_subjects cs
      JOIN classes c ON c.id = cs.classId
      JOIN subjects s ON s.id = cs.subjectId
      JOIN users u ON u.id = cs.teacherId
      WHERE c.wingId = ?
      ORDER BY cs.classId, s.name
    `)
    .all(targetWingId) as Array<{
      id: number;
      classId: number;
      className: string;
      subjectId: number;
      subjectName: string;
      subjectCode: string;
      teacherId: number;
      teacherName: string;
      teacherSchoolId: string;
    }>;

  const allocSummaryByTeacher = new Map<number, string[]>();
  for (const a of allocations) {
    const arr = allocSummaryByTeacher.get(a.teacherId) || [];
    const label = `${a.subjectName} (${a.className})`;
    if (!arr.includes(label)) arr.push(label);
    allocSummaryByTeacher.set(a.teacherId, arr);
  }

  const wingTeachers = teachers
    .filter(
      (t: any) =>
        Number(t.wingId) === Number(targetWingId) ||
        Number(t.assignedClassWingId) === Number(targetWingId) ||
        allocSummaryByTeacher.has(t.id)
    )
    .map((t: any) => ({
      ...t,
      wingSubjects: allocSummaryByTeacher.get(t.id) || [],
    }));

  const subjects = db.prepare('SELECT * FROM subjects ORDER BY id').all();
  const totalStudents = (
    db
      .prepare('SELECT COUNT(*) as cnt FROM students s JOIN classes c ON c.id = s.classId WHERE c.wingId = ?')
      .get(targetWingId) as { cnt: number }
  ).cnt;
  const assignedHomerooms = (classes as any[]).filter((c) => Boolean(c.classTeacherId)).length;

  res.json({
    wing,
    classes,
    teachers,
    wingTeachers,
    subjects,
    allocations,
    stats: {
      totalClasses: classes.length,
      assignedHomerooms,
      unassignedHomerooms: Math.max(0, classes.length - assignedHomerooms),
      totalStudents,
      totalAllocations: allocations.length,
      totalWingTeachers: wingTeachers.length,
    },
  });
});

function resolveCallerWingId(req: AuthedRequest): number | null {
  if (req.user!.wingId) return Number(req.user!.wingId);
  if (req.user!.role === 'WING_HEAD') {
    const owned = db.prepare('SELECT id FROM wings WHERE headUserId = ? LIMIT 1').get(req.user!.id) as { id: number } | undefined;
    return owned?.id ?? null;
  }
  return null;
}

type WingTeacherDbRow = {
  id: number;
  username: string;
  role: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  passwordHash: string;
  assignedClassId: number | null;
  wingId: number | null;
  designation: string | null;
  department: string | null;
  qualification: string | null;
  address: string | null;
  joiningDate: string | null;
  notes: string | null;
  status: string;
  mustChangePassword: number;
  assignedClassWingId: number | null;
};

type VerifyWingTeacherResult =
  | { ok: false; status: number; error: string }
  | { ok: true; target: WingTeacherDbRow; callerWingId: number | null };

function verifyWingTeacherAccess(req: AuthedRequest, targetId: number): VerifyWingTeacherResult {
  if (!Number.isInteger(targetId) || targetId <= 0) {
    return { ok: false, status: 400, error: 'Invalid teacher ID.' };
  }
  const target = db
    .prepare(`
      SELECT u.*, c.wingId AS assignedClassWingId
      FROM users u
      LEFT JOIN classes c ON c.id = u.assignedClassId
      WHERE u.id = ?
    `)
    .get(targetId) as WingTeacherDbRow | undefined;

  if (!target) {
    return { ok: false, status: 404, error: 'Teacher account not found.' };
  }
  if (target.role !== 'TEACHER') {
    return { ok: false, status: 403, error: 'Wing Heads can only manage Teacher accounts.' };
  }
  if (req.user!.role === 'WING_HEAD') {
    const callerWingId = resolveCallerWingId(req);
    if (!callerWingId) {
      return { ok: false, status: 403, error: 'No campus wing is linked to your Wing Head account.' };
    }
    const teachesInWing = Boolean(
      db
        .prepare('SELECT 1 FROM class_subjects cs JOIN classes c ON c.id = cs.classId WHERE cs.teacherId = ? AND c.wingId = ? LIMIT 1')
        .get(target.id, callerWingId)
    );
    const belongsToWing =
      Number(target.wingId) === Number(callerWingId) ||
      Number(target.assignedClassWingId) === Number(callerWingId) ||
      teachesInWing;

    if (!belongsToWing) {
      return { ok: false, status: 403, error: 'You can only manage teachers assigned to your own Wing.' };
    }
    return { ok: true, target, callerWingId };
  }
  return { ok: true, target, callerWingId: target.wingId ? Number(target.wingId) : null };
}

app.put('/api/wing-head/wing', requireAuth, requireRoles('WING_HEAD', 'ADMIN'), (req: AuthedRequest, res) => {
  const callerWingId = req.user!.role === 'WING_HEAD' ? resolveCallerWingId(req) : Number(req.body?.wingId || 0);
  if (!callerWingId) {
    res.status(400).json({ error: 'No campus wing is linked to this account.' });
    return;
  }
  const existing = db.prepare('SELECT * FROM wings WHERE id = ?').get(callerWingId) as any;
  if (!existing) {
    res.status(404).json({ error: 'Wing not found.' });
    return;
  }
  const b = req.body || {};
  const cleanName = String(b.name ?? existing.name).trim();
  const cleanRange = String(b.gradeRangeLabel ?? existing.gradeRangeLabel).trim();
  const minGrade = Math.max(1, Math.min(12, Number(b.minGrade ?? existing.minGrade ?? 1)));
  const maxGrade = Math.max(minGrade, Math.min(12, Number(b.maxGrade ?? existing.maxGrade ?? 12)));
  const genderScope = ['Both', 'Boys', 'Girls'].includes(String(b.genderScope))
    ? String(b.genderScope)
    : existing.genderScope;
  const headDesignation = String(b.headDesignation ?? existing.headDesignation ?? 'Wing Head').trim() || 'Wing Head';
  if (!cleanName || !cleanRange) {
    res.status(400).json({ error: 'Wing Name and Grade Scope Label are required.' });
    return;
  }
  const dup = db.prepare('SELECT id FROM wings WHERE UPPER(TRIM(name)) = UPPER(?) AND id != ?').get(cleanName, callerWingId);
  if (dup) {
    res.status(409).json({ error: `Wing "${cleanName}" already exists.` });
    return;
  }
  db.exec('BEGIN TRANSACTION');
  try {
    db.prepare(`
      UPDATE wings SET name = ?, gradeRangeLabel = ?, minGrade = ?, maxGrade = ?, genderScope = ?, headDesignation = ?
      WHERE id = ?
    `).run(cleanName, cleanRange, minGrade, maxGrade, genderScope, headDesignation, callerWingId);
    if (existing.headUserId) {
      const headUser = db.prepare('SELECT fullName, phone, email FROM users WHERE id = ?').get(existing.headUserId) as any;
      if (headUser) {
        db.prepare('UPDATE users SET fullName = ?, phone = ?, email = ?, designation = ? WHERE id = ?').run(
          String(b.headName ?? b.headFullName ?? headUser.fullName).trim() || headUser.fullName,
          String(b.headPhone ?? headUser.phone ?? '').trim(),
          String(b.headEmail ?? headUser.email ?? '').trim(),
          headDesignation,
          existing.headUserId
        );
      }
    }
    db.exec('COMMIT');
  } catch (err: any) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    res.status(400).json({ error: err?.message || 'Could not update wing profile.' });
    return;
  }
  logAudit(req.user!.username, req.user!.role, 'WING_UPDATED_BY_HEAD', cleanName, `Updated wing identity & head profile for ${cleanName}`);
  res.json({ ok: true });
});

app.get('/api/wing-head/teachers/next-id', requireAuth, requireRoles('WING_HEAD', 'ADMIN'), (_req, res) => {
  let num = 1;
  let candidateId = `TCH-${String(num).padStart(2, '0')}`;
  while (db.prepare('SELECT 1 FROM users WHERE UPPER(username) = UPPER(?)').get(candidateId)) {
    num += 1;
    candidateId = `TCH-${String(num).padStart(2, '0')}`;
  }
  res.json({ teacherId: candidateId });
});

app.post('/api/wing-head/teachers', requireAuth, requireRoles('WING_HEAD', 'ADMIN'), (req: AuthedRequest, res) => {
  const b = req.body || {};
  const cleanUser = String(b.username || '').trim();
  const cleanFullName = String(b.fullName || '').trim();
  const cleanPhone = String(b.phone || '').trim();
  const cleanEmail = String(b.email || '').trim();
  const cleanDesignation = String(b.designation || 'Faculty Teacher').trim() || 'Faculty Teacher';
  const cleanDepartment = String(b.department || '').trim();
  const cleanQualification = String(b.qualification || '').trim();
  const cleanAddress = String(b.address || '').trim();
  const cleanJoiningDate = String(b.joiningDate || '').trim();
  const cleanNotes = String(b.notes || '').trim();
  const cleanPassword = String(b.password || b.newPassword || '').trim();
  const mustChangePwd = b.requirePasswordChange || b.mustChangePassword ? 1 : 0;
  const assignedClassId = b.assignedClassId ? Number(b.assignedClassId) : null;

  if (!cleanUser || !cleanFullName) {
    res.status(400).json({ error: 'Teacher School ID and Full Name are required.' });
    return;
  }
  if (!/^[A-Za-z0-9_-]{3,40}$/.test(cleanUser)) {
    res.status(400).json({ error: 'Teacher School ID must be 3–40 characters (letters, numbers, hyphens, or underscores).' });
    return;
  }
  if (cleanPassword.length > 0 && cleanPassword.length < 4) {
    res.status(400).json({ error: 'Password must be at least 4 characters long (or leave blank to assign later).' });
    return;
  }
  if (db.prepare('SELECT id FROM users WHERE UPPER(username) = UPPER(?)').get(cleanUser)) {
    res.status(409).json({ error: `Account ID "${cleanUser}" already exists.` });
    return;
  }

  let targetWingId = req.user!.role === 'WING_HEAD' ? resolveCallerWingId(req) : b.wingId ? Number(b.wingId) : null;
  if (req.user!.role === 'WING_HEAD' && !targetWingId) {
    res.status(403).json({ error: 'No campus wing is linked to your Wing Head account.' });
    return;
  }

  if (assignedClassId) {
    const cls = db.prepare('SELECT id, wingId FROM classes WHERE id = ?').get(assignedClassId) as
      | { id: number; wingId: number | null }
      | undefined;
    if (!cls) {
      res.status(404).json({ error: 'Selected class does not exist.' });
      return;
    }
    if (req.user!.role === 'WING_HEAD' && cls.wingId !== targetWingId) {
      res.status(403).json({ error: 'You can only assign a homeroom teacher to classes inside your assigned Wing.' });
      return;
    }
    if (!targetWingId && cls.wingId) targetWingId = cls.wingId;
  }

  const passwordHash = cleanPassword.length >= 4 ? hashPassword(cleanPassword) : 'UNASSIGNED';

  db.exec('BEGIN TRANSACTION');
  try {
    const info = db
      .prepare(`
        INSERT INTO users (
          username, role, fullName, email, phone, passwordHash,
          assignedClassId, wingId, designation, department, qualification, address, joiningDate, notes,
          status, mustChangePassword, createdAt
        )
        VALUES (?, 'TEACHER', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?)
      `)
      .run(
        cleanUser,
        cleanFullName,
        cleanEmail,
        cleanPhone,
        passwordHash,
        assignedClassId,
        targetWingId,
        cleanDesignation,
        cleanDepartment,
        cleanQualification,
        cleanAddress,
        cleanJoiningDate,
        cleanNotes,
        mustChangePwd,
        new Date().toISOString()
      );
    const teacherUserId = Number(info.lastInsertRowid);
    if (assignedClassId) {
      db.prepare('UPDATE classes SET classTeacherId = ? WHERE id = ?').run(teacherUserId, assignedClassId);
    }
    db.exec('COMMIT');
    logAudit(
      req.user!.username,
      req.user!.role,
      'TEACHER_REGISTERED_BY_WING_HEAD',
      cleanUser,
      `Added wing faculty ${cleanFullName}${cleanPassword.length >= 4 ? ' with assigned portal login' : ' (password pending)'}`
    );
    res.json({ id: teacherUserId, username: cleanUser, hasPassword: cleanPassword.length >= 4, ok: true });
  } catch (err: any) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    res.status(400).json({ error: err?.message || 'Could not register teacher.' });
  }
});

app.put('/api/wing-head/teachers/:id', requireAuth, requireRoles('WING_HEAD', 'ADMIN'), (req: AuthedRequest, res) => {
  const teacherId = Number(req.params.id);
  const access = verifyWingTeacherAccess(req, teacherId);
  if (!access.ok) {
    res.status(access.status).json({ error: access.error });
    return;
  }
  const { target, callerWingId } = access;
  const b = req.body || {};

  const cleanUser = String(b.username ?? target.username).trim();
  const cleanFullName = String(b.fullName ?? target.fullName).trim();
  const cleanEmail = String(b.email ?? target.email ?? '').trim();
  const cleanPhone = String(b.phone ?? target.phone ?? '').trim();
  const cleanDesignation = String(b.designation ?? target.designation ?? '').trim();
  const cleanDepartment = String(b.department ?? target.department ?? '').trim();
  const cleanQualification = String(b.qualification ?? target.qualification ?? '').trim();
  const cleanAddress = String(b.address ?? target.address ?? '').trim();
  const cleanJoiningDate = String(b.joiningDate ?? target.joiningDate ?? '').trim();
  const cleanNotes = String(b.notes ?? target.notes ?? '').trim();
  const cleanStatus = b.status === 'DISABLED' ? 'DISABLED' : b.status === 'ACTIVE' ? 'ACTIVE' : target.status;
  const mustChangePwd =
    b.mustChangePassword !== undefined || b.requirePasswordChange !== undefined
      ? (b.mustChangePassword || b.requirePasswordChange ? 1 : 0)
      : target.mustChangePassword
      ? 1
      : 0;
  const cleanNewPass = b.newPassword !== undefined || b.password !== undefined ? String(b.newPassword ?? b.password ?? '').trim() : '';
  const classIdNum =
    b.assignedClassId !== undefined ? (b.assignedClassId ? Number(b.assignedClassId) : null) : target.assignedClassId;

  if (!cleanUser || !cleanFullName) {
    res.status(400).json({ error: 'Teacher School ID and Full Name are required.' });
    return;
  }
  if (!/^[A-Za-z0-9_-]{3,40}$/.test(cleanUser)) {
    res.status(400).json({ error: 'Teacher School ID must be 3–40 characters (letters, numbers, hyphens, or underscores).' });
    return;
  }
  if (cleanNewPass.length > 0 && cleanNewPass.length < 4) {
    res.status(400).json({ error: 'New password must be at least 4 characters long (or leave blank to keep existing password).' });
    return;
  }
  const dupUser = db.prepare('SELECT id FROM users WHERE UPPER(username) = UPPER(?) AND id != ?').get(cleanUser, teacherId);
  if (dupUser) {
    res.status(409).json({ error: `Login ID "${cleanUser}" is already assigned to another account.` });
    return;
  }

  let nextWingId = target.wingId ? Number(target.wingId) : callerWingId;
  if (classIdNum) {
    const cls = db.prepare('SELECT id, wingId FROM classes WHERE id = ?').get(classIdNum) as
      | { id: number; wingId: number | null }
      | undefined;
    if (!cls) {
      res.status(404).json({ error: 'Selected homeroom class does not exist.' });
      return;
    }
    if (req.user!.role === 'WING_HEAD' && Number(cls.wingId) !== Number(callerWingId)) {
      res.status(403).json({ error: 'You can only assign a homeroom class belonging to your own Wing.' });
      return;
    }
    if (cls.wingId) nextWingId = cls.wingId;
  }

  db.exec('BEGIN TRANSACTION');
  try {
    db.prepare(`
      UPDATE users SET
        username = ?, fullName = ?, email = ?, phone = ?, status = ?,
        assignedClassId = ?, wingId = ?, designation = ?, department = ?,
        qualification = ?, address = ?, joiningDate = ?, notes = ?, mustChangePassword = ?
      WHERE id = ?
    `).run(
      cleanUser,
      cleanFullName,
      cleanEmail,
      cleanPhone,
      cleanStatus,
      classIdNum,
      nextWingId,
      cleanDesignation,
      cleanDepartment,
      cleanQualification,
      cleanAddress,
      cleanJoiningDate,
      cleanNotes,
      mustChangePwd,
      teacherId
    );

    if (cleanNewPass.length >= 4) {
      db.prepare('UPDATE users SET passwordHash = ? WHERE id = ?').run(hashPassword(cleanNewPass), teacherId);
    }

    db.prepare('UPDATE classes SET classTeacherId = NULL WHERE classTeacherId = ? AND id != ?').run(
      teacherId,
      classIdNum ?? -1
    );
    if (classIdNum) {
      db.prepare('UPDATE classes SET classTeacherId = ? WHERE id = ?').run(teacherId, classIdNum);
    }

    db.exec('COMMIT');
    logAudit(
      req.user!.username,
      req.user!.role,
      'TEACHER_UPDATED_BY_WING_HEAD',
      cleanUser,
      `Updated profile details for wing teacher ${cleanFullName}${cleanNewPass.length >= 4 ? ' + updated password' : ''}`
    );
    res.json({ ok: true, id: teacherId, username: cleanUser });
  } catch (err: any) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    res.status(400).json({ error: err?.message || 'Could not update teacher details.' });
  }
});

app.post('/api/wing-head/teachers/:id/credentials', requireAuth, requireRoles('WING_HEAD', 'ADMIN'), (req: AuthedRequest, res) => {
  const teacherId = Number(req.params.id);
  const access = verifyWingTeacherAccess(req, teacherId);
  if (!access.ok) {
    res.status(access.status).json({ error: access.error });
    return;
  }
  const { target } = access;
  const b = req.body || {};

  const cleanUser = String(b.username ?? target.username).trim();
  const newPass = String(b.newPassword ?? b.password ?? '').trim();
  const requirePwdChange = b.requirePasswordChange ?? b.mustChangePassword ? 1 : 0;

  if (!cleanUser) {
    res.status(400).json({ error: 'Teacher Login Username / School ID is required.' });
    return;
  }
  if (!/^[A-Za-z0-9_-]{3,40}$/.test(cleanUser)) {
    res.status(400).json({ error: 'Login Username must be 3–40 characters (letters, numbers, hyphens, or underscores).' });
    return;
  }
  const existingHasPassword = Boolean(target.passwordHash && target.passwordHash !== 'UNASSIGNED');
  if (!existingHasPassword && newPass.length < 4) {
    res.status(400).json({ error: 'Please enter a password of at least 4 characters to activate login.' });
    return;
  }
  if (newPass.length > 0 && newPass.length < 4) {
    res.status(400).json({ error: 'Password must be at least 4 characters long.' });
    return;
  }

  const dupUser = db.prepare('SELECT id FROM users WHERE UPPER(username) = UPPER(?) AND id != ?').get(cleanUser, teacherId);
  if (dupUser) {
    res.status(409).json({ error: `Login Username "${cleanUser}" is already in use.` });
    return;
  }

  db.exec('BEGIN TRANSACTION');
  try {
    if (newPass.length >= 4) {
      db.prepare('UPDATE users SET username = ?, passwordHash = ?, mustChangePassword = ?, status = \'ACTIVE\' WHERE id = ?').run(
        cleanUser,
        hashPassword(newPass),
        requirePwdChange,
        teacherId
      );
    } else {
      db.prepare('UPDATE users SET username = ?, mustChangePassword = ? WHERE id = ?').run(
        cleanUser,
        requirePwdChange,
        teacherId
      );
    }
    db.exec('COMMIT');
    logAudit(
      req.user!.username,
      req.user!.role,
      'TEACHER_CREDENTIALS_BY_WING_HEAD',
      cleanUser,
      `Wing Head assigned login credentials for ${target.fullName} (${cleanUser})`
    );
    res.json({ ok: true, id: teacherId, username: cleanUser, hasPassword: newPass.length >= 4 || existingHasPassword });
  } catch (err: any) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    res.status(400).json({ error: err?.message || 'Could not assign teacher login credentials.' });
  }
});

app.patch('/api/wing-head/teachers/:id/status', requireAuth, requireRoles('WING_HEAD', 'ADMIN'), (req: AuthedRequest, res) => {
  const teacherId = Number(req.params.id);
  const access = verifyWingTeacherAccess(req, teacherId);
  if (!access.ok) {
    res.status(access.status).json({ error: access.error });
    return;
  }
  const nextStatus = req.body?.status === 'DISABLED' ? 'DISABLED' : 'ACTIVE';
  db.prepare('UPDATE users SET status = ? WHERE id = ?').run(nextStatus, teacherId);
  logAudit(req.user!.username, req.user!.role, 'TEACHER_STATUS_BY_WING_HEAD', access.target.username, `Set account status to ${nextStatus}`);
  res.json({ ok: true, status: nextStatus });
});

app.delete('/api/wing-head/teachers/:id', requireAuth, requireRoles('WING_HEAD', 'ADMIN'), (req: AuthedRequest, res) => {
  const teacherId = Number(req.params.id);
  const access = verifyWingTeacherAccess(req, teacherId);
  if (!access.ok) {
    res.status(access.status).json({ error: access.error });
    return;
  }
  db.exec('BEGIN TRANSACTION');
  try {
    db.prepare('UPDATE classes SET classTeacherId = NULL WHERE classTeacherId = ?').run(teacherId);
    db.prepare('DELETE FROM class_subjects WHERE teacherId = ?').run(teacherId);
    db.prepare('DELETE FROM notifications WHERE userId = ?').run(teacherId);
    db.prepare('DELETE FROM users WHERE id = ?').run(teacherId);
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
  logAudit(req.user!.username, req.user!.role, 'TEACHER_DELETED_BY_WING_HEAD', access.target.username, `Removed faculty account ${access.target.fullName}`);
  res.json({ ok: true });
});

// ---------- Admin & Wing-Scoped Classes, Subjects, Teachers, Users ----------
app.get('/api/admin/classes', requireAuth, (req: AuthedRequest, res) => {
  const filterWingId =
    req.user!.role === 'WING_HEAD'
      ? req.user!.wingId ?? -1
      : req.query.wingId
      ? Number(req.query.wingId)
      : null;
  const where = filterWingId !== null ? 'WHERE c.wingId = ?' : '';
  const params = filterWingId !== null ? [filterWingId] : [];
  const rows = db
    .prepare(`
      SELECT c.*, w.name AS wingName, u.fullName AS classTeacherName, u.username AS classTeacherSchoolId,
             COUNT(s.id) AS studentCount,
             ROUND(AVG(s.attendanceRate), 1) AS avgAttendance,
             ROUND(AVG(s.avgScore), 1) AS avgScore
      FROM classes c
      LEFT JOIN wings w ON w.id = c.wingId
      LEFT JOIN users u ON u.id = c.classTeacherId
      LEFT JOIN students s ON s.classId = c.id
      ${where}
      GROUP BY c.id
      ORDER BY c.id
    `)
    .all(...params);
  res.json(rows);
});

app.post('/api/admin/classes', requireAuth, requireRoles('ADMIN', 'WING_HEAD'), (req: AuthedRequest, res) => {
  const cleanName = String(req.body?.name || '').trim();
  const cleanSection = String(req.body?.section || '').trim();
  const cleanRoom = String(req.body?.roomNumber || '101').trim() || '101';
  const teacherIdNum = req.body?.classTeacherId ? Number(req.body.classTeacherId) : null;
  const targetWingId =
    req.user!.role === 'WING_HEAD' ? req.user!.wingId : req.body?.wingId ? Number(req.body.wingId) : null;

  if (req.user!.role === 'WING_HEAD' && !targetWingId) {
    res.status(403).json({ error: 'No campus wing is assigned to your Wing Head account.' });
    return;
  }

  if (!cleanName || !cleanSection) {
    res.status(400).json({ error: 'Class Name and Section are required.' });
    return;
  }

  const duplicate = db
    .prepare('SELECT id, name, section FROM classes WHERE UPPER(TRIM(name)) = UPPER(?) AND UPPER(TRIM(section)) = UPPER(?)')
    .get(cleanName, cleanSection) as { id: number; name: string; section: string } | undefined;
  if (duplicate) {
    res.status(409).json({ error: `Class "${duplicate.name} - ${duplicate.section}" already exists.` });
    return;
  }

  try {
    db.exec('BEGIN TRANSACTION');
    const info = db
      .prepare('INSERT INTO classes (name, section, roomNumber, classTeacherId, wingId) VALUES (?, ?, ?, ?, ?)')
      .run(cleanName, cleanSection, cleanRoom, teacherIdNum, targetWingId);
    const newClassId = Number(info.lastInsertRowid);
    if (teacherIdNum) {
      db.prepare('UPDATE classes SET classTeacherId = NULL WHERE classTeacherId = ? AND id != ?').run(teacherIdNum, newClassId);
      db.prepare("UPDATE users SET assignedClassId = ? WHERE id = ? AND role = 'TEACHER'").run(newClassId, teacherIdNum);
    }
    db.exec('COMMIT');
    logAudit(req.user!.username, req.user!.role, 'CLASS_CREATED', `${cleanName} - ${cleanSection}`, `Created class section in wing #${targetWingId ?? 'none'}`);
    res.json({ id: newClassId, ok: true });
  } catch (err: any) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    const msg = String(err?.message || '');
    if (msg.includes('UNIQUE constraint failed')) {
      res.status(409).json({ error: `Class "${cleanName} - ${cleanSection}" already exists.` });
      return;
    }
    throw err;
  }
});

app.put('/api/admin/classes/:id', requireAuth, requireRoles('ADMIN', 'WING_HEAD'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT id, wingId FROM classes WHERE id = ?').get(id) as
    | { id: number; wingId: number | null }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Class not found.' });
    return;
  }
  if (req.user!.role === 'WING_HEAD' && existing.wingId !== req.user!.wingId) {
    res.status(403).json({ error: 'You can only edit classes and homeroom teachers belonging to your assigned Wing.' });
    return;
  }

  const cleanName = String(req.body?.name || '').trim();
  const cleanSection = String(req.body?.section || '').trim();
  const cleanRoom = String(req.body?.roomNumber || '101').trim() || '101';
  const teacherIdNum = req.body?.classTeacherId ? Number(req.body.classTeacherId) : null;
  const targetWingId =
    req.user!.role === 'WING_HEAD'
      ? req.user!.wingId
      : req.body?.wingId !== undefined
      ? req.body.wingId
        ? Number(req.body.wingId)
        : null
      : existing.wingId;

  if (!cleanName || !cleanSection) {
    res.status(400).json({ error: 'Class Name and Section are required.' });
    return;
  }

  const duplicate = db
    .prepare('SELECT id, name, section FROM classes WHERE UPPER(TRIM(name)) = UPPER(?) AND UPPER(TRIM(section)) = UPPER(?) AND id != ?')
    .get(cleanName, cleanSection, id) as { id: number; name: string; section: string } | undefined;
  if (duplicate) {
    res.status(409).json({ error: `Class "${duplicate.name} - ${duplicate.section}" already exists.` });
    return;
  }

  try {
    db.exec('BEGIN TRANSACTION');
    db.prepare('UPDATE classes SET name = ?, section = ?, roomNumber = ?, classTeacherId = ?, wingId = ? WHERE id = ?').run(
      cleanName,
      cleanSection,
      cleanRoom,
      teacherIdNum,
      targetWingId,
      id
    );
    db.prepare("UPDATE users SET assignedClassId = NULL WHERE assignedClassId = ? AND role = 'TEACHER'").run(id);
    if (teacherIdNum) {
      db.prepare('UPDATE classes SET classTeacherId = NULL WHERE classTeacherId = ? AND id != ?').run(teacherIdNum, id);
      db.prepare("UPDATE users SET assignedClassId = ? WHERE id = ? AND role = 'TEACHER'").run(id, teacherIdNum);
    }
    db.exec('COMMIT');
    logAudit(req.user!.username, req.user!.role, 'CLASS_UPDATED', `${cleanName} - ${cleanSection}`, `Updated class details / homeroom teacher`);
    res.json({ ok: true });
  } catch (err: any) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    const msg = String(err?.message || '');
    if (msg.includes('UNIQUE constraint failed')) {
      res.status(409).json({ error: `Class "${cleanName} - ${cleanSection}" already exists.` });
      return;
    }
    throw err;
  }
});

app.delete('/api/admin/classes/:id', requireAuth, requireRoles('ADMIN', 'WING_HEAD'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid class ID.' });
    return;
  }
  const existing = db.prepare('SELECT id, wingId FROM classes WHERE id = ?').get(id) as
    | { id: number; wingId: number | null }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Class not found.' });
    return;
  }
  if (req.user!.role === 'WING_HEAD' && existing.wingId !== req.user!.wingId) {
    res.status(403).json({ error: 'You can only delete empty classes belonging to your assigned Wing.' });
    return;
  }
  const stuCount = (db.prepare('SELECT COUNT(*) as cnt FROM students WHERE classId = ?').get(id) as { cnt: number }).cnt;
  if (stuCount > 0) {
    res.status(409).json({
      error: `Cannot delete this class while ${stuCount} student(s) are still enrolled in it. Reassign or remove those students first.`,
    });
    return;
  }
  db.exec('BEGIN TRANSACTION');
  try {
    db.prepare("UPDATE users SET assignedClassId = NULL WHERE assignedClassId = ? AND role = 'TEACHER'").run(id);
    db.prepare('DELETE FROM class_subjects WHERE classId = ?').run(id);
    db.prepare('DELETE FROM timetable WHERE classId = ?').run(id);
    db.prepare('DELETE FROM homework WHERE classId = ?').run(id);
    db.prepare('DELETE FROM notes WHERE classId = ?').run(id);
    db.prepare('DELETE FROM exams WHERE classId = ?').run(id);
    db.prepare('DELETE FROM classes WHERE id = ?').run(id);
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
  logAudit(req.user!.username, req.user!.role, 'CLASS_DELETED', `Class #${id}`, 'Deleted empty class section');
  res.json({ ok: true });
});

app.post('/api/admin/classes/bulk-delete', requireAuth, requireRoles('ADMIN', 'WING_HEAD'), (req: AuthedRequest, res) => {
  const ids = parseIdList(req.body?.ids);
  if (!ids) {
    res.status(400).json({ error: 'Select valid classes to delete.' });
    return;
  }
  let deletedCount = 0;
  let skippedWithStudents = 0;
  let skippedForbidden = 0;
  db.exec('BEGIN TRANSACTION');
  try {
    for (const id of ids) {
      if (req.user!.role === 'WING_HEAD') {
        const cls = db.prepare('SELECT wingId FROM classes WHERE id = ?').get(id) as { wingId: number | null } | undefined;
        if (!cls || cls.wingId !== req.user!.wingId) {
          skippedForbidden++;
          continue;
        }
      }
      const stuCount = (db.prepare('SELECT COUNT(*) as cnt FROM students WHERE classId = ?').get(id) as { cnt: number }).cnt;
      if (stuCount > 0) {
        skippedWithStudents++;
        continue;
      }
      db.prepare("UPDATE users SET assignedClassId = NULL WHERE assignedClassId = ? AND role = 'TEACHER'").run(id);
      db.prepare('DELETE FROM class_subjects WHERE classId = ?').run(id);
      db.prepare('DELETE FROM timetable WHERE classId = ?').run(id);
      db.prepare('DELETE FROM homework WHERE classId = ?').run(id);
      db.prepare('DELETE FROM notes WHERE classId = ?').run(id);
      db.prepare('DELETE FROM exams WHERE classId = ?').run(id);
      const info = db.prepare('DELETE FROM classes WHERE id = ?').run(id);
      deletedCount += Number(info.changes);
    }
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
  if (deletedCount === 0 && skippedForbidden > 0 && skippedWithStudents === 0) {
    res.status(403).json({ error: 'You can only delete classes inside your assigned Wing.' });
    return;
  }
  if (deletedCount === 0 && skippedWithStudents > 0) {
    res.status(409).json({
      error: `${skippedWithStudents} selected class(es) still have enrolled students and cannot be deleted.`,
    });
    return;
  }
  logAudit(req.user!.username, req.user!.role, 'CLASSES_BULK_DELETED', `${deletedCount} classes`, `Deleted ${deletedCount} classes (${skippedWithStudents} skipped with students)`);
  res.json({ ok: true, deletedCount, skippedWithStudents });
});

app.get('/api/admin/subjects', requireAuth, (_req, res) => {
  res.json(db.prepare('SELECT * FROM subjects ORDER BY id').all());
});

app.post('/api/admin/subjects', requireAuth, requireRoles('ADMIN'), (req, res) => {
  const cleanName = String(req.body?.name || '').trim();
  const cleanCode = String(req.body?.code || '').trim();
  const cleanDepartment = String(req.body?.department || 'General').trim() || 'General';
  if (!cleanName || !cleanCode) {
    res.status(400).json({ error: 'Subject Name and Code are required.' });
    return;
  }
  const duplicate = db.prepare('SELECT id, code FROM subjects WHERE UPPER(TRIM(code)) = UPPER(?)').get(cleanCode) as
    | { id: number; code: string }
    | undefined;
  if (duplicate) {
    res.status(409).json({ error: `Subject code "${duplicate.code}" already exists.` });
    return;
  }
  try {
    const info = db
      .prepare('INSERT INTO subjects (name, code, department) VALUES (?, ?, ?)')
      .run(cleanName, cleanCode, cleanDepartment);
    res.json({ id: Number(info.lastInsertRowid), ok: true });
  } catch (err: any) {
    const msg = String(err?.message || '');
    if (msg.includes('UNIQUE constraint failed')) {
      res.status(409).json({ error: `Subject code "${cleanCode}" already exists.` });
      return;
    }
    throw err;
  }
});

app.put('/api/admin/subjects/:id', requireAuth, requireRoles('ADMIN'), (req, res) => {
  const id = Number(req.params.id);
  const cleanName = String(req.body?.name || '').trim();
  const cleanCode = String(req.body?.code || '').trim();
  const cleanDepartment = String(req.body?.department || 'General').trim() || 'General';
  if (!cleanName || !cleanCode) {
    res.status(400).json({ error: 'Subject Name and Code are required.' });
    return;
  }
  const duplicate = db
    .prepare('SELECT id, code FROM subjects WHERE UPPER(TRIM(code)) = UPPER(?) AND id != ?')
    .get(cleanCode, id) as { id: number; code: string } | undefined;
  if (duplicate) {
    res.status(409).json({ error: `Subject code "${duplicate.code}" already exists.` });
    return;
  }
  try {
    db.prepare('UPDATE subjects SET name = ?, code = ?, department = ? WHERE id = ?').run(
      cleanName,
      cleanCode,
      cleanDepartment,
      id
    );
    res.json({ ok: true });
  } catch (err: any) {
    const msg = String(err?.message || '');
    if (msg.includes('UNIQUE constraint failed')) {
      res.status(409).json({ error: `Subject code "${cleanCode}" already exists.` });
      return;
    }
    throw err;
  }
});

app.delete('/api/admin/subjects/:id', requireAuth, requireRoles('ADMIN'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid subject ID.' });
    return;
  }
  db.exec('BEGIN TRANSACTION');
  try {
    db.prepare('DELETE FROM class_subjects WHERE subjectId = ?').run(id);
    db.prepare('DELETE FROM homework WHERE subjectId = ?').run(id);
    db.prepare('DELETE FROM notes WHERE subjectId = ?').run(id);
    db.prepare('DELETE FROM marks WHERE subjectId = ?').run(id);
    db.prepare('UPDATE exams SET subjectId = NULL WHERE subjectId = ?').run(id);
    db.prepare('DELETE FROM subjects WHERE id = ?').run(id);
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
  logAudit(req.user!.username, req.user!.role, 'SUBJECT_DELETED', `Subject #${id}`, 'Deleted academic subject');
  res.json({ ok: true });
});

app.post('/api/admin/subjects/bulk-delete', requireAuth, requireRoles('ADMIN'), (req: AuthedRequest, res) => {
  const ids = parseIdList(req.body?.ids);
  if (!ids) {
    res.status(400).json({ error: 'Select valid subjects to delete.' });
    return;
  }
  const ph = ids.map(() => '?').join(',');
  let deletedCount = 0;
  db.exec('BEGIN TRANSACTION');
  try {
    db.prepare(`DELETE FROM class_subjects WHERE subjectId IN (${ph})`).run(...ids);
    db.prepare(`DELETE FROM homework WHERE subjectId IN (${ph})`).run(...ids);
    db.prepare(`DELETE FROM notes WHERE subjectId IN (${ph})`).run(...ids);
    db.prepare(`DELETE FROM marks WHERE subjectId IN (${ph})`).run(...ids);
    db.prepare(`UPDATE exams SET subjectId = NULL WHERE subjectId IN (${ph})`).run(...ids);
    deletedCount = Number(db.prepare(`DELETE FROM subjects WHERE id IN (${ph})`).run(...ids).changes);
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
  logAudit(req.user!.username, req.user!.role, 'SUBJECTS_BULK_DELETED', `${deletedCount} subjects`, `Bulk deleted ${deletedCount} subjects`);
  res.json({ ok: true, deletedCount });
});

app.get('/api/admin/class-subjects', requireAuth, (req: AuthedRequest, res) => {
  const where = req.user!.role === 'WING_HEAD' ? 'WHERE c.wingId = ?' : '';
  const params = req.user!.role === 'WING_HEAD' ? [req.user!.wingId ?? -1] : [];
  const rows = db
    .prepare(`
      SELECT cs.id, cs.classId, c.wingId, w.name AS wingName, (c.name || ' - ' || c.section) AS className,
             cs.subjectId, s.name AS subjectName, s.code AS subjectCode,
             cs.teacherId, u.fullName AS teacherName, u.username AS teacherSchoolId
      FROM class_subjects cs
      JOIN classes c ON c.id = cs.classId
      LEFT JOIN wings w ON w.id = c.wingId
      JOIN subjects s ON s.id = cs.subjectId
      JOIN users u ON u.id = cs.teacherId
      ${where}
      ORDER BY cs.classId, s.name
    `)
    .all(...params);
  res.json(rows);
});

app.post('/api/admin/class-subjects', requireAuth, requireRoles('ADMIN', 'WING_HEAD'), (req: AuthedRequest, res) => {
  const { classId, subjectId, teacherId } = req.body;
  const clsIdNum = Number(classId);
  const subIdNum = Number(subjectId);
  const tchIdNum = Number(teacherId);
  const cls = db.prepare('SELECT id, wingId FROM classes WHERE id = ?').get(clsIdNum) as
    | { id: number; wingId: number | null }
    | undefined;
  if (!cls) {
    res.status(404).json({ error: 'Selected class not found.' });
    return;
  }
  if (req.user!.role === 'WING_HEAD' && cls.wingId !== req.user!.wingId) {
    res.status(403).json({ error: 'You can only assign subject teachers to classes inside your assigned Wing.' });
    return;
  }
  db.prepare('INSERT OR REPLACE INTO class_subjects (classId, subjectId, teacherId) VALUES (?, ?, ?)').run(
    clsIdNum,
    subIdNum,
    tchIdNum
  );
  logAudit(req.user!.username, req.user!.role, 'ALLOCATION_SAVED', `Class #${clsIdNum}`, `Assigned teacher #${tchIdNum} to subject #${subIdNum}`);
  res.json({ ok: true });
});

app.put('/api/admin/class-subjects/:id', requireAuth, requireRoles('ADMIN', 'WING_HEAD'), (req: AuthedRequest, res) => {
  const allocId = Number(req.params.id);
  const existing = db
    .prepare('SELECT cs.id, cs.classId, cs.subjectId, cs.teacherId, c.wingId FROM class_subjects cs JOIN classes c ON c.id = cs.classId WHERE cs.id = ?')
    .get(allocId) as { id: number; classId: number; subjectId: number; teacherId: number; wingId: number | null } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Allocation not found.' });
    return;
  }
  const clsIdNum = Number(req.body?.classId ?? existing.classId);
  const subIdNum = Number(req.body?.subjectId ?? existing.subjectId);
  const tchIdNum = Number(req.body?.teacherId ?? existing.teacherId);
  const targetCls = db.prepare('SELECT id, wingId FROM classes WHERE id = ?').get(clsIdNum) as
    | { id: number; wingId: number | null }
    | undefined;
  if (!targetCls) {
    res.status(404).json({ error: 'Selected class not found.' });
    return;
  }
  if (req.user!.role === 'WING_HEAD' && (existing.wingId !== req.user!.wingId || targetCls.wingId !== req.user!.wingId)) {
    res.status(403).json({ error: 'You can only edit subject allocations inside your assigned Wing.' });
    return;
  }
  try {
    db.prepare('UPDATE class_subjects SET classId = ?, subjectId = ?, teacherId = ? WHERE id = ?').run(
      clsIdNum,
      subIdNum,
      tchIdNum,
      allocId
    );
    logAudit(req.user!.username, req.user!.role, 'ALLOCATION_UPDATED', `Allocation #${allocId}`, `Updated Class #${clsIdNum}, Subject #${subIdNum}, Teacher #${tchIdNum}`);
    res.json({ ok: true });
  } catch (err: any) {
    res.status(409).json({ error: err?.message || 'Subject allocation conflict for this class.' });
  }
});

app.delete('/api/admin/class-subjects/:id', requireAuth, requireRoles('ADMIN', 'WING_HEAD'), (req: AuthedRequest, res) => {
  const allocId = Number(req.params.id);
  if (req.user!.role === 'WING_HEAD') {
    const row = db
      .prepare('SELECT c.wingId FROM class_subjects cs JOIN classes c ON c.id = cs.classId WHERE cs.id = ?')
      .get(allocId) as { wingId: number | null } | undefined;
    if (!row) {
      res.status(404).json({ error: 'Allocation not found.' });
      return;
    }
    if (row.wingId !== req.user!.wingId) {
      res.status(403).json({ error: 'You can only remove subject allocations inside your assigned Wing.' });
      return;
    }
  }
  db.prepare('DELETE FROM class_subjects WHERE id = ?').run(allocId);
  res.json({ ok: true });
});

app.post('/api/admin/class-subjects/bulk-delete', requireAuth, requireRoles('ADMIN', 'WING_HEAD'), (req: AuthedRequest, res) => {
  const ids = parseIdList(req.body?.ids);
  if (!ids) {
    res.status(400).json({ error: 'Select valid subject allocations to delete.' });
    return;
  }
  const ph = ids.map(() => '?').join(',');
  const info =
    req.user!.role === 'WING_HEAD'
      ? db
          .prepare(
            `DELETE FROM class_subjects WHERE id IN (${ph}) AND classId IN (SELECT id FROM classes WHERE wingId = ?)`
          )
          .run(...ids, req.user!.wingId ?? -1)
      : db.prepare(`DELETE FROM class_subjects WHERE id IN (${ph})`).run(...ids);
  logAudit(req.user!.username, req.user!.role, 'ALLOCATIONS_BULK_DELETED', `${info.changes} allocations`, `Bulk deleted ${info.changes} subject-teacher allocations`);
  res.json({ ok: true, deletedCount: info.changes });
});

app.get('/api/admin/enrollment-staff/next-id', requireAuth, requireRoles('ADMIN'), (_req, res) => {
  let num = 1;
  let candidateId = `ENR-${String(num).padStart(2, '0')}`;
  while (db.prepare('SELECT 1 FROM users WHERE UPPER(username) = UPPER(?)').get(candidateId)) {
    num += 1;
    candidateId = `ENR-${String(num).padStart(2, '0')}`;
  }
  res.json({ staffId: candidateId });
});

app.get('/api/admin/fee-staff/next-id', requireAuth, requireRoles('ADMIN'), (_req, res) => {
  let num = 1;
  let candidateId = `FEE-${String(num).padStart(2, '0')}`;
  while (db.prepare('SELECT 1 FROM users WHERE UPPER(username) = UPPER(?)').get(candidateId)) {
    num += 1;
    candidateId = `FEE-${String(num).padStart(2, '0')}`;
  }
  res.json({ staffId: candidateId });
});

app.get('/api/admin/users', requireAuth, requireRoles('ADMIN'), (req, res) => {
  const role = String(req.query.role || '').trim();
  const search = String(req.query.search || '').trim();
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(100, Math.max(10, Number(req.query.limit || 25)));
  const offset = (page - 1) * limit;

  const conds: string[] = [];
  const params: Array<string | number> = [];
  if (role && role !== 'ALL') {
    conds.push('u.role = ?');
    params.push(role);
  }
  if (search) {
    conds.push('(u.username LIKE ? OR u.fullName LIKE ? OR u.phone LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like);
  }
  const where = conds.length ? `WHERE ${conditionsJoin(conds)}` : '';
  const total = (db.prepare(`SELECT COUNT(*) as cnt FROM users u ${where}`).get(...params) as { cnt: number }).cnt;
  const users = db
    .prepare(`
      SELECT u.id, u.username, u.role, u.fullName, u.email, u.phone, u.assignedClassId, u.wingId, u.designation,
             u.department, u.qualification, u.address, u.joiningDate, u.notes, u.status, u.mustChangePassword, u.createdAt,
             CASE WHEN u.passwordHash IS NOT NULL AND u.passwordHash != '' AND u.passwordHash != 'UNASSIGNED' THEN 1 ELSE 0 END AS hasPassword,
             CASE WHEN c.id IS NOT NULL THEN (c.name || ' - ' || c.section) ELSE NULL END AS assignedClassName,
             w.name AS wingName,
             w.gradeRangeLabel AS wingGradeRange
      FROM users u
      LEFT JOIN classes c ON c.id = u.assignedClassId
      LEFT JOIN wings w ON w.id = u.wingId
      ${where}
      ORDER BY CASE u.role WHEN 'ADMIN' THEN 1 WHEN 'WING_HEAD' THEN 2 WHEN 'ENROLLMENT_STAFF' THEN 3 WHEN 'FEE_STAFF' THEN 4 WHEN 'TEACHER' THEN 5 ELSE 6 END, u.id ASC
      LIMIT ? OFFSET ?
    `)
    .all(...params, limit, offset);

  res.json({
    users: users.map((u: any) => ({
      ...u,
      hasPassword: Boolean(u.hasPassword),
      mustChangePassword: Boolean(u.mustChangePassword),
    })),
    total,
    page,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  });
});

function conditionsJoin(conds: string[]): string {
  return conds.join(' AND ');
}

const ALLOWED_USER_ROLES = new Set(['ADMIN', 'WING_HEAD', 'ENROLLMENT_STAFF', 'FEE_STAFF', 'TEACHER', 'STUDENT']);

app.post('/api/admin/users', requireAuth, requireRoles('ADMIN'), (req: AuthedRequest, res) => {
  const {
    username,
    role,
    fullName,
    email,
    phone,
    password,
    assignedClassId,
    wingId,
    designation,
    department,
    qualification,
    address,
    joiningDate,
    notes,
    requirePasswordChange,
  } = req.body;
  const cleanUser = String(username || '').trim();
  const cleanFullName = String(fullName || '').trim();
  const cleanRole = String(role || '').trim();
  const cleanPass = String(password || '').trim();
  const cleanDesignation = String(designation || '').trim();
  const wingIdNum = wingId ? Number(wingId) : null;
  const classIdNum = assignedClassId ? Number(assignedClassId) : null;

  if (!cleanUser || !cleanFullName || !ALLOWED_USER_ROLES.has(cleanRole)) {
    res.status(400).json({ error: 'Valid School ID / Username, Full Name, and Role are required.' });
    return;
  }
  if (!/^[A-Za-z0-9_-]{3,40}$/.test(cleanUser)) {
    res.status(400).json({ error: 'Username / Staff ID must be 3–40 characters (letters, numbers, hyphens, or underscores).' });
    return;
  }
  if (cleanPass.length < 4) {
    res.status(400).json({ error: 'Please assign a password (at least 4 characters).' });
    return;
  }
  const existing = db.prepare('SELECT id FROM users WHERE UPPER(username) = UPPER(?)').get(cleanUser);
  if (existing) {
    res.status(409).json({ error: `Account ID "${cleanUser}" already exists.` });
    return;
  }
  try {
    db.exec('BEGIN TRANSACTION');
    const info = db
      .prepare(`
        INSERT INTO users (
          username, role, fullName, email, phone, passwordHash, assignedClassId, wingId, designation,
          department, qualification, address, joiningDate, notes, status, mustChangePassword, createdAt
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?)
      `)
      .run(
        cleanUser,
        cleanRole,
        cleanFullName,
        String(email || '').trim(),
        String(phone || '').trim(),
        hashPassword(cleanPass),
        classIdNum,
        wingIdNum,
        cleanDesignation,
        String(department || '').trim(),
        String(qualification || '').trim(),
        String(address || '').trim(),
        String(joiningDate || '').trim(),
        String(notes || '').trim(),
        requirePasswordChange ? 1 : 0,
        new Date().toISOString()
      );
    const createdId = Number(info.lastInsertRowid);
    if (cleanRole === 'TEACHER' && classIdNum) {
      db.prepare('UPDATE classes SET classTeacherId = ? WHERE id = ?').run(createdId, classIdNum);
    }
    if (cleanRole === 'WING_HEAD' && wingIdNum) {
      db.prepare("UPDATE wings SET headUserId = ?, headDesignation = COALESCE(NULLIF(?, ''), headDesignation) WHERE id = ?").run(
        createdId,
        cleanDesignation,
        wingIdNum
      );
    }
    db.exec('COMMIT');
    logAudit(req.user!.username, req.user!.role, 'ACCOUNT_CREATED', cleanUser, `Created ${cleanRole} account for ${cleanFullName}`);
    res.json({ id: createdId, username: cleanUser, role: cleanRole, ok: true });
  } catch (err: any) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    res.status(400).json({ error: err.message || 'Username already exists' });
  }
});

app.put('/api/admin/users/:id', requireAuth, requireRoles('ADMIN'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db
    .prepare('SELECT * FROM users WHERE id = ?')
    .get(id) as
    | {
        id: number;
        username: string;
        role: string;
        fullName: string;
        email: string;
        phone: string;
        assignedClassId: number | null;
        wingId: number | null;
        designation: string;
        department: string;
        qualification: string;
        address: string;
        joiningDate: string;
        notes: string;
        status: string;
        mustChangePassword: number;
      }
    | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }

  const b = req.body || {};
  const cleanUser = String(b.username ?? existing.username).replace(/\s+/g, ' ').trim();
  const cleanFullName = String(b.fullName ?? existing.fullName).replace(/\s+/g, ' ').trim();
  const cleanRole = String(b.role ?? existing.role).trim();
  const cleanStatus = b.status === 'DISABLED' ? 'DISABLED' : b.status === 'ACTIVE' ? 'ACTIVE' : existing.status;
  const cleanEmail = String(b.email ?? existing.email ?? '').trim();
  const cleanPhone = String(b.phone ?? existing.phone ?? '').trim();
  const cleanDesignation = String(b.designation ?? existing.designation ?? '').trim();
  const cleanDepartment = String(b.department ?? existing.department ?? '').trim();
  const cleanQualification = String(b.qualification ?? existing.qualification ?? '').trim();
  const cleanAddress = String(b.address ?? existing.address ?? '').trim();
  const cleanJoiningDate = String(b.joiningDate ?? existing.joiningDate ?? '').trim();
  const cleanNotes = String(b.notes ?? existing.notes ?? '').trim();
  const classIdNum =
    b.assignedClassId !== undefined ? (b.assignedClassId ? Number(b.assignedClassId) : null) : existing.assignedClassId;
  const wingIdNum = b.wingId !== undefined ? (b.wingId ? Number(b.wingId) : null) : existing.wingId;
  const mustChangePwd =
    b.mustChangePassword !== undefined ? (b.mustChangePassword ? 1 : 0) : existing.mustChangePassword ? 1 : 0;
  const cleanNewPass = b.newPassword !== undefined ? String(b.newPassword || '').trim() : '';

  if (!cleanUser || !cleanFullName || !ALLOWED_USER_ROLES.has(cleanRole)) {
    res.status(400).json({ error: 'Valid Username, Full Name, and Role are required.' });
    return;
  }
  const userIdPattern = cleanRole === 'STUDENT' || existing.role === 'STUDENT'
    ? /^[A-Za-z0-9][A-Za-z0-9 _/-]{2,39}$/
    : /^[A-Za-z0-9_-]{3,40}$/;
  if (!userIdPattern.test(cleanUser)) {
    res.status(400).json({ error: 'Username / Login ID must be 3–40 characters (letters, numbers, hyphens, underscores, or student admission symbols).' });
    return;
  }
  if (cleanNewPass.length > 0 && cleanNewPass.length < 2) {
    res.status(400).json({ error: 'New password must be at least 2 characters long (or leave blank to keep current).' });
    return;
  }
  if (id === req.user!.id && (cleanRole !== 'ADMIN' || cleanStatus !== 'ACTIVE')) {
    res.status(400).json({ error: 'You cannot disable or change the role of your own active administrator account.' });
    return;
  }

  const dupUser = db
    .prepare('SELECT id FROM users WHERE UPPER(username) = UPPER(?) AND id != ?')
    .get(cleanUser, id);
  if (dupUser) {
    res.status(409).json({ error: `Account Login ID "${cleanUser}" is already in use.` });
    return;
  }

  if (classIdNum) {
    const clsExists = db.prepare('SELECT id FROM classes WHERE id = ?').get(classIdNum);
    if (!clsExists) {
      res.status(400).json({ error: 'Selected Assigned Class does not exist.' });
      return;
    }
  }
  if (wingIdNum) {
    const wingExists = db.prepare('SELECT id FROM wings WHERE id = ?').get(wingIdNum);
    if (!wingExists) {
      res.status(400).json({ error: 'Selected Campus Wing does not exist.' });
      return;
    }
  }

  db.exec('BEGIN TRANSACTION');
  try {
    db.prepare(`
      UPDATE users SET
        username = ?, role = ?, fullName = ?, email = ?, phone = ?, status = ?,
        assignedClassId = ?, wingId = ?, designation = ?, department = ?,
        qualification = ?, address = ?, joiningDate = ?, notes = ?, mustChangePassword = ?
      WHERE id = ?
    `).run(
      cleanUser,
      cleanRole,
      cleanFullName,
      cleanEmail,
      cleanPhone,
      cleanStatus,
      classIdNum,
      wingIdNum,
      cleanDesignation,
      cleanDepartment,
      cleanQualification,
      cleanAddress,
      cleanJoiningDate,
      cleanNotes,
      mustChangePwd,
      id
    );

    if (cleanNewPass.length >= 4) {
      db.prepare('UPDATE users SET passwordHash = ? WHERE id = ?').run(hashPassword(cleanNewPass), id);
    }

    // Keep homeroom class assignment 1-to-1 synced for TEACHER accounts
    db.prepare('UPDATE classes SET classTeacherId = NULL WHERE classTeacherId = ? AND id != ?').run(
      id,
      cleanRole === 'TEACHER' && classIdNum ? classIdNum : -1
    );
    if (cleanRole === 'TEACHER' && classIdNum) {
      db.prepare('UPDATE classes SET classTeacherId = ? WHERE id = ?').run(id, classIdNum);
    }

    // Keep Campus Wing head linkage synced for WING_HEAD accounts
    db.prepare('UPDATE wings SET headUserId = NULL WHERE headUserId = ? AND id != ?').run(
      id,
      cleanRole === 'WING_HEAD' && wingIdNum ? wingIdNum : -1
    );
    if (cleanRole === 'WING_HEAD' && wingIdNum) {
      db.prepare("UPDATE wings SET headUserId = ?, headDesignation = COALESCE(NULLIF(?, ''), headDesignation) WHERE id = ?").run(
        id,
        cleanDesignation,
        wingIdNum
      );
    }

    // If editing a linked STUDENT portal account, sync School ID / Name / Portal status & record class change if changed
    if (existing.role === 'STUDENT' || cleanRole === 'STUDENT') {
      const stu = db
        .prepare('SELECT id, classId FROM students WHERE UPPER(schoolId) = UPPER(?)')
        .get(existing.username) as { id: number; classId: number } | undefined;
      if (stu) {
        if (cleanUser.toUpperCase() !== existing.username.toUpperCase()) {
          const dupStuId = db
            .prepare('SELECT id FROM students WHERE UPPER(schoolId) = UPPER(?) AND id != ?')
            .get(cleanUser, stu.id);
          if (dupStuId) {
            throw new HttpStatusError(409, `Student School ID "${cleanUser}" already exists.`);
          }
        }
        if (classIdNum && classIdNum !== stu.classId) {
          shiftStudentClassInTx({
            studentId: stu.id,
            targetClassId: classIdNum,
            autoRoll: true,
            reason: 'Account Class Reassignment',
            notes: 'Updated via Portal Account Editor',
            actorUsername: req.user!.username,
            actorRole: req.user!.role,
          });
        }
        db.prepare('UPDATE students SET schoolId = ?, fullName = ?, portalEnabled = ? WHERE id = ?').run(
          cleanUser,
          cleanFullName,
          cleanStatus === 'ACTIVE' ? 1 : 0,
          stu.id
        );
      }
    }

    db.exec('COMMIT');
  } catch (err: any) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    const status = err instanceof HttpStatusError ? err.status : 400;
    res.status(status).json({ error: err?.message || 'Could not update account details.' });
    return;
  }

  logAudit(
    req.user!.username,
    req.user!.role,
    'ACCOUNT_UPDATED',
    cleanUser,
    `Updated full account profile for ${cleanFullName} (${cleanRole})${cleanNewPass.length >= 4 ? ' + password reset' : ''}`
  );
  res.json({ ok: true });
});

app.patch('/api/admin/users/:id/status', requireAuth, requireRoles('ADMIN'), (req, res) => {
  const { status } = req.body;
  db.prepare('UPDATE users SET status = ? WHERE id = ?').run(status, Number(req.params.id));
  res.json({ ok: true });
});

app.post('/api/admin/users/:id/reset-password', requireAuth, requireRoles('ADMIN'), (req: AuthedRequest, res) => {
  const newPass = String(req.body?.newPassword || '').trim();
  const requirePwdChange = req.body?.requirePasswordChange ? 1 : 0;
  if (newPass.length < 4) {
    res.status(400).json({ error: 'Please enter a password of at least 4 characters.' });
    return;
  }
  const target = db.prepare('SELECT id, username FROM users WHERE id = ?').get(Number(req.params.id)) as { id: number; username: string } | undefined;
  if (!target) {
    res.status(404).json({ error: 'User account not found.' });
    return;
  }
  db.prepare('UPDATE users SET passwordHash = ?, mustChangePassword = ? WHERE id = ?').run(
    hashPassword(newPass),
    requirePwdChange,
    target.id
  );
  logAudit(req.user!.username, req.user!.role, 'PASSWORD_ASSIGNED', target.username, `Admin assigned portal password for ${target.username}`);
  res.json({ ok: true });
});

app.delete('/api/admin/users/:id', requireAuth, requireRoles('ADMIN'), (req: AuthedRequest, res) => {
  const targetId = Number(req.params.id);
  if (targetId === req.user!.id) {
    res.status(400).json({ error: 'You cannot delete your own active administrator account.' });
    return;
  }
  const target = db.prepare('SELECT username, role FROM users WHERE id = ?').get(targetId) as { username: string; role: string } | undefined;
  if (!target) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }
  db.exec('BEGIN TRANSACTION');
  try {
    db.prepare('UPDATE classes SET classTeacherId = NULL WHERE classTeacherId = ?').run(targetId);
    db.prepare('UPDATE wings SET headUserId = NULL WHERE headUserId = ?').run(targetId);
    db.prepare('DELETE FROM class_subjects WHERE teacherId = ?').run(targetId);
    db.prepare('DELETE FROM parent_links WHERE parentUserId = ?').run(targetId);
    db.prepare('DELETE FROM notifications WHERE userId = ?').run(targetId);
    db.prepare('DELETE FROM users WHERE id = ?').run(targetId);
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
  logAudit(req.user!.username, req.user!.role, 'ACCOUNT_DELETED', target.username, `Removed ${target.role} account`);
  res.json({ ok: true });
});

app.post('/api/admin/users/bulk-delete', requireAuth, requireRoles('ADMIN'), (req: AuthedRequest, res) => {
  const ids = parseIdList(req.body?.ids);
  if (!ids) {
    res.status(400).json({ error: 'Select between 1 and 500 valid accounts to delete.' });
    return;
  }
  const filteredIds = ids.filter((id) => id !== req.user!.id);
  if (filteredIds.length === 0) {
    res.status(400).json({ error: 'You cannot delete your own active administrator account.' });
    return;
  }
  const ph = filteredIds.map(() => '?').join(',');
  let deletedCount = 0;
  db.exec('BEGIN TRANSACTION');
  try {
    db.prepare(`UPDATE classes SET classTeacherId = NULL WHERE classTeacherId IN (${ph})`).run(...filteredIds);
    db.prepare(`UPDATE wings SET headUserId = NULL WHERE headUserId IN (${ph})`).run(...filteredIds);
    db.prepare(`DELETE FROM class_subjects WHERE teacherId IN (${ph})`).run(...filteredIds);
    db.prepare(`DELETE FROM parent_links WHERE parentUserId IN (${ph})`).run(...filteredIds);
    db.prepare(`DELETE FROM notifications WHERE userId IN (${ph})`).run(...filteredIds);
    deletedCount = Number(db.prepare(`DELETE FROM users WHERE id IN (${ph})`).run(...filteredIds).changes);
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
  logAudit(
    req.user!.username,
    req.user!.role,
    'ACCOUNTS_BULK_DELETED',
    `${deletedCount} accounts`,
    `Bulk removed ${deletedCount} portal user accounts`
  );
  res.json({ ok: true, deletedCount, skippedSelf: ids.length !== filteredIds.length });
});

app.get('/api/admin/audit-logs', requireAuth, requireRoles('ADMIN'), (req, res) => {
  const q = String(req.query.q || '').trim();
  const rows = q
    ? db
        .prepare('SELECT * FROM audit_logs WHERE actorUsername LIKE ? OR action LIKE ? OR details LIKE ? ORDER BY id DESC LIMIT 100')
        .all(`%${q}%`, `%${q}%`, `%${q}%`)
    : db.prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 100').all();
  res.json(rows);
});

function checkWingClassAccess(
  req: AuthedRequest,
  classId: number | null
): { ok: true } | { ok: false; status: number; error: string } {
  if (req.user!.role === 'WING_HEAD') {
    const wingId = resolveCallerWingId(req);
    if (!wingId) {
      return { ok: false, status: 403, error: 'No Wing is assigned to your Wing Head account.' };
    }
    if (!classId || !Number.isInteger(classId) || classId <= 0) {
      return { ok: false, status: 400, error: 'Please select a class belonging to your assigned Wing.' };
    }
    const cls = db.prepare('SELECT wingId FROM classes WHERE id = ?').get(classId) as { wingId: number | null } | undefined;
    if (!cls) {
      return { ok: false, status: 404, error: 'Class not found.' };
    }
    if (Number(cls.wingId) !== Number(wingId)) {
      return { ok: false, status: 403, error: 'You can only manage records for classes inside your assigned Wing.' };
    }
  }
  return { ok: true };
}

// ---------- Teacher Dashboard, Attendance, Marks, CSV, Remarks, Activities ----------
app.get('/api/teacher/dashboard', requireAuth, requireRoles('TEACHER', 'ADMIN'), (req: AuthedRequest, res) => {
  const classId = req.user!.role === 'TEACHER'
    ? (req.user!.assignedClassId || 1)
    : Number(req.query.classId || req.user!.assignedClassId || 1);
  const classInfo = db.prepare('SELECT id, name, section, roomNumber FROM classes WHERE id = ?').get(classId) as any;
  const studentRows = db
    .prepare(`
      SELECT s.*, (c.name || ' - ' || c.section) AS className,
             CASE WHEN u.passwordHash IS NOT NULL AND u.passwordHash != '' AND u.passwordHash != 'UNASSIGNED' THEN 1 ELSE 0 END AS hasPortalPassword,
             COALESCE(u.status, 'NONE') AS portalAccountStatus,
             COALESCE(u.mustChangePassword, 0) AS mustChangePassword
      FROM students s
      JOIN classes c ON c.id = s.classId
      LEFT JOIN users u ON UPPER(u.username) = UPPER(s.schoolId) AND u.role = 'STUDENT'
      WHERE (s.classId = ? OR EXISTS (SELECT 1 FROM student_class_history h WHERE h.studentId = s.id AND (h.fromClassId = ? OR h.toClassId = ?)))
      ORDER BY CASE WHEN s.classId = ? THEN 0 ELSE 1 END ASC, s.rollNumber ASC
    `)
    .all(classId, classId, classId, classId) as Array<any>;
  const students = annotateStudentsWithShift(
    studentRows.map((r: any) => ({
      ...r,
      portalEnabled: Boolean(r.portalEnabled),
      hasPortalPassword: Boolean(r.hasPortalPassword),
      mustChangePassword: Boolean(r.mustChangePassword),
      portalAccountStatus: r.portalAccountStatus || 'NONE',
    })),
    classId
  );
  const marks = db
    .prepare(`
      SELECT m.*, s.schoolId AS studentSchoolId, s.fullName AS studentName,
             (c.name || ' - ' || c.section) AS className,
             sub.name AS subjectName, ex.title AS examTitle
      FROM marks m
      JOIN students s ON s.id = m.studentId
      JOIN classes c ON c.id = s.classId
      JOIN subjects sub ON sub.id = m.subjectId
      JOIN exams ex ON ex.id = m.examId
      WHERE (s.classId = ? OR EXISTS (SELECT 1 FROM student_class_history h WHERE h.studentId = s.id AND (h.fromClassId = ? OR h.toClassId = ?)))
      ORDER BY m.id DESC
      LIMIT 60
    `)
    .all(classId, classId, classId);
  const homework = db
    .prepare(`
      SELECT h.*, sub.name AS subjectName
      FROM homework h
      JOIN subjects sub ON sub.id = h.subjectId
      WHERE h.classId = ?
      ORDER BY h.id DESC
    `)
    .all(classId);
  const notices = db.prepare('SELECT * FROM notices ORDER BY pinned DESC, id DESC LIMIT 6').all();
  const allocations = db
    .prepare(`
      SELECT cs.*, (c.name || ' - ' || c.section) AS className, sub.name AS subjectName, sub.code AS subjectCode
      FROM class_subjects cs
      JOIN classes c ON c.id = cs.classId
      JOIN subjects sub ON sub.id = cs.subjectId
      WHERE cs.teacherId = ? OR cs.classId = ?
    `)
    .all(req.user!.id, classId);

  res.json({ classInfo, students, marks, homework, notices, allocations });
});

app.get('/api/teacher/students', requireAuth, requireRoles('TEACHER', 'ADMIN'), (req: AuthedRequest, res) => {
  const classId = req.user!.role === 'TEACHER'
    ? (req.user!.assignedClassId || 1)
    : req.query.classId ? Number(req.query.classId) : req.user!.assignedClassId || 1;
  const studentRows = db
    .prepare(`
      SELECT s.*, (c.name || ' - ' || c.section) AS className,
             CASE WHEN u.passwordHash IS NOT NULL AND u.passwordHash != '' AND u.passwordHash != 'UNASSIGNED' THEN 1 ELSE 0 END AS hasPortalPassword,
             COALESCE(u.status, 'NONE') AS portalAccountStatus,
             COALESCE(u.mustChangePassword, 0) AS mustChangePassword
      FROM students s
      JOIN classes c ON c.id = s.classId
      LEFT JOIN users u ON UPPER(u.username) = UPPER(s.schoolId) AND u.role = 'STUDENT'
      WHERE (s.classId = ? OR EXISTS (SELECT 1 FROM student_class_history h WHERE h.studentId = s.id AND (h.fromClassId = ? OR h.toClassId = ?)))
      ORDER BY CASE WHEN s.classId = ? THEN 0 ELSE 1 END ASC, s.rollNumber ASC
    `)
    .all(classId, classId, classId, classId) as Array<any>;
  res.json(
    annotateStudentsWithShift(
      studentRows.map((r: any) => ({
        ...r,
        portalEnabled: Boolean(r.portalEnabled),
        hasPortalPassword: Boolean(r.hasPortalPassword),
        mustChangePassword: Boolean(r.mustChangePassword),
        portalAccountStatus: r.portalAccountStatus || 'NONE',
      })),
      classId
    )
  );
});

app.get('/api/teacher/attendance', requireAuth, requireRoles('TEACHER', 'ADMIN'), (req: AuthedRequest, res) => {
  const classId = req.user!.role === 'TEACHER'
    ? (req.user!.assignedClassId || 1)
    : Number(req.query.classId || req.user!.assignedClassId || 1);
  const date = String(req.query.date || new Date().toISOString().slice(0, 10));
  const rawRoster = db
    .prepare(`
      SELECT s.id AS id, s.id AS studentId, s.classId AS classId, s.classId AS currentClassId,
             (c.name || ' - ' || c.section) AS className,
             s.schoolId AS studentSchoolId, s.fullName AS studentName, s.rollNumber,
             COALESCE(a.status, 'Present') AS status, COALESCE(a.note, '') AS note
      FROM students s
      JOIN classes c ON c.id = s.classId
      LEFT JOIN attendance a ON a.studentId = s.id AND a.date = ?
      WHERE (s.classId = ? OR EXISTS (SELECT 1 FROM student_class_history h WHERE h.studentId = s.id AND (h.fromClassId = ? OR h.toClassId = ?)))
      ORDER BY CASE WHEN s.classId = ? THEN 0 ELSE 1 END ASC, s.rollNumber ASC
    `)
    .all(date, classId, classId, classId, classId) as Array<any>;
  const roster = annotateStudentsWithShift(rawRoster, classId);
  res.json({ classId, date, roster });
});

app.post('/api/teacher/attendance', requireAuth, requireRoles('TEACHER', 'ADMIN'), (req: AuthedRequest, res) => {
  const { classId, date, records } = req.body as {
    classId: number;
    date: string;
    records: Array<{ studentId: number; status: string; note?: string }>;
  };
  if (!Array.isArray(records) || records.length === 0) {
    res.status(400).json({ error: 'Provide attendance records to save.' });
    return;
  }
  const getStudentClass = db.prepare('SELECT id, classId FROM students WHERE id = ?');
  for (const r of records) {
    const sid = Number(r.studentId);
    if (!Number.isInteger(sid) || sid <= 0 || !getStudentClass.get(sid)) {
      res.status(400).json({ error: 'Invalid student ID in attendance records.' });
      return;
    }
    if (req.user!.role === 'TEACHER' && !canAccessStudent(req.user!, sid)) {
      res.status(403).json({ error: 'You can only mark attendance for students linked to your class.' });
      return;
    }
  }
  const upsert = db.prepare(`
    INSERT INTO attendance (studentId, classId, date, status, note)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(studentId, date) DO UPDATE SET status = excluded.status, note = excluded.note
  `);
  const findStudentUser = db.prepare(`
    SELECT u.id
    FROM students s
    JOIN users u ON UPPER(u.username) = UPPER(s.schoolId) AND u.role = 'STUDENT'
    WHERE s.id = ?
  `);
  const notify = db.prepare(`
    INSERT INTO notifications (userId, title, body, category, targetTab, isRead, createdAt)
    VALUES (?, ?, ?, 'Attendance', 'attendance', 0, ?)
  `);
  const now = new Date().toISOString();

  db.exec('BEGIN TRANSACTION');
  try {
    for (const r of records) {
      const stu = getStudentClass.get(Number(r.studentId)) as { id: number; classId: number };
      upsert.run(Number(r.studentId), stu.classId || Number(classId), date, r.status, r.note || '');
      if (r.status === 'Absent' || r.status === 'Late') {
        const stuUser = findStudentUser.get(Number(r.studentId)) as { id: number } | undefined;
        if (stuUser) {
          notify.run(
            stuUser.id,
            `Attendance Alert (${r.status})`,
            `Marked ${r.status} on ${date}${r.note ? ` · ${r.note}` : ''}`,
            now
          );
        }
      }
    }
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }

  logAudit(req.user!.username, req.user!.role, 'ATTENDANCE_SAVED', `Class ${classId} · ${date}`, `Saved ${records.length} attendance entries`);
  res.json({ ok: true });
});

// Bulk attendance import (CSV / TSV / XLSX) from inside the student portal preview
app.post(
  '/api/teacher/students/:id/attendance/import',
  requireAuth,
  requireRoles('TEACHER', 'ADMIN', 'WING_HEAD'),
  (req: AuthedRequest, res) => {
    const studentId = Number(req.params.id);
    if (req.user!.role !== 'ADMIN' && !canAccessStudent(req.user!, studentId)) {
      res.status(403).json({ error: 'You are not authorized to import attendance for this student.' });
      return;
    }
    const student = db
      .prepare('SELECT id, schoolId, classId, fullName FROM students WHERE id = ?')
      .get(studentId) as { id: number; schoolId: string; classId: number; fullName: string } | undefined;
    if (!student) {
      res.status(404).json({ error: 'Student not found.' });
      return;
    }

    const fileName = String(req.body?.fileName || 'attendance.csv');
    const base64 = String(req.body?.contentBase64 || '');
    if (!base64) {
      res.status(400).json({ error: 'No file content was provided.' });
      return;
    }
    if (base64.length > 20 * 1024 * 1024) {
      res.status(400).json({ error: 'Attendance file is too large (20 MB limit).' });
      return;
    }

    let parsed;
    try {
      parsed = parseAttendanceFile(Buffer.from(base64, 'base64'), fileName);
    } catch (e) {
      res.status(400).json({ error: e instanceof Error ? e.message : 'Could not read the uploaded file.' });
      return;
    }
    if (parsed.rows.length === 0) {
      res.status(400).json({
        error: 'No valid attendance rows found. The file needs Date, Status and Note columns.',
        errors: parsed.errors,
      });
      return;
    }

    const upsert = db.prepare(`
      INSERT INTO attendance (studentId, classId, date, status, note)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(studentId, date) DO UPDATE SET status = excluded.status, note = excluded.note
    `);
    const findStudentUser = db.prepare(`
      SELECT u.id FROM students s
      JOIN users u ON UPPER(u.username) = UPPER(s.schoolId) AND u.role = 'STUDENT'
      WHERE s.id = ?
    `);
    const notify = db.prepare(`
      INSERT INTO notifications (userId, title, body, category, targetTab, isRead, createdAt)
      VALUES (?, ?, ?, 'Attendance', 'attendance', 0, ?)
    `);
    const now = new Date().toISOString();

    db.exec('BEGIN TRANSACTION');
    try {
      for (const r of parsed.rows) {
        upsert.run(studentId, student.classId, r.date, r.status, r.note);
        if (r.status === 'Absent' || r.status === 'Late') {
          const stuUser = findStudentUser.get(studentId) as { id: number } | undefined;
          if (stuUser) {
            notify.run(
              stuUser.id,
              `Attendance Alert (${r.status})`,
              `Marked ${r.status} on ${r.date}${r.note ? ` · ${r.note}` : ''}`,
              now
            );
          }
        }
      }
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }

    logAudit(
      req.user!.username,
      req.user!.role,
      'ATTENDANCE_IMPORTED',
      `${student.fullName} (${student.schoolId})`,
      `Imported ${parsed.rows.length} attendance rows from ${fileName} (${parsed.format})`
    );
    res.json({
      ok: true,
      imported: parsed.rows.length,
      skipped: parsed.skipped,
      errors: parsed.errors,
      format: parsed.format,
    });
  }
);

// Class-wide attendance import for the teacher's attendance register.
// File columns: Student (School ID / Student ID / Roll No / Name), Date, Status, Note.
app.post(
  '/api/teacher/attendance/import',
  requireAuth,
  requireRoles('TEACHER', 'ADMIN', 'WING_HEAD'),
  (req: AuthedRequest, res) => {
    const requestedClassId = Number(req.body?.classId || req.user!.assignedClassId || 0);
    const classId =
      req.user!.role === 'TEACHER' ? Number(req.user!.assignedClassId || requestedClassId) : requestedClassId;
    if (!Number.isInteger(classId) || classId <= 0) {
      res.status(400).json({ error: 'A valid class is required for class-wide attendance import.' });
      return;
    }

    const roster = db
      .prepare(`
        SELECT s.id, s.schoolId, s.rollNumber, s.fullName
        FROM students s
        WHERE s.classId = ? OR EXISTS (
          SELECT 1 FROM student_class_history h
          WHERE h.studentId = s.id AND (h.fromClassId = ? OR h.toClassId = ?)
        )
      `)
      .all(classId, classId, classId) as Array<{
      id: number;
      schoolId: string;
      rollNumber: number;
      fullName: string;
    }>;

    const byKey = new Map<string, (typeof roster)[number]>();
    const addKey = (key: unknown, st: (typeof roster)[number]) => {
      const v = String(key ?? '').trim();
      if (v && !byKey.has(v)) byKey.set(v, st);
    };
    for (const st of roster) {
      addKey(st.schoolId, st);
      addKey(st.schoolId.toUpperCase(), st);
      addKey(st.id, st);
      addKey(st.rollNumber, st);
      addKey(String(st.rollNumber).padStart(2, '0'), st);
      addKey(st.fullName, st);
      addKey(st.fullName.toUpperCase(), st);
    }

    const fileName = String(req.body?.fileName || 'attendance.csv');
    const base64 = String(req.body?.contentBase64 || '');
    if (!base64) {
      res.status(400).json({ error: 'No file content was provided.' });
      return;
    }
    if (base64.length > 20 * 1024 * 1024) {
      res.status(400).json({ error: 'Attendance file is too large (20 MB limit).' });
      return;
    }

    let parsed;
    try {
      parsed = parseClassAttendanceFile(Buffer.from(base64, 'base64'), fileName);
    } catch (e) {
      res.status(400).json({ error: e instanceof Error ? e.message : 'Could not read the uploaded file.' });
      return;
    }
    if (parsed.rows.length === 0) {
      res.status(400).json({
        error: 'No valid attendance rows found. The file needs Student, Date, Status and Note columns.',
        errors: parsed.errors,
      });
      return;
    }

    const upsert = db.prepare(`
      INSERT INTO attendance (studentId, classId, date, status, note)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(studentId, date) DO UPDATE SET status = excluded.status, note = excluded.note
    `);
    const findStudentUser = db.prepare(`
      SELECT u.id FROM students s
      JOIN users u ON UPPER(u.username) = UPPER(s.schoolId) AND u.role = 'STUDENT'
      WHERE s.id = ?
    `);
    const notify = db.prepare(`
      INSERT INTO notifications (userId, title, body, category, targetTab, isRead, createdAt)
      VALUES (?, ?, ?, 'Attendance', 'attendance', 0, ?)
    `);
    const now = new Date().toISOString();
    const unmatched: string[] = [];
    const importedDates = new Set<string>();
    let imported = 0;

    db.exec('BEGIN TRANSACTION');
    try {
      for (const r of parsed.rows) {
        const st = byKey.get(r.studentKey.trim()) || byKey.get(r.studentKey.trim().toUpperCase());
        if (!st) {
          if (unmatched.length < 20) unmatched.push(r.studentKey);
          continue;
        }
        if (req.user!.role !== 'ADMIN' && !canAccessStudent(req.user!, st.id)) continue;
        importedDates.add(r.date);
        const studentClass = (
          db.prepare('SELECT classId FROM students WHERE id = ?').get(st.id) as { classId: number } | undefined
        )?.classId || classId;
        upsert.run(st.id, studentClass, r.date, r.status, r.note);
        imported++;
        if (r.status === 'Absent' || r.status === 'Late') {
          const stuUser = findStudentUser.get(st.id) as { id: number } | undefined;
          if (stuUser) {
            notify.run(
              stuUser.id,
              `Attendance Alert (${r.status})`,
              `Marked ${r.status} on ${r.date}${r.note ? ` · ${r.note}` : ''}`,
              now
            );
          }
        }
      }
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }

    logAudit(
      req.user!.username,
      req.user!.role,
      'ATTENDANCE_IMPORTED_CLASS',
      `Class ${classId}`,
      `Imported ${imported} attendance rows from ${fileName} (${parsed.format})`
    );
    const sortedDates = Array.from(importedDates).sort();
    res.json({
      ok: true,
      imported,
      skipped: parsed.skipped,
      unmatched,
      errors: parsed.errors,
      format: parsed.format,
      dateRange: sortedDates.length ? { from: sortedDates[0], to: sortedDates[sortedDates.length - 1] } : null,
    });
  }
);

app.get('/api/teacher/marks', requireAuth, requireRoles('TEACHER', 'ADMIN'), (req: AuthedRequest, res) => {
  const classId = req.user!.role === 'TEACHER'
    ? (req.user!.assignedClassId || 1)
    : Number(req.query.classId || req.user!.assignedClassId || 1);
  const subjectId = req.query.subjectId ? Number(req.query.subjectId) : null;
  const examId = req.query.examId ? Number(req.query.examId) : null;
  const conds = ['(s.classId = ? OR EXISTS (SELECT 1 FROM student_class_history h WHERE h.studentId = s.id AND (h.fromClassId = ? OR h.toClassId = ?)))'];
  const params: Array<number> = [classId, classId, classId];
  if (subjectId) {
    conds.push('m.subjectId = ?');
    params.push(subjectId);
  }
  if (examId) {
    conds.push('m.examId = ?');
    params.push(examId);
  }
  const rows = db
    .prepare(`
      SELECT m.*, s.classId AS studentClassId, (c.name || ' - ' || c.section) AS className,
             s.schoolId AS studentSchoolId, s.fullName AS studentName,
             sub.name AS subjectName, ex.title AS examTitle
      FROM marks m
      JOIN students s ON s.id = m.studentId
      JOIN classes c ON c.id = s.classId
      JOIN subjects sub ON sub.id = m.subjectId
      JOIN exams ex ON ex.id = m.examId
      WHERE ${conds.join(' AND ')}
      ORDER BY CASE WHEN s.classId = ? THEN 0 ELSE 1 END ASC, s.rollNumber ASC, m.id DESC
    `)
    .all(...params, classId) as Array<any>;
  const annotated = annotateStudentsWithShift(
    rows.map((r) => ({ ...r, id: Number(r.studentId), markId: Number(r.id), classId: Number(r.studentClassId) })),
    classId
  ).map((r) => ({
    ...r,
    id: r.markId,
  }));
  res.json(annotated);
});

app.post('/api/teacher/marks', requireAuth, requireRoles('TEACHER', 'ADMIN'), (req: AuthedRequest, res) => {
  const { studentId, subjectId, examId, marksObtained, maxMarks, remark } = req.body;
  const sid = Number(studentId);
  if (!Number.isInteger(sid) || sid <= 0) {
    res.status(400).json({ error: 'Valid studentId is required.' });
    return;
  }
  if (req.user!.role === 'TEACHER' && !canAccessStudent(req.user!, sid)) {
    res.status(403).json({ error: 'You can only enter marks for students linked to your class.' });
    return;
  }
  const pct = (Number(marksObtained) / Math.max(1, Number(maxMarks))) * 100;
  const grade = computeGrade(pct);
  db.prepare(`
    INSERT INTO marks (studentId, subjectId, examId, marksObtained, maxMarks, grade, remark, enteredBy, createdAt)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(studentId, subjectId, examId) DO UPDATE SET
      marksObtained = excluded.marksObtained,
      maxMarks = excluded.maxMarks,
      grade = excluded.grade,
      remark = excluded.remark
  `).run(sid, Number(subjectId), Number(examId), Number(marksObtained), Number(maxMarks), grade, remark || '', req.user!.id, new Date().toISOString());
  logAudit(req.user!.username, req.user!.role, 'MARKS_SAVED', `Student #${sid}`, `Entered ${marksObtained}/${maxMarks} (${grade})`);
  res.json({ ok: true, grade });
});

app.delete('/api/teacher/marks/:id', requireAuth, requireRoles('TEACHER', 'ADMIN'), (req: AuthedRequest, res) => {
  const markId = Number(req.params.id);
  const existing = db.prepare('SELECT id, studentId FROM marks WHERE id = ?').get(markId) as { id: number; studentId: number } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Mark record not found.' });
    return;
  }
  if (req.user!.role === 'TEACHER' && !canAccessStudent(req.user!, existing.studentId)) {
    res.status(403).json({ error: 'You are not authorized to delete marks for this student.' });
    return;
  }
  db.prepare('DELETE FROM marks WHERE id = ?').run(markId);
  logAudit(req.user!.username, req.user!.role, 'MARK_DELETED', `Mark #${markId}`, 'Deleted student mark record');
  res.json({ ok: true });
});

app.post('/api/teacher/marks/bulk-delete', requireAuth, requireRoles('TEACHER', 'ADMIN'), (req: AuthedRequest, res) => {
  const ids = parseIdList(req.body?.ids);
  if (!ids) {
    res.status(400).json({ error: 'Select valid mark records to delete.' });
    return;
  }
  const ph = ids.map(() => '?').join(',');
  if (req.user!.role === 'TEACHER') {
    const linked = db.prepare(`SELECT DISTINCT studentId FROM marks WHERE id IN (${ph})`).all(...ids) as Array<{ studentId: number }>;
    for (const row of linked) {
      if (!canAccessStudent(req.user!, row.studentId)) {
        res.status(403).json({ error: 'Selection includes marks for a student outside your authorized classes.' });
        return;
      }
    }
  }
  const info = db.prepare(`DELETE FROM marks WHERE id IN (${ph})`).run(...ids);
  logAudit(req.user!.username, req.user!.role, 'MARKS_BULK_DELETED', `${info.changes} marks`, `Bulk deleted ${info.changes} mark records`);
  res.json({ ok: true, deletedCount: info.changes });
});

app.post('/api/teacher/marks/csv', requireAuth, requireRoles('TEACHER', 'ADMIN'), (req: AuthedRequest, res) => {
  const { rows } = req.body as {
    rows: Array<{ studentSchoolId: string; subjectName: string; examTitle: string; marks: number; maxMarks: number; remark?: string }>;
  };
  let imported = 0;
  const now = new Date().toISOString();
  db.exec('BEGIN TRANSACTION');
  try {
    for (const r of rows) {
      const st = db.prepare('SELECT id FROM students WHERE UPPER(schoolId) = UPPER(?)').get(r.studentSchoolId.trim()) as { id: number } | undefined;
      if (st && req.user!.role === 'TEACHER' && !canAccessStudent(req.user!, st.id)) {
        continue;
      }
      const sub = db.prepare('SELECT id FROM subjects WHERE LOWER(name) LIKE LOWER(?)').get(`%${r.subjectName.trim()}%`) as { id: number } | undefined;
      let ex = db.prepare('SELECT id FROM exams WHERE LOWER(title) LIKE LOWER(?)').get(`%${r.examTitle.trim()}%`) as { id: number } | undefined;
      if (!ex && r.examTitle.trim()) {
        const exRes = db.prepare("INSERT INTO exams (title, date, startTime, durationMin, roomHall, maxMarks) VALUES (?, '2026-12-10', '09:00 AM', 180, 'Main Hall', ?)").run(
          r.examTitle.trim(),
          Number(r.maxMarks || 100)
        );
        ex = { id: Number(exRes.lastInsertRowid) };
      }
      if (st && sub && ex) {
        const pct = (Number(r.marks) / Math.max(1, Number(r.maxMarks))) * 100;
        db.prepare(`
          INSERT INTO marks (studentId, subjectId, examId, marksObtained, maxMarks, grade, remark, enteredBy, createdAt)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(studentId, subjectId, examId) DO UPDATE SET
            marksObtained = excluded.marksObtained, maxMarks = excluded.maxMarks, grade = excluded.grade, remark = excluded.remark
        `).run(st.id, sub.id, ex.id, Number(r.marks), Number(r.maxMarks), computeGrade(pct), r.remark || '', req.user!.id, now);
        imported++;
      }
    }
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
  logAudit(req.user!.username, req.user!.role, 'CSV_MARKS_IMPORTED', `${imported} records`, `Bulk imported ${imported} student marks via CSV`);
  res.json({ ok: true, imported });
});

app.post('/api/teacher/remarks', requireAuth, requireRoles('TEACHER', 'ADMIN'), (req: AuthedRequest, res) => {
  const { studentId, category, priority, note } = req.body;
  const sid = Number(studentId);
  if (!Number.isInteger(sid) || sid <= 0) {
    res.status(400).json({ error: 'Valid studentId is required.' });
    return;
  }
  if (req.user!.role === 'TEACHER' && !canAccessStudent(req.user!, sid)) {
    res.status(403).json({ error: 'You are not authorized to add remarks for this student.' });
    return;
  }
  db.prepare(`
    INSERT INTO remarks (studentId, teacherId, teacherName, category, priority, note, createdAt)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(sid, req.user!.id, req.user!.fullName, category || 'Academic', priority || 'Medium Priority', note, new Date().toISOString());
  res.json({ ok: true });
});

app.delete('/api/teacher/remarks/:id', requireAuth, requireRoles('TEACHER', 'ADMIN'), (req: AuthedRequest, res) => {
  const remarkId = Number(req.params.id);
  const existing = db.prepare('SELECT id, studentId FROM remarks WHERE id = ?').get(remarkId) as { id: number; studentId: number } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Remark not found.' });
    return;
  }
  if (req.user!.role === 'TEACHER' && !canAccessStudent(req.user!, existing.studentId)) {
    res.status(403).json({ error: 'You are not authorized to delete remarks for this student.' });
    return;
  }
  db.prepare('DELETE FROM remarks WHERE id = ?').run(remarkId);
  logAudit(req.user!.username, req.user!.role, 'REMARK_DELETED', `Remark #${remarkId}`, 'Deleted teacher remark');
  res.json({ ok: true });
});

// ---------- Chronosphere Student Performance Feedback ----------
const VALID_CHRONO_PROFICIENCY = ['Emerging', 'Developing', 'Proficient', 'Exemplary'] as const;

app.get('/api/teacher/chronosphere-feedback', requireAuth, requireRoles('TEACHER', 'ADMIN'), (req: AuthedRequest, res) => {
  const classIdParam = req.user!.role === 'TEACHER'
    ? (req.user!.assignedClassId || null)
    : req.query.classId
    ? Number(req.query.classId)
    : (req.user!.assignedClassId || null);
  const labTrack = String(req.query.labTrack || '').trim();
  const studentIdParam = req.query.studentId ? Number(req.query.studentId) : null;

  const conds: string[] = ['1=1'];
  const params: Array<string | number> = [];
  if (classIdParam && Number.isInteger(classIdParam) && classIdParam > 0) {
    conds.push('(s.classId = ? OR EXISTS (SELECT 1 FROM student_class_history h WHERE h.studentId = s.id AND (h.fromClassId = ? OR h.toClassId = ?)))');
    params.push(classIdParam, classIdParam, classIdParam);
  }
  if (labTrack) {
    conds.push('cf.labTrack = ?');
    params.push(labTrack);
  }
  if (studentIdParam && Number.isInteger(studentIdParam) && studentIdParam > 0) {
    conds.push('cf.studentId = ?');
    params.push(studentIdParam);
  }

  const items = db
    .prepare(`
      SELECT cf.*,
             s.schoolId AS studentSchoolId,
             s.fullName AS studentName,
             s.rollNumber AS rollNumber,
             (c.name || ' - ' || c.section) AS className
      FROM chronosphere_feedback cf
      JOIN students s ON s.id = cf.studentId
      JOIN classes c ON c.id = s.classId
      WHERE ${conds.join(' AND ')}
      ORDER BY cf.id DESC
      LIMIT 250
    `)
    .all(...params);

  const rawStudents =
    classIdParam && Number.isInteger(classIdParam) && classIdParam > 0
      ? db
          .prepare(`
            SELECT s.id, s.schoolId, s.fullName, s.rollNumber, s.classId, (c.name || ' - ' || c.section) AS className
            FROM students s
            JOIN classes c ON c.id = s.classId
            WHERE (s.classId = ? OR EXISTS (SELECT 1 FROM student_class_history h WHERE h.studentId = s.id AND (h.fromClassId = ? OR h.toClassId = ?)))
            ORDER BY CASE WHEN s.classId = ? THEN 0 ELSE 1 END ASC, s.rollNumber ASC, s.fullName ASC
          `)
          .all(classIdParam, classIdParam, classIdParam, classIdParam) as Array<any>
      : db
          .prepare(`
            SELECT s.id, s.schoolId, s.fullName, s.rollNumber, s.classId, (c.name || ' - ' || c.section) AS className
            FROM students s
            JOIN classes c ON c.id = s.classId
            ORDER BY c.id ASC, s.rollNumber ASC
            LIMIT 250
          `)
          .all() as Array<any>;
  const students = annotateStudentsWithShift(rawStudents, classIdParam);

  res.json({ items, students });
});

app.post('/api/teacher/chronosphere-feedback', requireAuth, requireRoles('TEACHER', 'ADMIN'), (req: AuthedRequest, res) => {
  const b = req.body as Record<string, unknown>;
  const studentId = Number(b.studentId);
  if (!Number.isInteger(studentId) || studentId <= 0) {
    res.status(400).json({ error: 'Please select a valid enrolled student.' });
    return;
  }
  const st = db.prepare('SELECT id, schoolId, fullName FROM students WHERE id = ?').get(studentId) as
    | { id: number; schoolId: string; fullName: string }
    | undefined;
  if (!st) {
    res.status(404).json({ error: 'Student not found.' });
    return;
  }
  if (req.user!.role === 'TEACHER' && !canAccessStudent(req.user!, studentId)) {
    res.status(403).json({ error: 'You are not authorized to publish Chronosphere feedback for this student.' });
    return;
  }

  const labTrack = String(b.labTrack || 'AI & Machine Learning').trim().slice(0, 120);
  const termLabel = String(b.termLabel || 'Term 1 · 2026-27').trim().slice(0, 80);
  const projectTitle = String(b.projectTitle || '').trim().slice(0, 180);
  const mentorComment = String(b.mentorComment || '').trim().slice(0, 1500);
  if (!projectTitle || !mentorComment) {
    res.status(400).json({ error: 'Project / module title and mentor feedback are required.' });
    return;
  }

  const clampInt = (val: unknown, min: number, max: number, def: number) => {
    const n = Math.round(Number(val));
    if (!Number.isFinite(n)) return def;
    return Math.min(max, Math.max(min, n));
  };

  const technicalScore = clampInt(b.technicalScore, 0, 100, 85);
  const codingRating = clampInt(b.codingRating, 1, 5, 4);
  const roboticsRating = clampInt(b.roboticsRating, 1, 5, 4);
  const innovationRating = clampInt(b.innovationRating, 1, 5, 4);
  const rawProf = String(b.proficiencyLevel || '').trim();
  const proficiencyLevel = (VALID_CHRONO_PROFICIENCY as readonly string[]).includes(rawProf)
    ? rawProf
    : technicalScore >= 90
    ? 'Exemplary'
    : technicalScore >= 75
    ? 'Proficient'
    : technicalScore >= 55
    ? 'Developing'
    : 'Emerging';
  const strengths = String(b.strengths || '').trim().slice(0, 600);
  const areasToImprove = String(b.areasToImprove || '').trim().slice(0, 600);
  const now = new Date().toISOString();

  const info = db
    .prepare(`
      INSERT INTO chronosphere_feedback (
        studentId, teacherId, teacherName, labTrack, termLabel, projectTitle,
        technicalScore, codingRating, roboticsRating, innovationRating, proficiencyLevel,
        strengths, areasToImprove, mentorComment, createdAt, updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      studentId,
      req.user!.id,
      req.user!.fullName,
      labTrack,
      termLabel,
      projectTitle,
      technicalScore,
      codingRating,
      roboticsRating,
      innovationRating,
      proficiencyLevel,
      strengths,
      areasToImprove,
      mentorComment,
      now,
      now
    );

  // Notify student portal user
  const notifyStmt = db.prepare(`
    INSERT INTO notifications (userId, title, body, category, targetTab, isRead, createdAt)
    VALUES (?, ?, ?, 'Chronosphere', 'chronosphere', 0, ?)
  `);
  const studentPortalUser = db
    .prepare("SELECT id FROM users WHERE UPPER(username) = UPPER(?) AND role = 'STUDENT'")
    .get(st.schoolId) as { id: number } | undefined;
  if (studentPortalUser) {
    notifyStmt.run(
      studentPortalUser.id,
      `Chronosphere Feedback · ${labTrack}`,
      `${projectTitle}: ${technicalScore}/100 (${proficiencyLevel}) by ${req.user!.fullName}`,
      now
    );
  }

  logAudit(
    req.user!.username,
    req.user!.role,
    'CHRONOSPHERE_FEEDBACK_CREATED',
    `${st.schoolId} · ${labTrack}`,
    `Logged Chronosphere score ${technicalScore}/100 (${proficiencyLevel}) for "${projectTitle}"`
  );

  res.status(201).json({ id: Number(info.lastInsertRowid), ok: true });
});

app.put('/api/teacher/chronosphere-feedback/:id', requireAuth, requireRoles('TEACHER', 'ADMIN'), (req: AuthedRequest, res) => {
  const feedbackId = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM chronosphere_feedback WHERE id = ?').get(feedbackId) as any;
  if (!existing) {
    res.status(404).json({ error: 'Chronosphere feedback entry not found.' });
    return;
  }
  if (req.user!.role === 'TEACHER' && !canAccessStudent(req.user!, Number(existing.studentId))) {
    res.status(403).json({ error: 'You are not authorized to edit Chronosphere feedback for this student.' });
    return;
  }

  const b = req.body as Record<string, unknown>;
  const labTrack = String(b.labTrack || existing.labTrack).trim().slice(0, 120);
  const termLabel = String(b.termLabel || existing.termLabel).trim().slice(0, 80);
  const projectTitle = String(b.projectTitle || existing.projectTitle).trim().slice(0, 180);
  const mentorComment = String(b.mentorComment || existing.mentorComment).trim().slice(0, 1500);
  if (!projectTitle || !mentorComment) {
    res.status(400).json({ error: 'Project title and mentor feedback are required.' });
    return;
  }

  const clampInt = (val: unknown, min: number, max: number, def: number) => {
    const n = Math.round(Number(val));
    if (!Number.isFinite(n)) return def;
    return Math.min(max, Math.max(min, n));
  };

  const technicalScore = clampInt(b.technicalScore ?? existing.technicalScore, 0, 100, existing.technicalScore);
  const codingRating = clampInt(b.codingRating ?? existing.codingRating, 1, 5, existing.codingRating);
  const roboticsRating = clampInt(b.roboticsRating ?? existing.roboticsRating, 1, 5, existing.roboticsRating);
  const innovationRating = clampInt(b.innovationRating ?? existing.innovationRating, 1, 5, existing.innovationRating);
  const rawProf = String(b.proficiencyLevel || existing.proficiencyLevel).trim();
  const proficiencyLevel = (VALID_CHRONO_PROFICIENCY as readonly string[]).includes(rawProf)
    ? rawProf
    : existing.proficiencyLevel;
  const strengths = String(b.strengths ?? existing.strengths).trim().slice(0, 600);
  const areasToImprove = String(b.areasToImprove ?? existing.areasToImprove).trim().slice(0, 600);
  const now = new Date().toISOString();

  db.prepare(`
    UPDATE chronosphere_feedback
    SET labTrack = ?, termLabel = ?, projectTitle = ?,
        technicalScore = ?, codingRating = ?, roboticsRating = ?, innovationRating = ?,
        proficiencyLevel = ?, strengths = ?, areasToImprove = ?, mentorComment = ?, updatedAt = ?
    WHERE id = ?
  `).run(
    labTrack,
    termLabel,
    projectTitle,
    technicalScore,
    codingRating,
    roboticsRating,
    innovationRating,
    proficiencyLevel,
    strengths,
    areasToImprove,
    mentorComment,
    now,
    feedbackId
  );

  logAudit(
    req.user!.username,
    req.user!.role,
    'CHRONOSPHERE_FEEDBACK_UPDATED',
    `Feedback #${feedbackId}`,
    `Updated Chronosphere evaluation (${labTrack} · ${technicalScore}/100)`
  );
  res.json({ ok: true });
});

app.delete('/api/teacher/chronosphere-feedback/:id', requireAuth, requireRoles('TEACHER', 'ADMIN'), (req: AuthedRequest, res) => {
  const feedbackId = Number(req.params.id);
  const existing = db.prepare('SELECT id, studentId, projectTitle FROM chronosphere_feedback WHERE id = ?').get(feedbackId) as any;
  if (!existing) {
    res.status(404).json({ error: 'Chronosphere feedback entry not found.' });
    return;
  }
  if (req.user!.role === 'TEACHER' && !canAccessStudent(req.user!, Number(existing.studentId))) {
    res.status(403).json({ error: 'You are not authorized to delete Chronosphere feedback for this student.' });
    return;
  }
  db.prepare('DELETE FROM chronosphere_feedback WHERE id = ?').run(feedbackId);
  logAudit(req.user!.username, req.user!.role, 'CHRONOSPHERE_FEEDBACK_DELETED', `Feedback #${feedbackId}`, `Deleted "${existing.projectTitle}"`);
  res.json({ ok: true });
});

app.post('/api/teacher/chronosphere-feedback/bulk-delete', requireAuth, requireRoles('TEACHER', 'ADMIN'), (req: AuthedRequest, res) => {
  const ids = parseIdList((req.body as any)?.ids);
  if (!ids) {
    res.status(400).json({ error: 'Provide a valid list of feedback IDs to delete.' });
    return;
  }
  if (req.user!.role === 'TEACHER') {
    const ph = ids.map(() => '?').join(',');
    const linked = db.prepare(`SELECT DISTINCT studentId FROM chronosphere_feedback WHERE id IN (${ph})`).all(...ids) as Array<{ studentId: number }>;
    for (const row of linked) {
      if (!canAccessStudent(req.user!, Number(row.studentId))) {
        res.status(403).json({ error: 'Selection includes Chronosphere evaluations for unauthorized students.' });
        return;
      }
    }
  }
  const del = db.prepare('DELETE FROM chronosphere_feedback WHERE id = ?');
  db.exec('BEGIN TRANSACTION');
  try {
    for (const id of ids) del.run(id);
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
  logAudit(req.user!.username, req.user!.role, 'CHRONOSPHERE_FEEDBACK_BULK_DELETED', `${ids.length} entries`, `Bulk deleted ${ids.length} Chronosphere feedback record(s)`);
  res.json({ ok: true, deletedCount: ids.length });
});

app.post('/api/teacher/students/:id/activities', requireAuth, requireRoles('TEACHER', 'ADMIN'), (req: AuthedRequest, res) => {
  const studentId = Number(req.params.id);
  if (req.user!.role === 'TEACHER' && !canAccessStudent(req.user!, studentId)) {
    res.status(403).json({ error: 'You are not authorized to add activities for this student.' });
    return;
  }
  const { title, date, description, mediaUrl, mediaType } = req.body;
  db.prepare(`
    INSERT INTO activities (studentId, title, date, description, mediaUrl, mediaType, uploadedBy)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    studentId,
    title,
    date || new Date().toISOString().slice(0, 10),
    description,
    mediaUrl || '/src/assets/images/gallery_science_fair_1796037003790.jpg',
    mediaType || 'image',
    req.user!.fullName
  );
  res.json({ ok: true });
});

app.delete('/api/teacher/activities/:id', requireAuth, requireRoles('TEACHER', 'ADMIN'), (req: AuthedRequest, res) => {
  const activityId = Number(req.params.id);
  const existing = db.prepare('SELECT id, studentId FROM activities WHERE id = ?').get(activityId) as { id: number; studentId: number } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Activity not found.' });
    return;
  }
  if (req.user!.role === 'TEACHER' && !canAccessStudent(req.user!, existing.studentId)) {
    res.status(403).json({ error: 'You are not authorized to delete activities for this student.' });
    return;
  }
  db.prepare('DELETE FROM activities WHERE id = ?').run(activityId);
  logAudit(req.user!.username, req.user!.role, 'ACTIVITY_DELETED', `Activity #${activityId}`, 'Deleted student activity item');
  res.json({ ok: true });
});

// ---------- Student Performance Videos (Teacher uploads · Student watches & downloads) ----------
app.get('/api/students/:id/performance-videos', requireAuth, (req: AuthedRequest, res) => {
  const studentId = Number(req.params.id);
  if (!canAccessStudent(req.user!, studentId)) {
    res.status(403).json({ error: 'You are not authorized to view this student record.' });
    return;
  }
  const videos = db
    .prepare('SELECT * FROM performance_videos WHERE studentId = ? ORDER BY date DESC, id DESC')
    .all(studentId);
  res.json({ videos });
});

app.post(
  '/api/teacher/students/:id/performance-videos',
  requireAuth,
  requireRoles('TEACHER', 'ADMIN', 'WING_HEAD'),
  (req: AuthedRequest, res) => {
    const studentId = Number(req.params.id);
    if (req.user!.role !== 'ADMIN' && !canAccessStudent(req.user!, studentId)) {
      res.status(403).json({ error: 'You are not authorized to add performance videos for this student.' });
      return;
    }
    const student = db
      .prepare('SELECT id, classId, fullName, schoolId FROM students WHERE id = ?')
      .get(studentId) as { id: number; classId: number; fullName: string; schoolId: string } | undefined;
    if (!student) {
      res.status(404).json({ error: 'Student not found.' });
      return;
    }

    const title = String(req.body?.title || '').trim();
    const description = String(req.body?.description || '').trim();
    const mediaUrl = String(req.body?.mediaUrl || '').trim();
    const webUrl = String(req.body?.webUrl || '').trim();
    const mediaType = String(req.body?.mediaType || 'video').trim().toLowerCase();
    const fileName = String(req.body?.fileName || '').trim();
    const mimeType = String(req.body?.mimeType || '').trim();
    const sizeBytes = Number(req.body?.sizeBytes || 0) || 0;
    const date = String(req.body?.date || '').trim() || new Date().toISOString().slice(0, 10);

    if (!title) {
      res.status(400).json({ error: 'A performance video title is required.' });
      return;
    }
    const isPortalFile = mediaUrl.startsWith('/api/files/') || mediaUrl.startsWith('/api/media/');
    const looksLikeVideo =
      mediaType === 'video' ||
      mimeType.toLowerCase().startsWith('video/') ||
      /\.(mp4|webm|mov|mkv|avi)$/i.test(fileName || mediaUrl);
    const hasFile = Boolean(mediaUrl);
    const hasWebLink = /^https?:\/\/\S+$/i.test(webUrl);
    if (hasFile && (!isPortalFile || !looksLikeVideo)) {
      res.status(400).json({ error: 'Upload a video file (MP4/WebM/MOV) before publishing the performance video.' });
      return;
    }
    if (webUrl && !hasWebLink) {
      res.status(400).json({ error: 'Enter a valid video web link starting with http:// or https://.' });
      return;
    }
    if (!hasFile && !hasWebLink) {
      res.status(400).json({ error: 'Upload a video file or enter a video web link before publishing.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const info = db
      .prepare(
        `INSERT INTO performance_videos
           (studentId, classId, title, description, date, mediaUrl, webUrl, mediaType, fileName, mimeType, sizeBytes, uploadedBy, uploadedById, createdAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'video', ?, ?, ?, ?, ?, ?)`
      )
      .run(
        studentId,
        student.classId,
        title,
        description,
        date,
        hasFile ? mediaUrl : '',
        hasWebLink ? webUrl : '',
        fileName,
        mimeType || 'video/mp4',
        sizeBytes,
        req.user!.fullName,
        req.user!.id,
        nowIso
      );

    const studentPortalUser = db
      .prepare("SELECT id FROM users WHERE UPPER(username) = UPPER(?) AND role = 'STUDENT'")
      .get(student.schoolId) as { id: number } | undefined;
    if (studentPortalUser) {
      db.prepare(`
        INSERT INTO notifications (userId, title, body, category, targetTab, isRead, createdAt)
        VALUES (?, ?, ?, 'Performance', 'performance-videos', 0, ?)
      `).run(
        studentPortalUser.id,
        `New Performance Video · ${title}`,
        `${req.user!.fullName} uploaded a new performance video for you. Watch & download it from Performance Videos.`,
        nowIso
      );
    }

    logAudit(
      req.user!.username,
      req.user!.role,
      'PERFORMANCE_VIDEO_ADDED',
      `${student.fullName} (${student.schoolId})`,
      `Uploaded performance video "${title}" (${mediaUrl})`
    );

    res.json({ ok: true, id: Number(info.lastInsertRowid) });
  }
);

app.put(
  '/api/teacher/performance-videos/:id',
  requireAuth,
  requireRoles('TEACHER', 'ADMIN', 'WING_HEAD'),
  (req: AuthedRequest, res) => {
    const videoId = Number(req.params.id);
    const existing = db
      .prepare('SELECT * FROM performance_videos WHERE id = ?')
      .get(videoId) as any;
    if (!existing) {
      res.status(404).json({ error: 'Performance video not found.' });
      return;
    }
    if (req.user!.role !== 'ADMIN' && !canAccessStudent(req.user!, existing.studentId)) {
      res.status(403).json({ error: 'You are not authorized to edit this performance video.' });
      return;
    }

    const title = String(req.body?.title ?? existing.title).trim();
    const description = String(req.body?.description ?? existing.description).trim();
    const date = String(req.body?.date ?? existing.date).trim() || existing.date;
    const mediaUrl = String(req.body?.mediaUrl ?? existing.mediaUrl ?? '').trim();
    const webUrl = String(req.body?.webUrl ?? existing.webUrl ?? '').trim();
    const fileName = String(req.body?.fileName ?? existing.fileName ?? '').trim();
    const mimeType = String(req.body?.mimeType ?? existing.mimeType ?? 'video/mp4').trim();
    const sizeBytes = Number(req.body?.sizeBytes ?? existing.sizeBytes ?? 0) || 0;

    if (!title) {
      res.status(400).json({ error: 'A performance video title is required.' });
      return;
    }
    const isPortalFile = mediaUrl.startsWith('/api/files/') || mediaUrl.startsWith('/api/media/');
    const looksLikeVideo =
      mimeType.toLowerCase().startsWith('video/') ||
      /\.(mp4|webm|mov|mkv|avi)$/i.test(fileName || mediaUrl);
    const hasFile = Boolean(mediaUrl);
    const hasWebLink = /^https?:\/\/\S+$/i.test(webUrl);
    if (hasFile && (!isPortalFile || !looksLikeVideo)) {
      res.status(400).json({ error: 'Upload a video file (MP4/WebM/MOV) before saving the performance video.' });
      return;
    }
    if (webUrl && !hasWebLink) {
      res.status(400).json({ error: 'Enter a valid video web link starting with http:// or https://.' });
      return;
    }
    if (!hasFile && !hasWebLink) {
      res.status(400).json({ error: 'Keep a video file or a video web link before saving.' });
      return;
    }

    db.prepare(
      `UPDATE performance_videos
         SET title = ?, description = ?, date = ?, mediaUrl = ?, webUrl = ?,
             fileName = ?, mimeType = ?, sizeBytes = ?
       WHERE id = ?`
    ).run(title, description, date, mediaUrl, webUrl, fileName, mimeType, sizeBytes, videoId);

    logAudit(
      req.user!.username,
      req.user!.role,
      'PERFORMANCE_VIDEO_UPDATED',
      `Performance Video #${videoId}`,
      `Updated performance video "${title}"`
    );
    res.json({ ok: true });
  }
);

app.delete(
  '/api/teacher/performance-videos/:id',
  requireAuth,
  requireRoles('TEACHER', 'ADMIN', 'WING_HEAD'),
  (req: AuthedRequest, res) => {
    const videoId = Number(req.params.id);
    const existing = db
      .prepare('SELECT id, studentId, title FROM performance_videos WHERE id = ?')
      .get(videoId) as { id: number; studentId: number; title: string } | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Performance video not found.' });
      return;
    }
    if (req.user!.role !== 'ADMIN' && !canAccessStudent(req.user!, existing.studentId)) {
      res.status(403).json({ error: 'You are not authorized to delete this performance video.' });
      return;
    }
    db.prepare('DELETE FROM performance_videos WHERE id = ?').run(videoId);
    logAudit(
      req.user!.username,
      req.user!.role,
      'PERFORMANCE_VIDEO_DELETED',
      `Performance Video #${videoId}`,
      `Deleted performance video "${existing.title}"`
    );
    res.json({ ok: true });
  }
);

// ---------- Student Overview (Marks, Attendance, Fees, Activities, Remarks, Cloud Notes) ----------
app.get('/api/students/:id/overview', requireAuth, (req: AuthedRequest, res) => {
  const studentId = Number(req.params.id);
  if (!canAccessStudent(req.user!, studentId)) {
    res.status(403).json({ error: 'You are not authorized to view this student record.' });
    return;
  }
  const student = db
    .prepare(`
      SELECT s.*, (c.name || ' - ' || c.section) AS className,
             u.fullName AS classTeacherName, u.phone AS classTeacherPhone
      FROM students s
      JOIN classes c ON c.id = s.classId
      LEFT JOIN users u ON u.id = c.classTeacherId
      WHERE s.id = ?
    `)
    .get(studentId) as any;

  if (!student) {
    res.status(404).json({ error: 'Student not found' });
    return;
  }

  ensureStudentAcademicRecords(student.id, student.classId);

  const marks = db
    .prepare(`
      SELECT m.*, sub.name AS subjectName, ex.title AS examTitle,
             ROUND((SELECT AVG(m2.marksObtained / m2.maxMarks * 100) FROM marks m2 WHERE m2.subjectId = m.subjectId AND m2.examId = m.examId), 1) AS classAvg
      FROM marks m
      JOIN subjects sub ON sub.id = m.subjectId
      JOIN exams ex ON ex.id = m.examId
      WHERE m.studentId = ?
      ORDER BY ex.id ASC, sub.id ASC
    `)
    .all(studentId)
    .map((m: any) => ({
      ...m,
      percentage: Number(((m.marksObtained / Math.max(1, m.maxMarks)) * 100).toFixed(1)),
      classAvg: m.classAvg || 78.5,
    }));

  const attendance = db.prepare('SELECT * FROM attendance WHERE studentId = ? ORDER BY date DESC LIMIT 45').all(studentId);
  const fees = db.prepare('SELECT * FROM fees WHERE studentId = ? ORDER BY id DESC').all(studentId);
  let homework = db
    .prepare(`
      SELECT h.*, sub.name AS subjectName, u.fullName AS teacherName
      FROM homework h
      JOIN subjects sub ON sub.id = h.subjectId
      JOIN users u ON u.id = h.teacherId
      WHERE h.classId = ?
      ORDER BY h.id DESC
      LIMIT 12
    `)
    .all(student.classId);
  if (homework.length === 0) {
    homework = db
      .prepare(`
        SELECT h.*, sub.name AS subjectName, u.fullName AS teacherName
        FROM homework h
        JOIN subjects sub ON sub.id = h.subjectId
        JOIN users u ON u.id = h.teacherId
        WHERE h.classId = (SELECT id FROM classes WHERE name = 'Class 10' AND section = 'A' LIMIT 1)
        ORDER BY h.id DESC
        LIMIT 12
      `)
      .all();
  }
  const notes = db
    .prepare(`
      SELECT n.*, sub.name AS subjectName, u.fullName AS teacherName
      FROM notes n
      JOIN subjects sub ON sub.id = n.subjectId
      JOIN users u ON u.id = n.teacherId
      WHERE n.classId = ?
      ORDER BY n.id DESC
      LIMIT 12
    `)
    .all(student.classId);
  const remarks = db.prepare('SELECT * FROM remarks WHERE studentId = ? ORDER BY id DESC').all(studentId);
  const chronosphereFeedback = db
    .prepare('SELECT * FROM chronosphere_feedback WHERE studentId = ? ORDER BY id DESC')
    .all(studentId);
  const activities = db.prepare('SELECT * FROM activities WHERE studentId = ? ORDER BY id DESC').all(studentId);
  const performanceVideos = db
    .prepare('SELECT * FROM performance_videos WHERE studentId = ? ORDER BY date DESC, id DESC')
    .all(studentId);
  const cloudNotes = db.prepare('SELECT * FROM cloud_notes WHERE studentId = ? ORDER BY id DESC').all(studentId);
  const notices = db.prepare('SELECT * FROM notices ORDER BY pinned DESC, id DESC LIMIT 10').all();
  const classHistory = db.prepare('SELECT * FROM student_class_history WHERE studentId = ? ORDER BY id DESC').all(studentId);
  const timetable = db
    .prepare(`
      SELECT * FROM timetable
      WHERE classId = ? OR classId = (SELECT id FROM classes WHERE name = 'Class 10' AND section = 'A' LIMIT 1)
      ORDER BY id ASC
    `)
    .all(student.classId);

  res.json({ student, marks, attendance, fees, homework, notes, remarks, chronosphereFeedback, activities, performanceVideos, cloudNotes, notices, timetable, classHistory });
});

app.post('/api/students/:id/cloud-notes', requireAuth, (req: AuthedRequest, res) => {
  const studentId = Number(req.params.id);
  if (!canAccessStudent(req.user!, studentId)) {
    res.status(403).json({ error: 'You are not authorized to add notes to this student.' });
    return;
  }
  const { category, content, attachmentName, attachmentUrl, attachmentSize, attachmentMime } = req.body || {};
  const info = db
    .prepare(
      'INSERT INTO cloud_notes (studentId, category, content, attachmentName, attachmentUrl, attachmentSize, attachmentMime, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    )
    .run(
      studentId,
      category || 'Study',
      String(content || '').trim() || (attachmentName ? `Attached file: ${attachmentName}` : 'Study Note'),
      String(attachmentName || '').trim(),
      String(attachmentUrl || '').trim(),
      Number(attachmentSize || 0),
      String(attachmentMime || '').trim(),
      new Date().toISOString()
    );
  res.json({ id: Number(info.lastInsertRowid), ok: true });
});

app.delete('/api/students/:id/cloud-notes/:noteId', requireAuth, (req: AuthedRequest, res) => {
  const studentId = Number(req.params.id);
  const noteId = Number(req.params.noteId);
  if (!canAccessStudent(req.user!, studentId)) {
    res.status(403).json({ error: 'You are not authorized to delete notes for this student.' });
    return;
  }
  db.prepare('DELETE FROM cloud_notes WHERE id = ? AND studentId = ?').run(noteId, studentId);
  res.json({ ok: true });
});

app.post('/api/students/:id/cloud-notes/bulk-delete', requireAuth, (req: AuthedRequest, res) => {
  const studentId = Number(req.params.id);
  if (!canAccessStudent(req.user!, studentId)) {
    res.status(403).json({ error: 'You are not authorized to delete notes for this student.' });
    return;
  }
  const ids = parseIdList(req.body?.ids);
  if (!ids) {
    res.status(400).json({ error: 'Select valid notes to delete.' });
    return;
  }
  const ph = ids.map(() => '?').join(',');
  const info = db.prepare(`DELETE FROM cloud_notes WHERE studentId = ? AND id IN (${ph})`).run(studentId, ...ids);
  res.json({ ok: true, deletedCount: info.changes });
});

// ---------- Fees & Signed UPI Checkout + Reconciliation ----------
app.get('/api/admin/fees', requireAuth, requireRoles('ADMIN', 'FEE_STAFF'), (req, res) => {
  const status = String(req.query.status || '').trim();
  const search = String(req.query.search || '').trim();
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(100, Math.max(10, Number(req.query.limit || 25)));
  const offset = (page - 1) * limit;

  const conds: string[] = [];
  const params: Array<string | number> = [];
  if (status && status !== 'All Statuses') {
    conds.push('f.status = ?');
    params.push(status);
  }
  if (search) {
    conds.push('(s.schoolId LIKE ? OR s.fullName LIKE ? OR f.title LIKE ? OR f.utrRef LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like, like);
  }
  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  const total = (db.prepare(`SELECT COUNT(*) as cnt FROM fees f JOIN students s ON s.id = f.studentId ${where}`).get(...params) as { cnt: number }).cnt;
  const rows = db
    .prepare(`
      SELECT f.*, s.schoolId AS studentSchoolId, s.fullName AS studentName, (c.name || ' - ' || c.section) AS className
      FROM fees f
      JOIN students s ON s.id = f.studentId
      JOIN classes c ON c.id = s.classId
      ${where}
      ORDER BY CASE f.status WHEN 'Pending Verification' THEN 1 WHEN 'Overdue' THEN 2 WHEN 'Pending' THEN 3 ELSE 4 END, f.id DESC
      LIMIT ? OFFSET ?
    `)
    .all(...params, limit, offset);
  const summary = db
    .prepare(`
      SELECT
        SUM(CASE WHEN f.status = 'Paid' THEN f.amount ELSE 0 END) AS collected,
        SUM(CASE WHEN f.status != 'Paid' THEN f.amount ELSE 0 END) AS pending,
        SUM(CASE WHEN f.status = 'Pending Verification' THEN 1 ELSE 0 END) AS pendingVerifications
      FROM fees f
      JOIN students s ON s.id = f.studentId
      ${where}
    `)
    .get(...params) as { collected: number; pending: number; pendingVerifications: number };

  res.json({ fees: rows, total, page, totalPages: Math.max(1, Math.ceil(total / limit)), summary });
});

app.post('/api/admin/fees', requireAuth, requireRoles('ADMIN', 'FEE_STAFF'), (req: AuthedRequest, res) => {
  const { classId, title, category, amount, dueDate } = req.body;
  const students = db.prepare('SELECT id FROM students WHERE classId = ?').all(Number(classId)) as Array<{ id: number }>;
  const ins = db.prepare("INSERT INTO fees (studentId, title, category, amount, dueDate, status) VALUES (?, ?, ?, ?, ?, 'Pending')");
  db.exec('BEGIN TRANSACTION');
  try {
    for (const s of students) {
      ins.run(s.id, title, category || 'Tuition', Number(amount), dueDate || '2026-12-20');
    }
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
  logAudit(req.user!.username, req.user!.role, 'FEE_INVOICE_ISSUED', `Class #${classId}`, `Issued "${title}" (₹${amount}) to ${students.length} students`);
  res.json({ ok: true, count: students.length });
});

app.delete('/api/admin/fees/:id', requireAuth, requireRoles('ADMIN', 'FEE_STAFF'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT id, title, studentId FROM fees WHERE id = ?').get(id) as { id: number; title: string; studentId: number } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Fee invoice not found.' });
    return;
  }
  db.prepare('DELETE FROM fees WHERE id = ?').run(id);
  logAudit(req.user!.username, req.user!.role, 'FEE_DELETED', `Fee #${id}`, `Removed invoice "${existing.title}"`);
  res.json({ ok: true });
});

app.post('/api/admin/fees/bulk-delete', requireAuth, requireRoles('ADMIN', 'FEE_STAFF'), (req: AuthedRequest, res) => {
  const ids = parseIdList(req.body?.ids);
  if (!ids) {
    res.status(400).json({ error: 'Select between 1 and 500 valid fee invoices to delete.' });
    return;
  }
  const ph = ids.map(() => '?').join(',');
  const info = db.prepare(`DELETE FROM fees WHERE id IN (${ph})`).run(...ids);
  logAudit(req.user!.username, req.user!.role, 'FEES_BULK_DELETED', `${info.changes} invoices`, `Bulk removed ${info.changes} fee invoices`);
  res.json({ ok: true, deletedCount: info.changes });
});

// Class teacher may issue, edit and remove fee invoices for students in their class
// (from inside the teacher-opened student portal). Payment/reconciliation stays with ADMIN/FEE_STAFF.
app.post('/api/teacher/students/:id/fees', requireAuth, requireRoles('TEACHER', 'ADMIN', 'WING_HEAD'), (req: AuthedRequest, res) => {
  const studentId = Number(req.params.id);
  if (req.user!.role !== 'ADMIN' && !canAccessStudent(req.user!, studentId)) {
    res.status(403).json({ error: 'You are not authorized to issue fees for this student.' });
    return;
  }
  const student = db.prepare('SELECT id FROM students WHERE id = ?').get(studentId) as { id: number } | undefined;
  if (!student) {
    res.status(404).json({ error: 'Student not found.' });
    return;
  }
  const title = String(req.body?.title || '').trim();
  const category = String(req.body?.category || 'Tuition').trim();
  const amount = Number(req.body?.amount);
  const dueDate = String(req.body?.dueDate || '').trim();
  const status = String(req.body?.status || 'Pending').trim();
  if (!title || !Number.isFinite(amount) || amount <= 0) {
    res.status(400).json({ error: 'Fee title and a positive amount are required.' });
    return;
  }
  const info = db
    .prepare('INSERT INTO fees (studentId, title, category, amount, dueDate, status) VALUES (?, ?, ?, ?, ?, ?)')
    .run(studentId, title, category, amount, dueDate || new Date().toISOString().slice(0, 10), status);
  logAudit(req.user!.username, req.user!.role, 'FEE_INVOICE_ISSUED_BY_TEACHER', `Student #${studentId}`, `Issued "${title}" (₹${amount})`);
  res.json({ ok: true, id: Number(info.lastInsertRowid) });
});

app.put('/api/teacher/fees/:id', requireAuth, requireRoles('TEACHER', 'ADMIN', 'WING_HEAD'), (req: AuthedRequest, res) => {
  const feeId = Number(req.params.id);
  const existing = db.prepare('SELECT id, studentId, title, amount FROM fees WHERE id = ?').get(feeId) as
    | { id: number; studentId: number; title: string; amount: number }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Fee invoice not found.' });
    return;
  }
  if (req.user!.role !== 'ADMIN' && !canAccessStudent(req.user!, existing.studentId)) {
    res.status(403).json({ error: 'You are not authorized to edit this fee invoice.' });
    return;
  }
  const title = String(req.body?.title ?? existing.title).trim();
  const category = String(req.body?.category ?? 'Tuition').trim();
  const amount = Number(req.body?.amount ?? existing.amount);
  const dueDate = String(req.body?.dueDate ?? '').trim();
  const status = String(req.body?.status ?? 'Pending').trim();
  if (!title || !Number.isFinite(amount) || amount <= 0) {
    res.status(400).json({ error: 'Fee title and a positive amount are required.' });
    return;
  }
  db.prepare('UPDATE fees SET title = ?, category = ?, amount = ?, dueDate = ?, status = ? WHERE id = ?')
    .run(title, category, amount, dueDate, status, feeId);
  logAudit(req.user!.username, req.user!.role, 'FEE_INVOICE_UPDATED_BY_TEACHER', `Fee #${feeId}`, `Updated "${title}" (₹${amount})`);
  res.json({ ok: true });
});

app.delete('/api/teacher/fees/:id', requireAuth, requireRoles('TEACHER', 'ADMIN', 'WING_HEAD'), (req: AuthedRequest, res) => {
  const feeId = Number(req.params.id);
  const existing = db.prepare('SELECT id, studentId, title FROM fees WHERE id = ?').get(feeId) as
    | { id: number; studentId: number; title: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Fee invoice not found.' });
    return;
  }
  if (req.user!.role !== 'ADMIN' && !canAccessStudent(req.user!, existing.studentId)) {
    res.status(403).json({ error: 'You are not authorized to delete this fee invoice.' });
    return;
  }
  db.prepare('DELETE FROM fees WHERE id = ?').run(feeId);
  logAudit(req.user!.username, req.user!.role, 'FEE_INVOICE_DELETED_BY_TEACHER', `Fee #${feeId}`, `Removed invoice "${existing.title}"`);
  res.json({ ok: true });
});

app.post('/api/admin/fees/:feeId/reconcile', requireAuth, requireRoles('ADMIN', 'FEE_STAFF'), (req: AuthedRequest, res) => {
  const feeId = Number(req.params.feeId);
  const action = req.body?.action === 'reject' ? 'reject' : req.body?.action === 'approve' ? 'approve' : null;
  if (!action) {
    res.status(400).json({ error: 'Reconciliation action must be approve or reject.' });
    return;
  }
  const rejectReason = String(req.body?.reason || '').trim().slice(0, 200);
  const fee = db
    .prepare(`
      SELECT f.*, s.schoolId AS studentSchoolId, s.fullName AS studentName
      FROM fees f
      JOIN students s ON s.id = f.studentId
      WHERE f.id = ?
    `)
    .get(feeId) as any;
  if (!fee) {
    res.status(404).json({ error: 'Fee invoice not found' });
    return;
  }

  const now = new Date().toISOString();
  const studentUser = db
    .prepare("SELECT id FROM users WHERE UPPER(username) = UPPER(?) AND role = 'STUDENT'")
    .get(fee.studentSchoolId) as { id: number } | undefined;

  const notifyUsers = (title: string, body: string) => {
    const insNotif = db.prepare(`
      INSERT INTO notifications (userId, title, body, category, targetTab, isRead, createdAt)
      VALUES (?, ?, ?, 'Fees', 'fees', 0, ?)
    `);
    if (studentUser) insNotif.run(studentUser.id, title, body, now);
  };

  if (action === 'approve') {
    const receiptNumber = fee.receiptNumber || `MVA-REC-${Date.now().toString().slice(-6)}`;
    const verifiedSig =
      fee.verifiedSignature ||
      crypto
        .createHmac('sha256', FEE_HMAC_SECRET)
        .update(`${receiptNumber}:${fee.studentId}:${fee.id}:${Number(fee.amount).toFixed(2)}:${fee.utrRef || 'COUNTER'}:${now}`)
        .digest('hex')
        .slice(0, 24)
        .toUpperCase();
    db.prepare(`
      UPDATE fees
      SET status = 'Paid',
          receiptNumber = ?,
          verifiedSignature = ?,
          reconciliationNote = '',
          verifiedBy = ?,
          verifiedAt = ?
      WHERE id = ?
    `).run(receiptNumber, verifiedSig, req.user!.username, now, feeId);
    notifyUsers('Fee Payment Approved', `${fee.title} (UTR ${fee.utrRef || 'Verified'}) verified and marked Paid. Receipt ${receiptNumber} is ready.`);
    logAudit(req.user!.username, req.user!.role, 'FEE_UTR_APPROVED', receiptNumber, `Approved UTR ${fee.utrRef} for ${fee.studentSchoolId}`);
    res.json({ ok: true, status: 'Paid', fee: db.prepare('SELECT * FROM fees WHERE id = ?').get(feeId) });
    return;
  }

  const note = rejectReason || `UTR ${fee.utrRef || ''} could not be matched with school bank statement. Please verify your 12-digit UTR and submit again.`;
  db.prepare(`
    UPDATE fees
    SET status = 'Pending',
        receiptNumber = NULL,
        utrRef = NULL,
        paidAt = NULL,
        verifiedSignature = '',
        verifiedBy = '',
        verifiedAt = '',
        reconciliationNote = ?
    WHERE id = ?
  `).run(note, feeId);
  notifyUsers('Fee UTR Verification Failed', `${fee.title}: ${note}`);
  logAudit(req.user!.username, req.user!.role, 'FEE_UTR_REJECTED', fee.studentSchoolId, `Rejected UTR ${fee.utrRef || 'N/A'} for ${fee.title}`);
  res.json({ ok: true, status: 'Pending', fee: db.prepare('SELECT * FROM fees WHERE id = ?').get(feeId) });
});

app.get('/api/students/:id/fees', requireAuth, (req: AuthedRequest, res) => {
  const studentId = Number(req.params.id);
  if (!canAccessStudent(req.user!, studentId)) {
    res.status(403).json({ error: 'You are not authorized to view these fee records.' });
    return;
  }
  res.json(db.prepare('SELECT * FROM fees WHERE studentId = ? ORDER BY id DESC').all(studentId));
});

app.post('/api/students/:studentId/fees/:feeId/pay', requireAuth, requireRoles('ADMIN', 'FEE_STAFF'), (req: AuthedRequest, res) => {
  const studentId = Number(req.params.studentId);
  const feeId = Number(req.params.feeId);
  if (!Number.isInteger(studentId) || studentId <= 0 || !Number.isInteger(feeId) || feeId <= 0) {
    res.status(400).json({ error: 'Invalid student or fee ID' });
    return;
  }
  const existingFee = db.prepare('SELECT * FROM fees WHERE id = ? AND studentId = ?').get(feeId, studentId) as any;
  if (!existingFee) {
    res.status(404).json({ error: 'Fee invoice not found for this student' });
    return;
  }
  if (existingFee.status === 'Paid') {
    res.status(409).json({ error: 'Fee invoice is already marked Paid.' });
    return;
  }
  const receiptNumber = `MVA-REC-${Date.now().toString().slice(-6)}`;
  const utrRef = `UTR${Date.now().toString().slice(-9)}`;
  const method = req.user!.role === 'FEE_STAFF' ? 'Fee Desk Counter' : 'Admin Counter';
  const now = new Date().toISOString();
  const verifiedSig = crypto
    .createHmac('sha256', FEE_HMAC_SECRET)
    .update(`${receiptNumber}:${studentId}:${feeId}:${Number(existingFee.amount).toFixed(2)}:${utrRef}:${now}`)
    .digest('hex')
    .slice(0, 24)
    .toUpperCase();
  const result = db.prepare(`
    UPDATE fees
    SET status = 'Paid',
        receiptNumber = ?,
        utrRef = ?,
        paymentMethod = ?,
        payerName = ?,
        reconciliationNote = '',
        verifiedSignature = ?,
        verifiedBy = ?,
        verifiedAt = ?,
        paidAt = ?
    WHERE id = ? AND studentId = ? AND status != 'Paid'
  `).run(receiptNumber, utrRef, method, req.user!.fullName, verifiedSig, req.user!.username, now, now, feeId, studentId);
  if (result.changes === 0) {
    res.status(409).json({ error: 'Fee invoice could not be updated or was already Paid.' });
    return;
  }
  logAudit(req.user!.username, req.user!.role, 'FEE_COUNTER_PAID', receiptNumber, `Marked fee #${feeId} Paid via ${method}`);
  res.json({ ok: true, receiptNumber, utrRef });
});

const ALLOWED_ONLINE_PAY_METHODS = new Set([
  'PhonePe',
  'Google Pay',
  'Paytm',
  'BHIM UPI QR',
  'BHIM / Any UPI QR',
  'UPI ID / Collect',
  'Card / NetBanking',
  'Card / NetBanking / NEFT',
]);

app.post('/api/students/:studentId/fees/:feeId/payment-intent', requireAuth, (req: AuthedRequest, res) => {
  const studentId = Number(req.params.studentId);
  if (!canAccessStudent(req.user!, studentId)) {
    res.status(403).json({ error: 'You are not authorized to initiate fee payment for this student.' });
    return;
  }
  const feeId = Number(req.params.feeId);
  const fee = db.prepare('SELECT * FROM fees WHERE id = ? AND studentId = ?').get(feeId, studentId) as any;
  if (!fee) {
    res.status(404).json({ error: 'Fee invoice not found' });
    return;
  }
  if (fee.status === 'Paid') {
    res.status(400).json({ error: 'This fee invoice has already been paid.' });
    return;
  }
  if (fee.status === 'Pending Verification') {
    res.status(400).json({ error: 'A UTR submission for this fee is currently pending accounts verification.' });
    return;
  }
  const amountNum = Number(fee.amount);
  if (!Number.isFinite(amountNum) || amountNum <= 0) {
    res.status(400).json({ error: 'Invalid fee amount configured for this invoice.' });
    return;
  }
  const student = db.prepare('SELECT schoolId, fullName FROM students WHERE id = ?').get(studentId) as
    | { schoolId: string; fullName: string }
    | undefined;
  const settings = db
    .prepare('SELECT merchantUpiId, merchantPayeeName, bankAccountSummary, schoolPhone, schoolEmail FROM school_settings WHERE id = 1')
    .get() as any;

  const merchantUpiId = String(settings?.merchantUpiId || 'mvaburhanpur@icici').trim();
  const merchantPayeeName = String(settings?.merchantPayeeName || 'Macro Vision Academy Burhanpur').trim();
  const amountStr = amountNum.toFixed(2);
  const issuedAt = Date.now();
  const expiresAt = issuedAt + 15 * 60 * 1000;
  const nonce = crypto.randomBytes(10).toString('hex');
  const transactionRef = `MVA${fee.id}T${issuedAt.toString(36).toUpperCase()}`;
  const payload = `${studentId}:${feeId}:${amountStr}:${nonce}:${expiresAt}:${transactionRef}`;
  const signature = crypto.createHmac('sha256', FEE_HMAC_SECRET).update(payload).digest('hex');

  const txnNote = `${student?.schoolId || `STU-${studentId}`} ${fee.title}`.replace(/[^a-zA-Z0-9 ._-]/g, ' ').trim().slice(0, 50);
  const upiQuery = `pa=${encodeURIComponent(merchantUpiId)}&pn=${encodeURIComponent(merchantPayeeName)}&tr=${encodeURIComponent(transactionRef)}&tn=${encodeURIComponent(txnNote)}&am=${amountStr}&cu=INR&mc=8220`;
  const upiUri = `upi://pay?${upiQuery}`;

  res.json({
    feeId: fee.id,
    feeTitle: fee.title,
    amount: amountNum,
    amountFormatted: amountStr,
    nonce,
    issuedAt,
    expiresAt,
    transactionRef,
    signature,
    upiUri,
    appLinks: {
      phonepe: `phonepe://pay?${upiQuery}`,
      gpay: `tez://upi/pay?${upiQuery}`,
      paytm: `paytmmp://pay?${upiQuery}`,
      bhim: upiUri,
    },
    merchantUpiId,
    merchantPayeeName,
    bankAccountSummary: settings?.bankAccountSummary || 'ICICI Bank Burhanpur · A/C •••• 4821 · IFSC ICIC0001492',
    officialSupportPhone: settings?.schoolPhone || '+91 93025 11111',
    officialSupportEmail: settings?.schoolEmail || 'contactus@mvaburhanpur.com',
  });
});

app.post('/api/students/:studentId/fees/:feeId/payment-verify', requireAuth, (req: AuthedRequest, res) => {
  const studentId = Number(req.params.studentId);
  if (!canAccessStudent(req.user!, studentId)) {
    res.status(403).json({ error: 'You are not authorized to verify payment for this student.' });
    return;
  }
  const feeId = Number(req.params.feeId);
  const {
    nonce,
    expiresAt,
    transactionRef,
    signature,
    utrRef,
    paymentMethod,
    payerName,
    payerMobile,
    payerEmail,
    payerUpiId,
  } = req.body || {};

  const fee = db.prepare('SELECT * FROM fees WHERE id = ? AND studentId = ?').get(feeId, studentId) as any;
  if (!fee) {
    res.status(404).json({ error: 'Fee invoice not found' });
    return;
  }
  if (fee.status === 'Paid' || fee.status === 'Pending Verification') {
    res.status(409).json({ error: 'Duplicate submission blocked: Fee invoice is already paid or awaiting verification.' });
    return;
  }

  const expiresNum = Number(expiresAt || 0);
  if (!Number.isFinite(expiresNum) || expiresNum < Date.now()) {
    res.status(400).json({ error: 'Payment session expired (15 min limit). Please click Refresh Checkout Session and retry.' });
    return;
  }

  const amountStr = Number(fee.amount).toFixed(2);
  const txRef = String(transactionRef || '').trim();
  const expectedSig = crypto
    .createHmac('sha256', FEE_HMAC_SECRET)
    .update(`${studentId}:${feeId}:${amountStr}:${String(nonce || '')}:${expiresNum}:${txRef}`)
    .digest('hex');

  const sigBuf = Buffer.from(String(signature || ''), 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (!sigBuf.length || sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    res.status(400).json({ error: 'Invalid server checkout signature. Please restart payment.' });
    return;
  }

  const cleanPayerName = String(payerName || '').trim();
  if (cleanPayerName.length < 2 || cleanPayerName.length > 100) {
    res.status(400).json({ error: 'Enter the full name of the parent or student making the payment.' });
    return;
  }

  const cleanMobileRaw = String(payerMobile || '').trim();
  const mobileDigits = cleanMobileRaw.replace(/\D+/g, '');
  if (mobileDigits.length < 10 || mobileDigits.length > 13) {
    res.status(400).json({ error: 'Enter a valid 10-digit mobile number for payment confirmation & receipt SMS.' });
    return;
  }

  const cleanEmail = String(payerEmail || '').trim();
  if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    res.status(400).json({ error: 'Enter a valid email address or leave email blank.' });
    return;
  }

  const cleanMethod = ALLOWED_ONLINE_PAY_METHODS.has(String(paymentMethod || '').trim())
    ? String(paymentMethod).trim()
    : 'PhonePe';

  const cleanPayerUpi = String(payerUpiId || '').trim().toLowerCase();
  const isBankOrCard = cleanMethod.includes('Card') || cleanMethod.includes('NetBanking');
  if (cleanMethod === 'UPI ID / Collect') {
    if (!/^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9]{2,32}$/.test(cleanPayerUpi)) {
      res.status(400).json({ error: 'Enter a valid UPI ID (example: yourname@okicici or 9826011223@ybl).' });
      return;
    }
  } else if (cleanPayerUpi && !isBankOrCard && !/^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9]{2,32}$/.test(cleanPayerUpi)) {
    res.status(400).json({ error: 'Payer UPI ID format looks invalid (expected handle@bank).' });
    return;
  }

  const cleanUtr = String(utrRef || '').trim().toUpperCase().replace(/\s+/g, '');
  if (isBankOrCard) {
    if (!/^[A-Z0-9-]{8,28}$/.test(cleanUtr)) {
      res.status(400).json({ error: 'Enter a valid 8–28 character Bank / NEFT / IMPS / Card transaction reference ID.' });
      return;
    }
  } else if (!/^[A-Z0-9]{10,24}$/.test(cleanUtr)) {
    res.status(400).json({ error: 'Enter your valid 12-digit UPI UTR / Reference Number from PhonePe, Google Pay, Paytm, or BHIM.' });
    return;
  }

  const dup = db.prepare('SELECT id FROM fees WHERE UPPER(utrRef) = UPPER(?)').get(cleanUtr);
  if (dup) {
    res.status(409).json({ error: 'Duplicate UTR detected. This transaction reference ID has already been submitted.' });
    return;
  }

  const receiptNumber = `MVA-REC-${Date.now().toString().slice(-6)}`;
  const paidAt = new Date().toISOString();
  const verifiedSig = crypto
    .createHmac('sha256', FEE_HMAC_SECRET)
    .update(`${receiptNumber}:${studentId}:${feeId}:${amountStr}:${cleanUtr}:${paidAt}`)
    .digest('hex')
    .slice(0, 24)
    .toUpperCase();

  const updateInfo = db.prepare(`
    UPDATE fees
    SET status = 'Pending Verification',
        receiptNumber = ?,
        utrRef = ?,
        paymentMethod = ?,
        payerName = ?,
        payerMobile = ?,
        payerEmail = ?,
        payerUpiId = ?,
        transactionRef = ?,
        verifiedSignature = ?,
        reconciliationNote = '',
        paidAt = ?
    WHERE id = ? AND studentId = ? AND status NOT IN ('Paid', 'Pending Verification')
  `).run(
    receiptNumber,
    cleanUtr,
    cleanMethod,
    cleanPayerName,
    cleanMobileRaw,
    cleanEmail,
    cleanPayerUpi,
    txRef,
    verifiedSig,
    paidAt,
    feeId,
    studentId
  );

  if (updateInfo.changes === 0) {
    res.status(409).json({ error: 'Payment was already recorded for this invoice.' });
    return;
  }

  const feeHandlers = db
    .prepare("SELECT id FROM users WHERE role IN ('ADMIN', 'FEE_STAFF') AND status = 'ACTIVE'")
    .all() as Array<{ id: number }>;
  const notifyUser = db.prepare(`
    INSERT INTO notifications (userId, title, body, category, targetTab, isRead, createdAt)
    VALUES (?, ?, ?, 'Fees', 'fees', 0, ?)
  `);
  for (const a of feeHandlers) {
    notifyUser.run(
      a.id,
      'New Online Fee UTR Submitted',
      `${cleanPayerName} submitted ₹${Number(fee.amount).toLocaleString('en-IN')} via ${cleanMethod} (UTR: ${cleanUtr}) for verification.`,
      paidAt
    );
  }
  const studentRow = db.prepare('SELECT schoolId FROM students WHERE id = ?').get(studentId) as { schoolId: string } | undefined;
  if (studentRow) {
    const stuUser = db.prepare("SELECT id FROM users WHERE UPPER(username) = UPPER(?) AND role = 'STUDENT'").get(studentRow.schoolId) as
      | { id: number }
      | undefined;
    if (stuUser) {
      notifyUser.run(
        stuUser.id,
        'Payment UTR Recorded',
        `${fee.title} (₹${Number(fee.amount).toLocaleString('en-IN')}) via ${cleanMethod} submitted (UTR: ${cleanUtr}). Accounts Desk verification is in progress.`,
        paidAt
      );
    }
  }

  logAudit(
    req.user!.username,
    req.user!.role,
    'FEE_UTR_SUBMITTED',
    receiptNumber,
    `Submitted ₹${fee.amount} via ${cleanMethod} (UTR ${cleanUtr}) for accounts verification`
  );
  res.json({ ok: true, fee: db.prepare('SELECT * FROM fees WHERE id = ?').get(feeId) });
});

// ---------- Homework, Notes, Notices, Exams, Events, Timetable, Gallery, Messages, Notifications ----------
app.get('/api/homework', requireAuth, (req, res) => {
  const classId = req.query.classId ? Number(req.query.classId) : null;
  const rows = classId
    ? db
        .prepare(`
          SELECT h.*, (c.name || ' - ' || c.section) AS className, sub.name AS subjectName, u.fullName AS teacherName
          FROM homework h
          JOIN classes c ON c.id = h.classId
          JOIN subjects sub ON sub.id = h.subjectId
          JOIN users u ON u.id = h.teacherId
          WHERE h.classId = ?
          ORDER BY h.id DESC
        `)
        .all(classId)
    : db
        .prepare(`
          SELECT h.*, (c.name || ' - ' || c.section) AS className, sub.name AS subjectName, u.fullName AS teacherName
          FROM homework h
          JOIN classes c ON c.id = h.classId
          JOIN subjects sub ON sub.id = h.subjectId
          JOIN users u ON u.id = h.teacherId
          ORDER BY h.id DESC
        `)
        .all();
  res.json(rows);
});

app.post('/api/teacher/homework', requireAuth, requireRoles('TEACHER', 'WING_HEAD', 'ADMIN'), (req: AuthedRequest, res) => {
  const {
    classId,
    subjectId,
    title,
    instructions,
    dueDate,
    priority,
    maxScore,
    attachmentName,
    attachmentUrl,
    attachmentSize,
    attachmentMime,
  } = req.body || {};
  const targetClassId = Number(classId || req.user!.assignedClassId || 1);
  const wingGuard = checkWingClassAccess(req, targetClassId);
  if (!wingGuard.ok) {
    res.status(wingGuard.status).json({ error: wingGuard.error });
    return;
  }
  const info = db
    .prepare(`
      INSERT INTO homework (
        classId, subjectId, teacherId, title, instructions, dueDate, priority, maxScore,
        attachmentName, attachmentUrl, attachmentSize, attachmentMime, createdAt
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      targetClassId,
      Number(subjectId || 1),
      req.user!.id,
      String(title || '').trim(),
      String(instructions || '').trim(),
      String(dueDate || ''),
      priority || 'Medium',
      Number(maxScore || 20),
      String(attachmentName || '').trim(),
      String(attachmentUrl || '').trim(),
      Number(attachmentSize || 0),
      String(attachmentMime || '').trim(),
      new Date().toISOString()
    );
  res.json({ id: Number(info.lastInsertRowid), ok: true });
});

app.put('/api/teacher/homework/:id', requireAuth, requireRoles('TEACHER', 'WING_HEAD', 'ADMIN'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM homework WHERE id = ?').get(id) as any;
  if (!existing) {
    res.status(404).json({ error: 'Homework assignment not found.' });
    return;
  }
  const existingGuard = checkWingClassAccess(req, Number(existing.classId));
  if (!existingGuard.ok) {
    res.status(existingGuard.status).json({ error: existingGuard.error });
    return;
  }
  const b = req.body || {};
  const nextClassId = b.classId !== undefined ? Number(b.classId) : Number(existing.classId);
  const nextGuard = checkWingClassAccess(req, nextClassId);
  if (!nextGuard.ok) {
    res.status(nextGuard.status).json({ error: nextGuard.error });
    return;
  }
  const cleanTitle = String(b.title ?? existing.title).trim();
  if (!cleanTitle) {
    res.status(400).json({ error: 'Homework title is required.' });
    return;
  }
  db.prepare(`
    UPDATE homework
    SET classId = ?, subjectId = ?, title = ?, instructions = ?, dueDate = ?, priority = ?, maxScore = ?,
        attachmentName = ?, attachmentUrl = ?, attachmentSize = ?, attachmentMime = ?
    WHERE id = ?
  `).run(
    nextClassId,
    b.subjectId !== undefined ? Number(b.subjectId) : Number(existing.subjectId),
    cleanTitle,
    String(b.instructions ?? existing.instructions).trim(),
    String(b.dueDate ?? existing.dueDate),
    String(b.priority ?? existing.priority ?? 'Medium'),
    b.maxScore !== undefined ? Number(b.maxScore) : Number(existing.maxScore ?? 20),
    String(b.attachmentName ?? existing.attachmentName ?? '').trim(),
    String(b.attachmentUrl ?? existing.attachmentUrl ?? '').trim(),
    b.attachmentSize !== undefined ? Number(b.attachmentSize) : Number(existing.attachmentSize ?? 0),
    String(b.attachmentMime ?? existing.attachmentMime ?? '').trim(),
    id
  );
  logAudit(req.user!.username, req.user!.role, 'HOMEWORK_UPDATED', `Homework #${id}`, `Updated "${cleanTitle}"`);
  res.json({ ok: true });
});

app.delete('/api/teacher/homework/:id', requireAuth, requireRoles('TEACHER', 'WING_HEAD', 'ADMIN'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT id, classId FROM homework WHERE id = ?').get(id) as { id: number; classId: number } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Homework assignment not found.' });
    return;
  }
  const wingGuard = checkWingClassAccess(req, Number(existing.classId));
  if (!wingGuard.ok) {
    res.status(wingGuard.status).json({ error: wingGuard.error });
    return;
  }
  db.prepare('DELETE FROM homework WHERE id = ?').run(id);
  logAudit(req.user!.username, req.user!.role, 'HOMEWORK_DELETED', `Homework #${id}`, 'Deleted homework assignment');
  res.json({ ok: true });
});

app.post('/api/teacher/homework/bulk-delete', requireAuth, requireRoles('TEACHER', 'WING_HEAD', 'ADMIN'), (req: AuthedRequest, res) => {
  const ids = parseIdList(req.body?.ids);
  if (!ids) {
    res.status(400).json({ error: 'Select valid homework entries to delete.' });
    return;
  }
  const ph = ids.map(() => '?').join(',');
  if (req.user!.role === 'WING_HEAD') {
    const rows = db.prepare(`SELECT DISTINCT classId FROM homework WHERE id IN (${ph})`).all(...ids) as Array<{ classId: number }>;
    for (const r of rows) {
      const g = checkWingClassAccess(req, Number(r.classId));
      if (!g.ok) {
        res.status(g.status).json({ error: g.error });
        return;
      }
    }
  }
  const info = db.prepare(`DELETE FROM homework WHERE id IN (${ph})`).run(...ids);
  logAudit(req.user!.username, req.user!.role, 'HOMEWORK_BULK_DELETED', `${info.changes} items`, `Bulk deleted ${info.changes} homework assignments`);
  res.json({ ok: true, deletedCount: info.changes });
});

app.get('/api/notes', requireAuth, (req, res) => {
  const classId = req.query.classId ? Number(req.query.classId) : null;
  const rows = classId
    ? db
        .prepare(`
          SELECT n.*, (c.name || ' - ' || c.section) AS className, sub.name AS subjectName, u.fullName AS teacherName
          FROM notes n
          JOIN classes c ON c.id = n.classId
          JOIN subjects sub ON sub.id = n.subjectId
          JOIN users u ON u.id = n.teacherId
          WHERE n.classId = ?
          ORDER BY n.id DESC
        `)
        .all(classId)
    : db
        .prepare(`
          SELECT n.*, (c.name || ' - ' || c.section) AS className, sub.name AS subjectName, u.fullName AS teacherName
          FROM notes n
          JOIN classes c ON c.id = n.classId
          JOIN subjects sub ON sub.id = n.subjectId
          JOIN users u ON u.id = n.teacherId
          ORDER BY n.id DESC
        `)
        .all();
  res.json(rows);
});

app.post('/api/teacher/notes', requireAuth, requireRoles('TEACHER', 'WING_HEAD', 'ADMIN'), (req: AuthedRequest, res) => {
  const { classId, subjectId, chapter, topic, summary, fileName, fileUrl, fileSize, fileMime } = req.body || {};
  const targetClassId = Number(classId || req.user!.assignedClassId || 1);
  const wingGuard = checkWingClassAccess(req, targetClassId);
  if (!wingGuard.ok) {
    res.status(wingGuard.status).json({ error: wingGuard.error });
    return;
  }
  const info = db
    .prepare(`
      INSERT INTO notes (classId, subjectId, teacherId, chapter, topic, summary, fileName, fileUrl, fileSize, fileMime, createdAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      targetClassId,
      Number(subjectId || 1),
      req.user!.id,
      String(chapter || '').trim(),
      String(topic || '').trim(),
      String(summary || '').trim(),
      String(fileName || 'study_material.pdf').trim(),
      String(fileUrl || '').trim(),
      Number(fileSize || 0),
      String(fileMime || '').trim(),
      new Date().toISOString()
    );
  res.json({ id: Number(info.lastInsertRowid), ok: true });
});

app.put('/api/teacher/notes/:id', requireAuth, requireRoles('TEACHER', 'WING_HEAD', 'ADMIN'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM notes WHERE id = ?').get(id) as any;
  if (!existing) {
    res.status(404).json({ error: 'Study note not found.' });
    return;
  }
  const existingGuard = checkWingClassAccess(req, Number(existing.classId));
  if (!existingGuard.ok) {
    res.status(existingGuard.status).json({ error: existingGuard.error });
    return;
  }
  const b = req.body || {};
  const nextClassId = b.classId !== undefined ? Number(b.classId) : Number(existing.classId);
  const nextGuard = checkWingClassAccess(req, nextClassId);
  if (!nextGuard.ok) {
    res.status(nextGuard.status).json({ error: nextGuard.error });
    return;
  }
  const cleanChapter = String(b.chapter ?? existing.chapter).trim();
  const cleanTopic = String(b.topic ?? existing.topic).trim();
  if (!cleanChapter || !cleanTopic) {
    res.status(400).json({ error: 'Chapter and Topic are required.' });
    return;
  }
  db.prepare(`
    UPDATE notes
    SET classId = ?, subjectId = ?, chapter = ?, topic = ?, summary = ?, fileName = ?, fileUrl = ?, fileSize = ?, fileMime = ?
    WHERE id = ?
  `).run(
    nextClassId,
    b.subjectId !== undefined ? Number(b.subjectId) : Number(existing.subjectId),
    cleanChapter,
    cleanTopic,
    String(b.summary ?? existing.summary).trim(),
    String(b.fileName ?? existing.fileName ?? 'study_material.pdf').trim(),
    String(b.fileUrl ?? existing.fileUrl ?? '').trim(),
    b.fileSize !== undefined ? Number(b.fileSize) : Number(existing.fileSize ?? 0),
    String(b.fileMime ?? existing.fileMime ?? '').trim(),
    id
  );
  logAudit(req.user!.username, req.user!.role, 'NOTE_UPDATED', `Note #${id}`, `Updated "${cleanChapter} · ${cleanTopic}"`);
  res.json({ ok: true });
});

app.delete('/api/teacher/notes/:id', requireAuth, requireRoles('TEACHER', 'WING_HEAD', 'ADMIN'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT id, classId FROM notes WHERE id = ?').get(id) as { id: number; classId: number } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Study note not found.' });
    return;
  }
  const wingGuard = checkWingClassAccess(req, Number(existing.classId));
  if (!wingGuard.ok) {
    res.status(wingGuard.status).json({ error: wingGuard.error });
    return;
  }
  db.prepare('DELETE FROM notes WHERE id = ?').run(id);
  logAudit(req.user!.username, req.user!.role, 'NOTE_DELETED', `Note #${id}`, 'Deleted study note');
  res.json({ ok: true });
});

app.post('/api/teacher/notes/bulk-delete', requireAuth, requireRoles('TEACHER', 'WING_HEAD', 'ADMIN'), (req: AuthedRequest, res) => {
  const ids = parseIdList(req.body?.ids);
  if (!ids) {
    res.status(400).json({ error: 'Select valid study notes to delete.' });
    return;
  }
  const ph = ids.map(() => '?').join(',');
  if (req.user!.role === 'WING_HEAD') {
    const rows = db.prepare(`SELECT DISTINCT classId FROM notes WHERE id IN (${ph})`).all(...ids) as Array<{ classId: number }>;
    for (const r of rows) {
      const g = checkWingClassAccess(req, Number(r.classId));
      if (!g.ok) {
        res.status(g.status).json({ error: g.error });
        return;
      }
    }
  }
  const info = db.prepare(`DELETE FROM notes WHERE id IN (${ph})`).run(...ids);
  logAudit(req.user!.username, req.user!.role, 'NOTES_BULK_DELETED', `${info.changes} notes`, `Bulk deleted ${info.changes} study notes`);
  res.json({ ok: true, deletedCount: info.changes });
});

app.get('/api/notices', requireAuth, (_req, res) => {
  res.json(
    db
      .prepare('SELECT * FROM notices ORDER BY pinned DESC, id DESC')
      .all()
      .map((n: any) => ({ ...n, pinned: Boolean(n.pinned) }))
  );
});

app.post('/api/teacher/notices', requireAuth, requireRoles('TEACHER', 'WING_HEAD', 'ADMIN'), (req: AuthedRequest, res) => {
  const { title, description, category, priority, audience, attachmentName, attachmentUrl, attachmentSize, attachmentMime } =
    req.body || {};
  const info = db
    .prepare(`
      INSERT INTO notices (
        title, description, category, priority, audience, pinned, authorName,
        attachmentName, attachmentUrl, attachmentSize, attachmentMime, createdAt
      )
      VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      String(title || '').trim(),
      String(description || '').trim(),
      category || 'Announcement',
      priority || 'Normal',
      audience || 'All Users',
      req.user!.fullName,
      String(attachmentName || '').trim(),
      String(attachmentUrl || '').trim(),
      Number(attachmentSize || 0),
      String(attachmentMime || '').trim(),
      new Date().toISOString()
    );
  logAudit(req.user!.username, req.user!.role, 'NOTICE_PUBLISHED', String(title || ''), `Published ${category} notice`);
  res.json({ id: Number(info.lastInsertRowid), ok: true });
});

app.put('/api/admin/notices/:id', requireAuth, requireRoles('ADMIN', 'WING_HEAD', 'TEACHER'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM notices WHERE id = ?').get(id) as any;
  if (!existing) {
    res.status(404).json({ error: 'Notice not found.' });
    return;
  }
  const b = req.body || {};
  const cleanTitle = String(b.title ?? existing.title).trim();
  const cleanDescription = String(b.description ?? existing.description).trim();
  if (!cleanTitle || !cleanDescription) {
    res.status(400).json({ error: 'Notice title and description are required.' });
    return;
  }
  db.prepare(`
    UPDATE notices
    SET title = ?, description = ?, category = ?, priority = ?, audience = ?,
        attachmentName = ?, attachmentUrl = ?, attachmentSize = ?, attachmentMime = ?
    WHERE id = ?
  `).run(
    cleanTitle,
    cleanDescription,
    String(b.category ?? existing.category ?? 'Announcement'),
    String(b.priority ?? existing.priority ?? 'Normal'),
    String(b.audience ?? existing.audience ?? 'All Users'),
    String(b.attachmentName ?? existing.attachmentName ?? '').trim(),
    String(b.attachmentUrl ?? existing.attachmentUrl ?? '').trim(),
    b.attachmentSize !== undefined ? Number(b.attachmentSize) : Number(existing.attachmentSize ?? 0),
    String(b.attachmentMime ?? existing.attachmentMime ?? '').trim(),
    id
  );
  logAudit(req.user!.username, req.user!.role, 'NOTICE_UPDATED', cleanTitle, `Updated notice #${id}`);
  res.json({ ok: true });
});

app.patch('/api/admin/notices/:id/pin', requireAuth, requireRoles('ADMIN', 'WING_HEAD'), (req, res) => {
  const { pinned } = req.body;
  db.prepare('UPDATE notices SET pinned = ? WHERE id = ?').run(pinned ? 1 : 0, Number(req.params.id));
  res.json({ ok: true });
});

app.delete('/api/admin/notices/:id', requireAuth, requireRoles('ADMIN', 'WING_HEAD', 'TEACHER'), (req: AuthedRequest, res) => {
  db.prepare('DELETE FROM notices WHERE id = ?').run(Number(req.params.id));
  logAudit(req.user!.username, req.user!.role, 'NOTICE_DELETED', `Notice #${req.params.id}`, 'Removed school notice');
  res.json({ ok: true });
});

app.post('/api/admin/notices/bulk-delete', requireAuth, requireRoles('ADMIN', 'WING_HEAD', 'TEACHER'), (req: AuthedRequest, res) => {
  const ids = parseIdList(req.body?.ids);
  if (!ids) {
    res.status(400).json({ error: 'Select valid notices to delete.' });
    return;
  }
  const ph = ids.map(() => '?').join(',');
  const info = db.prepare(`DELETE FROM notices WHERE id IN (${ph})`).run(...ids);
  logAudit(req.user!.username, req.user!.role, 'NOTICES_BULK_DELETED', `${info.changes} notices`, `Bulk removed ${info.changes} school notices`);
  res.json({ ok: true, deletedCount: info.changes });
});

app.get('/api/exams', requireAuth, (_req, res) => {
  const rows = db
    .prepare(`
      SELECT e.*,
             CASE WHEN c.id IS NOT NULL THEN (c.name || ' - ' || c.section) ELSE 'All Classes' END AS className,
             COALESCE(s.name, 'General') AS subjectName
      FROM exams e
      LEFT JOIN classes c ON c.id = e.classId
      LEFT JOIN subjects s ON s.id = e.subjectId
      ORDER BY e.date ASC
    `)
    .all();
  res.json(rows);
});

app.post('/api/teacher/exams', requireAuth, requireRoles('TEACHER', 'WING_HEAD', 'ADMIN'), (req: AuthedRequest, res) => {
  const { title, classId, subjectId, date, startTime, durationMin, roomHall, maxMarks } = req.body;
  const parsedClassId = classId ? Number(classId) : null;
  if (req.user!.role === 'WING_HEAD') {
    const wingGuard = checkWingClassAccess(req, parsedClassId);
    if (!wingGuard.ok) {
      res.status(wingGuard.status).json({ error: wingGuard.error });
      return;
    }
  }
  const info = db
    .prepare(`
      INSERT INTO exams (title, classId, subjectId, date, startTime, durationMin, roomHall, maxMarks)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      title,
      parsedClassId,
      subjectId ? Number(subjectId) : null,
      date,
      startTime || '09:00 AM',
      Number(durationMin || 180),
      roomHall || 'Main Hall',
      Number(maxMarks || 100)
    );
  res.json({ id: Number(info.lastInsertRowid), ok: true });
});

app.put('/api/teacher/exams/:id', requireAuth, requireRoles('TEACHER', 'WING_HEAD', 'ADMIN'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM exams WHERE id = ?').get(id) as any;
  if (!existing) {
    res.status(404).json({ error: 'Exam schedule entry not found.' });
    return;
  }
  if (req.user!.role === 'WING_HEAD') {
    const existingGuard = checkWingClassAccess(req, existing.classId ? Number(existing.classId) : null);
    if (!existingGuard.ok) {
      res.status(existingGuard.status).json({ error: existingGuard.error });
      return;
    }
  }
  const b = req.body || {};
  const nextClassId = b.classId !== undefined ? (b.classId ? Number(b.classId) : null) : existing.classId;
  if (req.user!.role === 'WING_HEAD') {
    const nextGuard = checkWingClassAccess(req, nextClassId ? Number(nextClassId) : null);
    if (!nextGuard.ok) {
      res.status(nextGuard.status).json({ error: nextGuard.error });
      return;
    }
  }
  const cleanTitle = String(b.title ?? existing.title).trim();
  if (!cleanTitle) {
    res.status(400).json({ error: 'Exam title is required.' });
    return;
  }
  db.prepare(`
    UPDATE exams
    SET title = ?, classId = ?, subjectId = ?, date = ?, startTime = ?, durationMin = ?, roomHall = ?, maxMarks = ?
    WHERE id = ?
  `).run(
    cleanTitle,
    nextClassId,
    b.subjectId !== undefined ? (b.subjectId ? Number(b.subjectId) : null) : existing.subjectId,
    String(b.date ?? existing.date),
    String(b.startTime ?? existing.startTime ?? '09:00 AM'),
    b.durationMin !== undefined ? Number(b.durationMin) : Number(existing.durationMin ?? 180),
    String(b.roomHall ?? existing.roomHall ?? 'Main Hall'),
    b.maxMarks !== undefined ? Number(b.maxMarks) : Number(existing.maxMarks ?? 100),
    id
  );
  logAudit(req.user!.username, req.user!.role, 'EXAM_UPDATED', cleanTitle, `Updated exam #${id}`);
  res.json({ ok: true });
});

app.delete('/api/teacher/exams/:id', requireAuth, requireRoles('TEACHER', 'WING_HEAD', 'ADMIN'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT id, classId FROM exams WHERE id = ?').get(id) as { id: number; classId: number | null } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Exam schedule entry not found.' });
    return;
  }
  if (req.user!.role === 'WING_HEAD') {
    const wingGuard = checkWingClassAccess(req, existing.classId ? Number(existing.classId) : null);
    if (!wingGuard.ok) {
      res.status(wingGuard.status).json({ error: wingGuard.error });
      return;
    }
  }
  db.exec('BEGIN TRANSACTION');
  try {
    db.prepare('DELETE FROM marks WHERE examId = ?').run(id);
    db.prepare('DELETE FROM exams WHERE id = ?').run(id);
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
  logAudit(req.user!.username, req.user!.role, 'EXAM_DELETED', `Exam #${id}`, 'Deleted exam schedule entry');
  res.json({ ok: true });
});

app.post('/api/teacher/exams/bulk-delete', requireAuth, requireRoles('TEACHER', 'WING_HEAD', 'ADMIN'), (req: AuthedRequest, res) => {
  const ids = parseIdList(req.body?.ids);
  if (!ids) {
    res.status(400).json({ error: 'Select valid exams to delete.' });
    return;
  }
  const ph = ids.map(() => '?').join(',');
  if (req.user!.role === 'WING_HEAD') {
    const rows = db.prepare(`SELECT id, classId FROM exams WHERE id IN (${ph})`).all(...ids) as Array<{ id: number; classId: number | null }>;
    for (const r of rows) {
      const g = checkWingClassAccess(req, r.classId ? Number(r.classId) : null);
      if (!g.ok) {
        res.status(g.status).json({ error: g.error });
        return;
      }
    }
  }
  let deletedCount = 0;
  db.exec('BEGIN TRANSACTION');
  try {
    db.prepare(`DELETE FROM marks WHERE examId IN (${ph})`).run(...ids);
    deletedCount = Number(db.prepare(`DELETE FROM exams WHERE id IN (${ph})`).run(...ids).changes);
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
  logAudit(req.user!.username, req.user!.role, 'EXAMS_BULK_DELETED', `${deletedCount} exams`, `Bulk deleted ${deletedCount} exam entries`);
  res.json({ ok: true, deletedCount });
});

function sanitizeSafeFileUrl(raw: unknown): string {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  if (/^\/api\/(files|media)\/[a-f0-9-]+\.[a-z0-9]{1,8}$/i.test(s)) return s;
  try {
    const parsed = new URL(s);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return '';
  }
  return '';
}

function deleteUnreferencedUploadedFile(fileUrl: string): void {
  const m = String(fileUrl || '').trim().match(/^\/api\/files\/([a-f0-9-]+\.[a-z0-9]{1,8})$/i);
  if (!m) return;
  const storedName = m[1];
  const exactUrl = `/api/files/${storedName}`;
  const stillUsed =
    db.prepare('SELECT 1 FROM calendar_documents WHERE fileUrl = ? LIMIT 1').get(exactUrl) ||
    db.prepare('SELECT 1 FROM events WHERE attachmentUrl = ? LIMIT 1').get(exactUrl) ||
    db.prepare('SELECT 1 FROM homework WHERE attachmentUrl = ? LIMIT 1').get(exactUrl) ||
    db.prepare('SELECT 1 FROM notes WHERE fileUrl = ? LIMIT 1').get(exactUrl) ||
    db.prepare('SELECT 1 FROM notices WHERE attachmentUrl = ? LIMIT 1').get(exactUrl) ||
    db.prepare('SELECT 1 FROM messages WHERE attachmentUrl = ? LIMIT 1').get(exactUrl) ||
    db.prepare('SELECT 1 FROM performance_videos WHERE mediaUrl = ? LIMIT 1').get(exactUrl);
  if (stillUsed) return;

  const resolved = path.resolve(UPLOAD_DIR, storedName);
  if (!resolved.startsWith(UPLOAD_DIR + path.sep)) return;
  try {
    if (fs.existsSync(resolved)) fs.unlinkSync(resolved);
  } catch {
    // ignore disk cleanup errors
  }
  db.prepare('DELETE FROM uploaded_files WHERE storedName = ?').run(storedName);
}

const ALLOWED_CALENDAR_DOC_CATEGORIES = new Set([
  'Annual Calendar',
  'Exam Calendar',
  'Holiday List',
  'Activity Calendar',
  'PTM Schedule',
  'Wing Calendar',
  'Other',
]);

app.get('/api/calendar-documents', requireAuth, (_req, res) => {
  res.json(db.prepare('SELECT * FROM calendar_documents ORDER BY createdAt DESC, id DESC').all());
});

app.post('/api/calendar-documents', requireAuth, requireRoles('ADMIN', 'WING_HEAD', 'TEACHER'), (req: AuthedRequest, res) => {
  const b = req.body || {};
  const title = String(b.title || '').trim();
  const academicYear = String(b.academicYear || '2026-2027').trim().slice(0, 32) || '2026-2027';
  const rawCategory = String(b.category || 'Annual Calendar').trim();
  const category = ALLOWED_CALENDAR_DOC_CATEGORIES.has(rawCategory) ? rawCategory : 'Annual Calendar';
  const description = String(b.description || '').trim().slice(0, 2000);
  const fileUrl = sanitizeSafeFileUrl(b.fileUrl);
  const fileName = String(b.fileName || '').trim().slice(0, 240);
  const fileSize = Math.max(0, Number(b.fileSize || 0) || 0);
  const fileMime = String(b.fileMime || '').trim().slice(0, 120);

  if (!title) {
    res.status(400).json({ error: 'Calendar document title is required.' });
    return;
  }
  if (!fileUrl) {
    res.status(400).json({ error: 'Upload a calendar file or enter a valid http/https link.' });
    return;
  }
  if (fileSize > MAX_UPLOAD_BYTES) {
    res.status(400).json({ error: 'Calendar file exceeds the 4 GB upload limit.' });
    return;
  }
  const nowIso = new Date().toISOString();
  const safeDisplayName = fileName || (fileUrl.startsWith('/api/files/') ? fileUrl.split('/').pop() || 'calendar.pdf' : 'School Calendar Link');
  const info = db
    .prepare(
      `INSERT INTO calendar_documents (
        title, academicYear, category, description,
        fileName, fileUrl, fileSize, fileMime,
        uploadedBy, uploadedById, createdAt, updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      title.slice(0, 200),
      academicYear,
      category,
      description,
      safeDisplayName,
      fileUrl,
      fileSize,
      fileMime,
      req.user!.fullName,
      req.user!.id,
      nowIso,
      nowIso
    );
  const created = db.prepare('SELECT * FROM calendar_documents WHERE id = ?').get(Number(info.lastInsertRowid));
  logAudit(req.user!.username, req.user!.role, 'CALENDAR_DOC_UPLOADED', title, `Uploaded school calendar document "${safeDisplayName}" (${fileSize} bytes)`);
  res.json({ ok: true, id: Number(info.lastInsertRowid), document: created });
});

app.put('/api/calendar-documents/:id', requireAuth, requireRoles('ADMIN', 'WING_HEAD', 'TEACHER'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM calendar_documents WHERE id = ?').get(id) as any;
  if (!existing) {
    res.status(404).json({ error: 'Calendar document not found.' });
    return;
  }
  const b = req.body || {};
  const title = String(b.title ?? existing.title).trim();
  if (!title) {
    res.status(400).json({ error: 'Calendar document title is required.' });
    return;
  }
  const academicYear = String(b.academicYear ?? existing.academicYear).trim().slice(0, 32) || '2026-2027';
  const rawCategory = String(b.category ?? existing.category).trim();
  const category = ALLOWED_CALENDAR_DOC_CATEGORIES.has(rawCategory) ? rawCategory : existing.category;
  const description = String(b.description ?? existing.description).trim().slice(0, 2000);
  const nextUrl = b.fileUrl !== undefined ? sanitizeSafeFileUrl(b.fileUrl) : existing.fileUrl;
  if (!nextUrl) {
    res.status(400).json({ error: 'Keep a valid uploaded calendar file or http/https link.' });
    return;
  }
  const nextName = String(b.fileName ?? existing.fileName).trim().slice(0, 240);
  const nextSize = b.fileSize !== undefined ? Math.max(0, Number(b.fileSize || 0) || 0) : Number(existing.fileSize || 0);
  const nextMime = String(b.fileMime ?? existing.fileMime).trim().slice(0, 120);
  if (nextSize > MAX_UPLOAD_BYTES) {
    res.status(400).json({ error: 'Calendar file exceeds the 4 GB upload limit.' });
    return;
  }
  const nowIso = new Date().toISOString();
  db.prepare(
    `UPDATE calendar_documents
     SET title = ?, academicYear = ?, category = ?, description = ?,
         fileName = ?, fileUrl = ?, fileSize = ?, fileMime = ?, updatedAt = ?
     WHERE id = ?`
  ).run(title.slice(0, 200), academicYear, category, description, nextName, nextUrl, nextSize, nextMime, nowIso, id);

  if (existing.fileUrl && existing.fileUrl !== nextUrl) {
    deleteUnreferencedUploadedFile(existing.fileUrl);
  }
  const updated = db.prepare('SELECT * FROM calendar_documents WHERE id = ?').get(id);
  logAudit(req.user!.username, req.user!.role, 'CALENDAR_DOC_UPDATED', title, `Updated school calendar document #${id}`);
  res.json({ ok: true, document: updated });
});

app.delete('/api/calendar-documents/:id', requireAuth, requireRoles('ADMIN', 'WING_HEAD', 'TEACHER'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT id, title, fileUrl FROM calendar_documents WHERE id = ?').get(id) as
    | { id: number; title: string; fileUrl: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Calendar document not found.' });
    return;
  }
  db.prepare('DELETE FROM calendar_documents WHERE id = ?').run(id);
  if (existing.fileUrl) deleteUnreferencedUploadedFile(existing.fileUrl);
  logAudit(req.user!.username, req.user!.role, 'CALENDAR_DOC_DELETED', existing.title, `Deleted school calendar document #${id}`);
  res.json({ ok: true });
});

app.post('/api/calendar-documents/bulk-delete', requireAuth, requireRoles('ADMIN', 'WING_HEAD', 'TEACHER'), (req: AuthedRequest, res) => {
  const ids = parseIdList(req.body?.ids);
  if (!ids) {
    res.status(400).json({ error: 'Select valid calendar documents to delete.' });
    return;
  }
  const ph = ids.map(() => '?').join(',');
  const rows = db.prepare(`SELECT id, fileUrl FROM calendar_documents WHERE id IN (${ph})`).all(...ids) as Array<{
    id: number;
    fileUrl: string;
  }>;
  const info = db.prepare(`DELETE FROM calendar_documents WHERE id IN (${ph})`).run(...ids);
  for (const row of rows) {
    if (row.fileUrl) deleteUnreferencedUploadedFile(row.fileUrl);
  }
  logAudit(req.user!.username, req.user!.role, 'CALENDAR_DOCS_BULK_DELETED', `${info.changes} docs`, `Bulk deleted ${info.changes} school calendar documents`);
  res.json({ ok: true, deletedCount: info.changes });
});

app.get('/api/events', requireAuth, (_req, res) => {
  res.json(db.prepare('SELECT * FROM events ORDER BY date ASC').all());
});

app.post('/api/admin/events', requireAuth, requireRoles('ADMIN', 'WING_HEAD', 'TEACHER'), (req: AuthedRequest, res) => {
  const b = req.body || {};
  const cleanTitle = String(b.title || '').trim();
  if (!cleanTitle) {
    res.status(400).json({ error: 'Event title is required.' });
    return;
  }
  const attachmentUrl = b.attachmentUrl ? sanitizeSafeFileUrl(b.attachmentUrl) : '';
  const attachmentName = attachmentUrl ? String(b.attachmentName || '').trim().slice(0, 240) : '';
  const attachmentSize = attachmentUrl ? Math.max(0, Number(b.attachmentSize || 0) || 0) : 0;
  const attachmentMime = attachmentUrl ? String(b.attachmentMime || '').trim().slice(0, 120) : '';
  if (attachmentSize > MAX_UPLOAD_BYTES) {
    res.status(400).json({ error: 'Attachment exceeds the 4 GB upload limit.' });
    return;
  }
  const info = db
    .prepare(
      `INSERT INTO events (title, category, date, startTime, location, description, attachmentName, attachmentUrl, attachmentSize, attachmentMime)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      cleanTitle,
      String(b.category || 'School Event'),
      String(b.date || ''),
      String(b.startTime || '09:00 AM'),
      String(b.location || 'Main Campus'),
      String(b.description || ''),
      attachmentName,
      attachmentUrl,
      attachmentSize,
      attachmentMime
    );
  res.json({ id: Number(info.lastInsertRowid), ok: true });
});

app.put('/api/admin/events/:id', requireAuth, requireRoles('ADMIN', 'WING_HEAD', 'TEACHER'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM events WHERE id = ?').get(id) as any;
  if (!existing) {
    res.status(404).json({ error: 'Calendar event not found.' });
    return;
  }
  const b = req.body || {};
  const cleanTitle = String(b.title ?? existing.title).trim();
  if (!cleanTitle) {
    res.status(400).json({ error: 'Event title is required.' });
    return;
  }
  const nextAttUrl =
    b.attachmentUrl !== undefined ? sanitizeSafeFileUrl(b.attachmentUrl) : String(existing.attachmentUrl || '');
  const nextAttName = nextAttUrl
    ? String(b.attachmentName !== undefined ? b.attachmentName : existing.attachmentName || '').trim().slice(0, 240)
    : '';
  const nextAttSize = nextAttUrl
    ? Math.max(0, Number(b.attachmentSize !== undefined ? b.attachmentSize : existing.attachmentSize || 0) || 0)
    : 0;
  const nextAttMime = nextAttUrl
    ? String(b.attachmentMime !== undefined ? b.attachmentMime : existing.attachmentMime || '').trim().slice(0, 120)
    : '';
  if (nextAttSize > MAX_UPLOAD_BYTES) {
    res.status(400).json({ error: 'Attachment exceeds the 4 GB upload limit.' });
    return;
  }
  db.prepare(
    `UPDATE events
     SET title = ?, category = ?, date = ?, startTime = ?, location = ?, description = ?,
         attachmentName = ?, attachmentUrl = ?, attachmentSize = ?, attachmentMime = ?
     WHERE id = ?`
  ).run(
    cleanTitle,
    String(b.category ?? existing.category ?? 'School Event'),
    String(b.date ?? existing.date),
    String(b.startTime ?? existing.startTime ?? '09:00 AM'),
    String(b.location ?? existing.location ?? 'Main Campus'),
    String(b.description ?? existing.description ?? ''),
    nextAttName,
    nextAttUrl,
    nextAttSize,
    nextAttMime,
    id
  );
  if (existing.attachmentUrl && existing.attachmentUrl !== nextAttUrl) {
    deleteUnreferencedUploadedFile(existing.attachmentUrl);
  }
  logAudit(req.user!.username, req.user!.role, 'EVENT_UPDATED', cleanTitle, `Updated school event #${id}`);
  res.json({ ok: true });
});

app.delete('/api/admin/events/:id', requireAuth, requireRoles('ADMIN', 'WING_HEAD', 'TEACHER'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT id, attachmentUrl FROM events WHERE id = ?').get(id) as
    | { id: number; attachmentUrl?: string }
    | undefined;
  db.prepare('DELETE FROM events WHERE id = ?').run(id);
  if (existing?.attachmentUrl) deleteUnreferencedUploadedFile(existing.attachmentUrl);
  logAudit(req.user!.username, req.user!.role, 'EVENT_DELETED', `Event #${id}`, 'Deleted school calendar event');
  res.json({ ok: true });
});

app.post('/api/admin/events/bulk-delete', requireAuth, requireRoles('ADMIN', 'WING_HEAD', 'TEACHER'), (req: AuthedRequest, res) => {
  const ids = parseIdList(req.body?.ids);
  if (!ids) {
    res.status(400).json({ error: 'Select valid calendar events to delete.' });
    return;
  }
  const ph = ids.map(() => '?').join(',');
  const rows = db.prepare(`SELECT id, attachmentUrl FROM events WHERE id IN (${ph})`).all(...ids) as Array<{
    id: number;
    attachmentUrl?: string;
  }>;
  const info = db.prepare(`DELETE FROM events WHERE id IN (${ph})`).run(...ids);
  for (const r of rows) {
    if (r.attachmentUrl) deleteUnreferencedUploadedFile(r.attachmentUrl);
  }
  logAudit(req.user!.username, req.user!.role, 'EVENTS_BULK_DELETED', `${info.changes} events`, `Bulk deleted ${info.changes} school events`);
  res.json({ ok: true, deletedCount: info.changes });
});

app.get('/api/timetable', requireAuth, (req, res) => {
  const classId = req.query.classId ? Number(req.query.classId) : 1;
  const strict = String(req.query.strict || '') === '1';
  const orderSql = `ORDER BY CASE dayOfWeek
    WHEN 'Monday' THEN 1 WHEN 'Tuesday' THEN 2 WHEN 'Wednesday' THEN 3
    WHEN 'Thursday' THEN 4 WHEN 'Friday' THEN 5 WHEN 'Saturday' THEN 6 ELSE 7 END, periodNo ASC, id ASC`;
  let rows = db.prepare(`SELECT * FROM timetable WHERE classId = ? ${orderSql}`).all(classId);
  if (!strict && rows.length === 0) {
    rows = db.prepare(`SELECT * FROM timetable ${orderSql} LIMIT 36`).all();
  }
  res.json(rows);
});

app.post('/api/timetable', requireAuth, requireRoles('ADMIN', 'WING_HEAD', 'TEACHER'), (req: AuthedRequest, res) => {
  const b = req.body || {};
  const classId = Number(b.classId || req.user!.assignedClassId || 0);
  if (!Number.isInteger(classId) || classId <= 0) {
    res.status(400).json({ error: 'Please select a valid class for this timetable period.' });
    return;
  }
  if (req.user!.role === 'TEACHER' && req.user!.assignedClassId && Number(req.user!.assignedClassId) !== classId) {
    res.status(403).json({ error: 'Teachers can only edit the timetable for their assigned class.' });
    return;
  }
  const wingGuard = checkWingClassAccess(req, classId);
  if (!wingGuard.ok) {
    res.status(wingGuard.status).json({ error: wingGuard.error });
    return;
  }
  const dayOfWeek = String(b.dayOfWeek || '').trim();
  const periodNo = Number(b.periodNo || 1);
  const derivedTimeSlot =
    String(b.timeSlot || '').trim() ||
    [String(b.startTime || '').trim(), String(b.endTime || '').trim()].filter(Boolean).join(' – ');
  const subjectName = String(b.subjectName || '').trim();
  const teacherName = String(b.teacherName || req.user!.fullName || '').trim();
  const room = String(b.room ?? b.roomNumber ?? '').trim() || 'Room 101';
  if (!dayOfWeek || !subjectName || !derivedTimeSlot) {
    res.status(400).json({ error: 'Day, subject, and time slot are required.' });
    return;
  }
  const info = db
    .prepare(
      'INSERT INTO timetable (classId, dayOfWeek, periodNo, timeSlot, subjectName, teacherName, room) VALUES (?, ?, ?, ?, ?, ?, ?)'
    )
    .run(classId, dayOfWeek, periodNo, derivedTimeSlot, subjectName, teacherName, room);
  logAudit(req.user!.username, req.user!.role, 'TIMETABLE_CREATED', `Class #${classId} · ${dayOfWeek} P${periodNo}`, `Added ${subjectName}`);
  res.status(201).json({ id: Number(info.lastInsertRowid), ok: true });
});

app.put('/api/timetable/:id', requireAuth, requireRoles('ADMIN', 'WING_HEAD', 'TEACHER'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM timetable WHERE id = ?').get(id) as any;
  if (!existing) {
    res.status(404).json({ error: 'Timetable entry not found.' });
    return;
  }
  const targetClassId = Number(existing.classId);
  if (req.user!.role === 'TEACHER' && req.user!.assignedClassId && Number(req.user!.assignedClassId) !== targetClassId) {
    res.status(403).json({ error: 'Teachers can only edit the timetable for their assigned class.' });
    return;
  }
  const existingGuard = checkWingClassAccess(req, targetClassId);
  if (!existingGuard.ok) {
    res.status(existingGuard.status).json({ error: existingGuard.error });
    return;
  }
  const b = req.body || {};
  const nextClassId = b.classId !== undefined ? Number(b.classId) : targetClassId;
  if (req.user!.role === 'TEACHER' && req.user!.assignedClassId && Number(req.user!.assignedClassId) !== nextClassId) {
    res.status(403).json({ error: 'Teachers cannot move timetable slots to another class.' });
    return;
  }
  const nextGuard = checkWingClassAccess(req, nextClassId);
  if (!nextGuard.ok) {
    res.status(nextGuard.status).json({ error: nextGuard.error });
    return;
  }
  const dayOfWeek = String(b.dayOfWeek ?? existing.dayOfWeek).trim();
  const periodNo = Number(b.periodNo ?? existing.periodNo ?? 1);
  const derivedTimeSlot =
    String(
      b.timeSlot !== undefined
        ? b.timeSlot
        : b.startTime || b.endTime
          ? [String(b.startTime || '').trim(), String(b.endTime || '').trim()].filter(Boolean).join(' – ')
          : existing.timeSlot
    ).trim();
  const subjectName = String(b.subjectName ?? existing.subjectName).trim();
  const teacherName = String(b.teacherName ?? existing.teacherName ?? '').trim();
  const room = String(b.room ?? b.roomNumber ?? existing.room ?? '').trim();
  if (!dayOfWeek || !subjectName || !derivedTimeSlot) {
    res.status(400).json({ error: 'Day, subject, and time slot are required.' });
    return;
  }
  db.prepare(`
    UPDATE timetable
    SET classId = ?, dayOfWeek = ?, periodNo = ?, timeSlot = ?, subjectName = ?, teacherName = ?, room = ?
    WHERE id = ?
  `).run(nextClassId, dayOfWeek, periodNo, derivedTimeSlot, subjectName, teacherName, room, id);
  logAudit(req.user!.username, req.user!.role, 'TIMETABLE_UPDATED', `Timetable #${id}`, `Updated ${dayOfWeek} P${periodNo} (${subjectName})`);
  res.json({ ok: true });
});

app.delete('/api/timetable/:id', requireAuth, requireRoles('ADMIN', 'WING_HEAD', 'TEACHER'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT id, classId FROM timetable WHERE id = ?').get(id) as { id: number; classId: number } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Timetable entry not found.' });
    return;
  }
  if (req.user!.role === 'TEACHER' && req.user!.assignedClassId && Number(req.user!.assignedClassId) !== Number(existing.classId)) {
    res.status(403).json({ error: 'Teachers can only delete timetable slots for their assigned class.' });
    return;
  }
  const wingGuard = checkWingClassAccess(req, Number(existing.classId));
  if (!wingGuard.ok) {
    res.status(wingGuard.status).json({ error: wingGuard.error });
    return;
  }
  db.prepare('DELETE FROM timetable WHERE id = ?').run(id);
  logAudit(req.user!.username, req.user!.role, 'TIMETABLE_DELETED', `Timetable #${id}`, 'Deleted timetable period');
  res.json({ ok: true });
});

app.post('/api/timetable/bulk-delete', requireAuth, requireRoles('ADMIN', 'WING_HEAD', 'TEACHER'), (req: AuthedRequest, res) => {
  const ids = parseIdList(req.body?.ids);
  if (!ids) {
    res.status(400).json({ error: 'Select valid timetable periods to delete.' });
    return;
  }
  const ph = ids.map(() => '?').join(',');
  const rows = db.prepare(`SELECT DISTINCT classId FROM timetable WHERE id IN (${ph})`).all(...ids) as Array<{ classId: number }>;
  for (const r of rows) {
    if (req.user!.role === 'TEACHER' && req.user!.assignedClassId && Number(req.user!.assignedClassId) !== Number(r.classId)) {
      res.status(403).json({ error: 'Selection includes timetable periods from another class.' });
      return;
    }
    const g = checkWingClassAccess(req, Number(r.classId));
    if (!g.ok) {
      res.status(g.status).json({ error: g.error });
      return;
    }
  }
  const info = db.prepare(`DELETE FROM timetable WHERE id IN (${ph})`).run(...ids);
  logAudit(req.user!.username, req.user!.role, 'TIMETABLE_BULK_DELETED', `${info.changes} periods`, `Bulk deleted ${info.changes} timetable periods`);
  res.json({ ok: true, deletedCount: info.changes });
});

app.get('/api/gallery', requireAuth, (_req, res) => {
  res.json(db.prepare('SELECT * FROM gallery ORDER BY id DESC').all());
});

app.post('/api/teacher/gallery', requireAuth, requireRoles('TEACHER', 'WING_HEAD', 'ADMIN'), (req: AuthedRequest, res) => {
  const { title, category, date, description, mediaUrl, mediaType } = req.body;
  const info = db
    .prepare('INSERT INTO gallery (title, category, date, description, mediaUrl, mediaType, uploadedBy) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(
      title,
      category || 'Campus',
      date || new Date().toISOString().slice(0, 10),
      description || '',
      mediaUrl || '/src/assets/images/gallery_computer_lab_1796037004291.jpg',
      mediaType || 'image',
      req.user!.fullName
    );
  res.json({ id: Number(info.lastInsertRowid), ok: true });
});

app.put('/api/teacher/gallery/:id', requireAuth, requireRoles('TEACHER', 'WING_HEAD', 'ADMIN'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM gallery WHERE id = ?').get(id) as any;
  if (!existing) {
    res.status(404).json({ error: 'Gallery item not found.' });
    return;
  }
  const b = req.body || {};
  const cleanTitle = String(b.title ?? existing.title).trim();
  if (!cleanTitle) {
    res.status(400).json({ error: 'Photo title is required.' });
    return;
  }
  db.prepare('UPDATE gallery SET title = ?, category = ?, date = ?, description = ?, mediaUrl = ?, mediaType = ? WHERE id = ?').run(
    cleanTitle,
    String(b.category ?? existing.category ?? 'Campus'),
    String(b.date ?? existing.date ?? new Date().toISOString().slice(0, 10)),
    String(b.description ?? existing.description ?? ''),
    String(b.mediaUrl ?? existing.mediaUrl ?? '/src/assets/images/gallery_computer_lab_1796037004291.jpg'),
    String(b.mediaType ?? existing.mediaType ?? 'image'),
    id
  );
  logAudit(req.user!.username, req.user!.role, 'GALLERY_ITEM_UPDATED', cleanTitle, `Updated gallery item #${id}`);
  res.json({ ok: true });
});

app.delete('/api/teacher/gallery/:id', requireAuth, requireRoles('TEACHER', 'WING_HEAD', 'ADMIN'), (req: AuthedRequest, res) => {
  db.prepare('DELETE FROM gallery WHERE id = ?').run(Number(req.params.id));
  logAudit(req.user!.username, req.user!.role, 'GALLERY_ITEM_DELETED', `Gallery #${req.params.id}`, 'Deleted campus gallery item');
  res.json({ ok: true });
});

app.post('/api/teacher/gallery/bulk-delete', requireAuth, requireRoles('TEACHER', 'WING_HEAD', 'ADMIN'), (req: AuthedRequest, res) => {
  const ids = parseIdList(req.body?.ids);
  if (!ids) {
    res.status(400).json({ error: 'Select valid gallery items to delete.' });
    return;
  }
  const ph = ids.map(() => '?').join(',');
  const info = db.prepare(`DELETE FROM gallery WHERE id IN (${ph})`).run(...ids);
  logAudit(req.user!.username, req.user!.role, 'GALLERY_BULK_DELETED', `${info.changes} items`, `Bulk deleted ${info.changes} gallery items`);
  res.json({ ok: true, deletedCount: info.changes });
});

function formatClassLabel(name?: string | null, section?: string | null): string {
  const n = String(name || '').trim();
  const s = String(section || '').trim();
  if (!n && !s) return '';
  if (!s || n.toLowerCase() === s.toLowerCase()) return n || s;
  return `${n} - ${s}`;
}

function getCallerAcademicScope(user: NonNullable<AuthedRequest['user']>): {
  studentClassId: number | null;
  studentWingId: number | null;
  taughtClassIds: number[];
} {
  let studentClassId: number | null = user.assignedClassId ? Number(user.assignedClassId) : null;
  let studentWingId: number | null = user.wingId ? Number(user.wingId) : null;

  if (user.role === 'STUDENT') {
    const stu = db
      .prepare('SELECT id, classId FROM students WHERE UPPER(schoolId) = UPPER(?) LIMIT 1')
      .get(user.username) as { id: number; classId: number } | undefined;
    if (stu?.classId) {
      studentClassId = Number(stu.classId);
    } else {
      const linked = db
        .prepare(
          `SELECT s.classId FROM parent_links pl
           JOIN students s ON s.id = pl.studentId
           WHERE pl.parentUserId = ?
           ORDER BY pl.id ASC LIMIT 1`
        )
        .get(user.id) as { classId: number } | undefined;
      if (linked?.classId) studentClassId = Number(linked.classId);
    }
  }

  if (studentClassId && !studentWingId) {
    const cls = db.prepare('SELECT wingId FROM classes WHERE id = ?').get(studentClassId) as
      | { wingId: number | null }
      | undefined;
    if (cls?.wingId) studentWingId = Number(cls.wingId);
  }

  const taughtClassIds: number[] = [];
  if (user.role === 'TEACHER') {
    if (user.assignedClassId) taughtClassIds.push(Number(user.assignedClassId));
    const rows = db
      .prepare('SELECT DISTINCT classId FROM class_subjects WHERE teacherId = ?')
      .all(user.id) as Array<{ classId: number }>;
    for (const r of rows) {
      if (r.classId && !taughtClassIds.includes(Number(r.classId))) {
        taughtClassIds.push(Number(r.classId));
      }
    }
  }

  return { studentClassId, studentWingId, taughtClassIds };
}

function loadMessageContacts(
  user: NonNullable<AuthedRequest['user']>,
  searchQuery = ''
): Array<{
  id: number;
  username: string;
  role: string;
  fullName: string;
  designation: string;
  department: string;
  assignedClassId: number | null;
  className: string;
  wingId: number | null;
  wingName: string;
  subjects: string;
  isMyClassTeacher: boolean;
  isMyWing: boolean;
}> {
  const { studentClassId, studentWingId, taughtClassIds } = getCallerAcademicScope(user);
  const q = String(searchQuery || '').trim().toLowerCase();

  // Aggregate subjects per teacher so every teacher displays what they teach
  const subjectRows = db
    .prepare(
      `SELECT cs.teacherId, cs.classId, sub.name AS subjectName
       FROM class_subjects cs
       JOIN subjects sub ON sub.id = cs.subjectId`
    )
    .all() as Array<{ teacherId: number; classId: number; subjectName: string }>;

  const teacherSubjectsMap = new Map<number, Set<string>>();
  const studentClassTeacherIds = new Set<number>();
  for (const sr of subjectRows) {
    if (!teacherSubjectsMap.has(sr.teacherId)) {
      teacherSubjectsMap.set(sr.teacherId, new Set<string>());
    }
    teacherSubjectsMap.get(sr.teacherId)!.add(sr.subjectName);
    if (studentClassId && Number(sr.classId) === studentClassId) {
      studentClassTeacherIds.add(Number(sr.teacherId));
    }
  }

  const facultyRoles =
    user.role === 'STUDENT'
      ? ['TEACHER', 'WING_HEAD', 'ADMIN']
      : ['TEACHER', 'WING_HEAD', 'ADMIN', 'ENROLLMENT_STAFF', 'FEE_STAFF'];
  const rolePlaceholders = facultyRoles.map(() => '?').join(',');

  // Load ALL active faculty/leadership without truncation
  const facultyRows = db
    .prepare(
      `SELECT u.id, u.username, u.role, u.fullName,
              COALESCE(u.designation, '') AS designation,
              COALESCE(u.department, '') AS department,
              u.assignedClassId,
              c.name AS rawClassName,
              c.section AS rawClassSection,
              COALESCE(u.wingId, c.wingId) AS resolvedWingId,
              COALESCE(w.name, '') AS wingName
       FROM users u
       LEFT JOIN classes c ON c.id = u.assignedClassId
       LEFT JOIN wings w ON w.id = COALESCE(u.wingId, c.wingId)
       WHERE u.id != ?
         AND UPPER(COALESCE(u.status, 'ACTIVE')) = 'ACTIVE'
         AND u.role IN (${rolePlaceholders})
       ORDER BY
         CASE u.role
           WHEN 'TEACHER' THEN 1
           WHEN 'WING_HEAD' THEN 2
           WHEN 'ADMIN' THEN 3
           WHEN 'ENROLLMENT_STAFF' THEN 4
           ELSE 5
         END,
         u.fullName COLLATE NOCASE ASC`
    )
    .all(user.id, ...facultyRoles) as Array<any>;

  // Load relevant students for faculty/leadership roles (or search matches)
  let studentRows: Array<any> = [];
  if (user.role === 'TEACHER') {
    if (q) {
      const like = `%${q}%`;
      studentRows = db
        .prepare(
          `SELECT u.id, u.username, u.role, u.fullName,
                  COALESCE(u.designation, '') AS designation,
                  COALESCE(u.department, '') AS department,
                  COALESCE(s.classId, u.assignedClassId) AS assignedClassId,
                  c.name AS rawClassName,
                  c.section AS rawClassSection,
                  COALESCE(c.wingId, u.wingId) AS resolvedWingId,
                  COALESCE(w.name, '') AS wingName
           FROM users u
           LEFT JOIN students s ON UPPER(s.schoolId) = UPPER(u.username)
           LEFT JOIN classes c ON c.id = COALESCE(s.classId, u.assignedClassId)
           LEFT JOIN wings w ON w.id = COALESCE(c.wingId, u.wingId)
           WHERE u.role = 'STUDENT'
             AND UPPER(COALESCE(u.status, 'ACTIVE')) = 'ACTIVE'
             AND (
               LOWER(u.fullName) LIKE ?
               OR LOWER(u.username) LIKE ?
               OR LOWER(COALESCE(c.name, '')) LIKE ?
               OR LOWER(COALESCE(c.section, '')) LIKE ?
               OR LOWER(COALESCE(w.name, '')) LIKE ?
             )
           ORDER BY u.fullName COLLATE NOCASE ASC
           LIMIT 150`
        )
        .all(like, like, like, like, like) as Array<any>;
    } else if (taughtClassIds.length > 0) {
      const classPh = taughtClassIds.map(() => '?').join(',');
      studentRows = db
        .prepare(
          `SELECT u.id, u.username, u.role, u.fullName,
                  COALESCE(u.designation, '') AS designation,
                  COALESCE(u.department, '') AS department,
                  COALESCE(s.classId, u.assignedClassId) AS assignedClassId,
                  c.name AS rawClassName,
                  c.section AS rawClassSection,
                  COALESCE(c.wingId, u.wingId) AS resolvedWingId,
                  COALESCE(w.name, '') AS wingName
           FROM users u
           LEFT JOIN students s ON UPPER(s.schoolId) = UPPER(u.username)
           LEFT JOIN classes c ON c.id = COALESCE(s.classId, u.assignedClassId)
           LEFT JOIN wings w ON w.id = COALESCE(c.wingId, u.wingId)
           WHERE u.role = 'STUDENT'
             AND UPPER(COALESCE(u.status, 'ACTIVE')) = 'ACTIVE'
             AND COALESCE(s.classId, u.assignedClassId) IN (${classPh})
           ORDER BY CASE WHEN COALESCE(s.classId, u.assignedClassId) = ? THEN 0 ELSE 1 END,
                    COALESCE(s.rollNumber, 9999) ASC,
                    u.fullName COLLATE NOCASE ASC
           LIMIT 250`
        )
        .all(...taughtClassIds, Number(user.assignedClassId || 0)) as Array<any>;
    }
  } else if (user.role === 'WING_HEAD' || user.role === 'ADMIN' || user.role === 'ENROLLMENT_STAFF' || user.role === 'FEE_STAFF') {
    if (q) {
      const like = `%${q}%`;
      studentRows = db
        .prepare(
          `SELECT u.id, u.username, u.role, u.fullName,
                  COALESCE(u.designation, '') AS designation,
                  COALESCE(u.department, '') AS department,
                  COALESCE(s.classId, u.assignedClassId) AS assignedClassId,
                  c.name AS rawClassName,
                  c.section AS rawClassSection,
                  COALESCE(c.wingId, u.wingId) AS resolvedWingId,
                  COALESCE(w.name, '') AS wingName
           FROM users u
           LEFT JOIN students s ON UPPER(s.schoolId) = UPPER(u.username)
           LEFT JOIN classes c ON c.id = COALESCE(s.classId, u.assignedClassId)
           LEFT JOIN wings w ON w.id = COALESCE(c.wingId, u.wingId)
           WHERE u.role = 'STUDENT'
             AND UPPER(COALESCE(u.status, 'ACTIVE')) = 'ACTIVE'
             AND (
               LOWER(u.fullName) LIKE ?
               OR LOWER(u.username) LIKE ?
               OR LOWER(COALESCE(c.name, '')) LIKE ?
               OR LOWER(COALESCE(c.section, '')) LIKE ?
               OR LOWER(COALESCE(w.name, '')) LIKE ?
             )
           ORDER BY u.fullName COLLATE NOCASE ASC
           LIMIT 150`
        )
        .all(like, like, like, like, like) as Array<any>;
    } else if (user.role === 'WING_HEAD' && studentWingId) {
      studentRows = db
        .prepare(
          `SELECT u.id, u.username, u.role, u.fullName,
                  COALESCE(u.designation, '') AS designation,
                  COALESCE(u.department, '') AS department,
                  COALESCE(s.classId, u.assignedClassId) AS assignedClassId,
                  c.name AS rawClassName,
                  c.section AS rawClassSection,
                  COALESCE(c.wingId, u.wingId) AS resolvedWingId,
                  COALESCE(w.name, '') AS wingName
           FROM users u
           LEFT JOIN students s ON UPPER(s.schoolId) = UPPER(u.username)
           LEFT JOIN classes c ON c.id = COALESCE(s.classId, u.assignedClassId)
           LEFT JOIN wings w ON w.id = COALESCE(c.wingId, u.wingId)
           WHERE u.role = 'STUDENT'
             AND UPPER(COALESCE(u.status, 'ACTIVE')) = 'ACTIVE'
             AND COALESCE(c.wingId, u.wingId) = ?
           ORDER BY c.id ASC, COALESCE(s.rollNumber, 9999) ASC, u.fullName COLLATE NOCASE ASC
           LIMIT 200`
        )
        .all(studentWingId) as Array<any>;
    } else {
      studentRows = db
        .prepare(
          `SELECT u.id, u.username, u.role, u.fullName,
                  COALESCE(u.designation, '') AS designation,
                  COALESCE(u.department, '') AS department,
                  COALESCE(s.classId, u.assignedClassId) AS assignedClassId,
                  c.name AS rawClassName,
                  c.section AS rawClassSection,
                  COALESCE(c.wingId, u.wingId) AS resolvedWingId,
                  COALESCE(w.name, '') AS wingName
           FROM users u
           LEFT JOIN students s ON UPPER(s.schoolId) = UPPER(u.username)
           LEFT JOIN classes c ON c.id = COALESCE(s.classId, u.assignedClassId)
           LEFT JOIN wings w ON w.id = COALESCE(c.wingId, u.wingId)
           WHERE u.role = 'STUDENT'
             AND UPPER(COALESCE(u.status, 'ACTIVE')) = 'ACTIVE'
           ORDER BY c.id ASC, COALESCE(s.rollNumber, 9999) ASC, u.fullName COLLATE NOCASE ASC
           LIMIT 150`
        )
        .all() as Array<any>;
    }
  }

  const mapContact = (r: any) => {
    const className = formatClassLabel(r.rawClassName, r.rawClassSection);
    const wingId = r.resolvedWingId ? Number(r.resolvedWingId) : null;
    const assignedClassId = r.assignedClassId ? Number(r.assignedClassId) : null;
    const subjectSet = teacherSubjectsMap.get(Number(r.id));
    const subjects = subjectSet ? Array.from(subjectSet).slice(0, 4).join(', ') : '';
    const isHomeroomTeacher =
      user.role === 'STUDENT' &&
      r.role === 'TEACHER' &&
      Boolean(studentClassId && assignedClassId === studentClassId);
    const teachesStudentClass =
      user.role === 'STUDENT' && r.role === 'TEACHER' && studentClassTeacherIds.has(Number(r.id));
    const isMyClassTeacher = isHomeroomTeacher || teachesStudentClass;
    const isMyWing = Boolean(studentWingId && wingId === studentWingId);

    return {
      id: Number(r.id),
      username: String(r.username || ''),
      role: String(r.role || ''),
      fullName: String(r.fullName || ''),
      designation: String(r.designation || ''),
      department: String(r.department || ''),
      assignedClassId,
      className,
      wingId,
      wingName: String(r.wingName || ''),
      subjects,
      isMyClassTeacher,
      isMyWing,
    };
  };

  let mappedFaculty = facultyRows.map(mapContact);
  if (q) {
    mappedFaculty = mappedFaculty.filter((c) => {
      const hay = `${c.fullName} ${c.username} ${c.role} ${c.designation} ${c.department} ${c.className} ${c.wingName} ${c.subjects}`.toLowerCase();
      return hay.includes(q);
    });
  }

  // Sort faculty so student's homeroom teacher, wing teachers, and wing head appear at the top, followed by ALL other teachers
  mappedFaculty.sort((a, b) => {
    if (user.role === 'STUDENT') {
      const aHomeroom = studentClassId && a.assignedClassId === studentClassId ? 0 : 1;
      const bHomeroom = studentClassId && b.assignedClassId === studentClassId ? 0 : 1;
      if (aHomeroom !== bHomeroom) return aHomeroom - bHomeroom;

      const aMy = a.isMyClassTeacher ? 0 : 1;
      const bMy = b.isMyClassTeacher ? 0 : 1;
      if (aMy !== bMy) return aMy - bMy;

      const aWing = a.isMyWing ? 0 : 1;
      const bWing = b.isMyWing ? 0 : 1;
      if (aWing !== bWing) return aWing - bWing;
    }

    const roleRank = (role: string) =>
      role === 'TEACHER' ? 1 : role === 'WING_HEAD' ? 2 : role === 'ADMIN' ? 3 : 4;
    const ra = roleRank(a.role);
    const rb = roleRank(b.role);
    if (ra !== rb) return ra - rb;

    return a.fullName.localeCompare(b.fullName);
  });

  const mappedStudents = studentRows.map(mapContact);

  // For teachers, put their class students first OR keep all teachers alongside class students clearly
  return user.role === 'TEACHER'
    ? [...mappedFaculty, ...mappedStudents]
    : [...mappedFaculty, ...mappedStudents];
}

app.get('/api/messages/contacts', requireAuth, (req: AuthedRequest, res) => {
  const q = String(req.query.q || '').trim();
  const contacts = loadMessageContacts(req.user!, q);
  res.json({ contacts });
});

app.get('/api/messages', requireAuth, (req: AuthedRequest, res) => {
  const rows = db
    .prepare(`
      SELECT m.*,
             u1.username AS senderUsername,
             u2.fullName AS recipientName,
             u2.role AS recipientRole,
             u2.username AS recipientUsername
      FROM messages m
      LEFT JOIN users u1 ON u1.id = m.senderId
      LEFT JOIN users u2 ON u2.id = m.recipientId
      WHERE m.senderId = ? OR m.recipientId = ?
      ORDER BY m.id DESC
    `)
    .all(req.user!.id, req.user!.id);

  const contacts = loadMessageContacts(req.user!, String(req.query.q || ''));
  res.json({ messages: rows, contacts });
});

app.post('/api/messages', requireAuth, (req: AuthedRequest, res) => {
  const { recipientId, subject, body, attachmentName, attachmentUrl, attachmentSize, attachmentMime } = req.body || {};
  const targetId = Number(recipientId);
  if (!Number.isInteger(targetId) || targetId <= 0) {
    res.status(400).json({ error: 'Please select a valid recipient.' });
    return;
  }

  const recipient = db
    .prepare("SELECT id, username, role, fullName, status FROM users WHERE id = ? AND UPPER(COALESCE(status, 'ACTIVE')) = 'ACTIVE'")
    .get(targetId) as { id: number; username: string; role: string; fullName: string; status: string } | undefined;
  if (!recipient) {
    res.status(404).json({ error: 'Selected recipient account was not found or is inactive.' });
    return;
  }

  const cleanBody = String(body || '').trim();
  const cleanAttachName = String(attachmentName || '').trim();
  const cleanAttachUrl = String(attachmentUrl || '').trim();
  if (!cleanBody && !cleanAttachUrl) {
    res.status(400).json({ error: 'Please enter a message or attach a file.' });
    return;
  }

  const cleanSubject = String(subject || '').trim() || 'Portal Message';
  const now = new Date().toISOString();

  const info = db
    .prepare(
      'INSERT INTO messages (senderId, recipientId, senderName, senderRole, subject, body, attachmentName, attachmentUrl, attachmentSize, attachmentMime, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    )
    .run(
      req.user!.id,
      recipient.id,
      req.user!.fullName,
      req.user!.role,
      cleanSubject,
      cleanBody,
      cleanAttachName,
      cleanAttachUrl,
      Number(attachmentSize || 0),
      String(attachmentMime || '').trim(),
      now
    );

  if (recipient.id !== req.user!.id) {
    const snippet = cleanBody ? cleanBody.slice(0, 120) : `Attachment: ${cleanAttachName || 'File'}`;
    db.prepare(
      'INSERT INTO notifications (userId, title, body, category, targetTab, isRead, createdAt) VALUES (?, ?, ?, ?, ?, 0, ?)'
    ).run(
      recipient.id,
      `New message from ${req.user!.fullName}`,
      `${cleanSubject} — ${snippet}`,
      'Messages',
      'messages',
      now
    );
  }

  const created = db
    .prepare(`
      SELECT m.*,
             u1.username AS senderUsername,
             u2.fullName AS recipientName,
             u2.role AS recipientRole,
             u2.username AS recipientUsername
      FROM messages m
      LEFT JOIN users u1 ON u1.id = m.senderId
      LEFT JOIN users u2 ON u2.id = m.recipientId
      WHERE m.id = ?
    `)
    .get(Number(info.lastInsertRowid));

  res.json({ id: Number(info.lastInsertRowid), ok: true, message: created });
});

app.patch('/api/messages/:id/read', requireAuth, (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const now = new Date().toISOString();
  db.prepare('UPDATE messages SET readAt = COALESCE(readAt, ?) WHERE id = ? AND recipientId = ?').run(
    now,
    id,
    req.user!.id
  );
  res.json({ ok: true, readAt: now });
});

app.post('/api/messages/read-all', requireAuth, (req: AuthedRequest, res) => {
  const now = new Date().toISOString();
  const info = db
    .prepare('UPDATE messages SET readAt = ? WHERE recipientId = ? AND readAt IS NULL')
    .run(now, req.user!.id);
  res.json({ ok: true, updatedCount: info.changes });
});

app.delete('/api/messages/:id', requireAuth, (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const info =
    req.user!.role === 'ADMIN'
      ? db.prepare('DELETE FROM messages WHERE id = ?').run(id)
      : db.prepare('DELETE FROM messages WHERE id = ? AND (senderId = ? OR recipientId = ?)').run(id, req.user!.id, req.user!.id);
  if (info.changes === 0) {
    res.status(404).json({ error: 'Message not found or unauthorized.' });
    return;
  }
  res.json({ ok: true });
});

app.post('/api/messages/bulk-delete', requireAuth, (req: AuthedRequest, res) => {
  const ids = parseIdList(req.body?.ids);
  if (!ids) {
    res.status(400).json({ error: 'Select valid messages to delete.' });
    return;
  }
  const ph = ids.map(() => '?').join(',');
  const info =
    req.user!.role === 'ADMIN'
      ? db.prepare(`DELETE FROM messages WHERE id IN (${ph})`).run(...ids)
      : db.prepare(`DELETE FROM messages WHERE (senderId = ? OR recipientId = ?) AND id IN (${ph})`).run(req.user!.id, req.user!.id, ...ids);
  res.json({ ok: true, deletedCount: info.changes });
});

app.get('/api/notifications', requireAuth, (req: AuthedRequest, res) => {
  const rows = db
    .prepare('SELECT * FROM notifications WHERE userId = ? ORDER BY id DESC LIMIT 20')
    .all(req.user!.id)
    .map((r: any) => ({ ...r, isRead: Boolean(r.isRead) }));
  res.json(rows);
});

app.patch('/api/notifications/:id/read', requireAuth, (req: AuthedRequest, res) => {
  db.prepare('UPDATE notifications SET isRead = 1 WHERE id = ? AND userId = ?').run(Number(req.params.id), req.user!.id);
  res.json({ ok: true });
});

app.post('/api/notifications/read-all', requireAuth, (req: AuthedRequest, res) => {
  db.prepare('UPDATE notifications SET isRead = 1 WHERE userId = ?').run(req.user!.id);
  res.json({ ok: true });
});

// ---------- Large Chunked File Upload (Up to 4 GB) & Media Serving ----------
const MAX_UPLOAD_BYTES = 4 * 1024 * 1024 * 1024; // 4 GB
const UPLOAD_CHUNK_BYTES = 8 * 1024 * 1024; // 8 MB per chunk

const ALLOWED_DOCUMENT_AND_MEDIA_EXTS = new Set([
  '.pdf',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.xlsm',
  '.xlsb',
  '.csv',
  '.tsv',
  '.ods',
  '.odt',
  '.odp',
  '.ppt',
  '.pptx',
  '.ics',
  '.ical',
  '.pages',
  '.numbers',
  '.key',
  '.txt',
  '.md',
  '.rtf',
  '.json',
  '.xml',
  '.zip',
  '.rar',
  '.7z',
  '.tar',
  '.gz',
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.gif',
  '.bmp',
  '.tif',
  '.tiff',
  '.heic',
  '.heif',
  '.mp4',
  '.webm',
  '.mov',
  '.mkv',
  '.avi',
  '.mp3',
  '.wav',
  '.m4a',
  '.aac',
  '.ogg',
  '.ipynb',
  '.py',
  '.c',
  '.cpp',
  '.java',
  '.stl',
  '.obj',
  '.glb',
]);

interface ActiveUploadSession {
  uploadId: string;
  userId: number;
  username: string;
  role: string;
  originalName: string;
  storedName: string;
  ext: string;
  mimeType: string;
  expectedSize: number;
  receivedBytes: number;
  tempPath: string;
  finalPath: string;
  contextTag: string;
  createdAtMs: number;
}

const activeUploadSessions = new Map<string, ActiveUploadSession>();

function purgeStaleUploadSessions(): void {
  const cutoff = Date.now() - 2 * 60 * 60 * 1000;
  for (const [id, sess] of activeUploadSessions.entries()) {
    if (sess.createdAtMs < cutoff) {
      activeUploadSessions.delete(id);
      try {
        if (fs.existsSync(sess.tempPath)) fs.unlinkSync(sess.tempPath);
      } catch {
        // ignore cleanup failure
      }
    }
  }
}

function resolveMimeFallback(ext: string, providedMime?: string): string {
  const clean = String(providedMime || '').trim();
  if (clean && clean !== 'application/octet-stream') return clean;
  const map: Record<string, string> = {
    '.pdf': 'application/pdf',
    '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    '.xls': 'application/vnd.ms-excel',
    '.csv': 'text/csv',
    '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    '.doc': 'application/msword',
    '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    '.ppt': 'application/vnd.ms-powerpoint',
    '.zip': 'application/zip',
    '.rar': 'application/vnd.rar',
    '.7z': 'application/x-7z-compressed',
    '.tar': 'application/x-tar',
    '.gz': 'application/gzip',
    '.txt': 'text/plain; charset=utf-8',
    '.md': 'text/markdown; charset=utf-8',
    '.rtf': 'application/rtf',
    '.json': 'application/json',
    '.xml': 'application/xml',
    '.tsv': 'text/tab-separated-values',
    '.ods': 'application/vnd.oasis.opendocument.spreadsheet',
    '.odt': 'application/vnd.oasis.opendocument.text',
    '.odp': 'application/vnd.oasis.opendocument.presentation',
    '.ics': 'text/calendar; charset=utf-8',
    '.ical': 'text/calendar; charset=utf-8',
    '.bmp': 'image/bmp',
    '.tif': 'image/tiff',
    '.tiff': 'image/tiff',
    '.heic': 'image/heic',
    '.heif': 'image/heif',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.mp4': 'video/mp4',
    '.webm': 'video/webm',
    '.mov': 'video/quicktime',
    '.mp3': 'audio/mpeg',
  };
  return map[ext.toLowerCase()] || 'application/octet-stream';
}

app.post('/api/files/upload/init', requireAuth, (req: AuthedRequest, res) => {
  purgeStaleUploadSessions();
  const { fileName, mimeType, sizeBytes, contextTag } = req.body || {};
  const rawName = path.basename(String(fileName || '').trim());
  const size = Number(sizeBytes || 0);
  if (!rawName) {
    res.status(400).json({ error: 'File name is required.' });
    return;
  }
  const ext = path.extname(rawName).toLowerCase();
  if (!ext || !ALLOWED_DOCUMENT_AND_MEDIA_EXTS.has(ext)) {
    res.status(400).json({
      error:
        'Unsupported file type. Allowed formats include PDF, XLSX/XLS/CSV, DOC/DOCX, PPT/PPTX, ICS/iCal, ZIP/RAR/7Z, TXT, images, audio, and video.',
    });
    return;
  }
  if (!Number.isFinite(size) || size <= 0 || size > MAX_UPLOAD_BYTES) {
    res.status(400).json({ error: 'File size must be between 1 byte and 4 GB.' });
    return;
  }

  const uploadId = crypto.randomUUID();
  const storedName = `${crypto.randomUUID()}${ext}`;
  const tempPath = path.resolve(UPLOAD_CHUNKS_DIR, `${uploadId}.part`);
  const finalPath = path.resolve(UPLOAD_DIR, storedName);
  if (!tempPath.startsWith(UPLOAD_CHUNKS_DIR + path.sep) || !finalPath.startsWith(UPLOAD_DIR + path.sep)) {
    res.status(403).json({ error: 'Invalid upload destination.' });
    return;
  }
  fs.writeFileSync(tempPath, Buffer.alloc(0));

  activeUploadSessions.set(uploadId, {
    uploadId,
    userId: req.user!.id,
    username: req.user!.username,
    role: req.user!.role,
    originalName: rawName.slice(0, 180),
    storedName,
    ext,
    mimeType: resolveMimeFallback(ext, mimeType),
    expectedSize: size,
    receivedBytes: 0,
    tempPath,
    finalPath,
    contextTag: String(contextTag || 'general').slice(0, 60),
    createdAtMs: Date.now(),
  });

  res.json({
    ok: true,
    uploadId,
    chunkSizeBytes: UPLOAD_CHUNK_BYTES,
    maxBytes: MAX_UPLOAD_BYTES,
  });
});

app.put(
  '/api/files/upload/:uploadId/chunk',
  requireAuth,
  express.raw({ type: 'application/octet-stream', limit: '16mb' }),
  (req: AuthedRequest, res) => {
    const uploadId = String(req.params.uploadId || '');
    const sess = activeUploadSessions.get(uploadId);
    if (!sess) {
      res.status(404).json({ error: 'Upload session not found or expired.' });
      return;
    }
    if (sess.userId !== req.user!.id && req.user!.role !== 'ADMIN') {
      res.status(403).json({ error: 'You do not have permission to write to this upload session.' });
      return;
    }
    const chunk = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    if (chunk.length === 0) {
      res.status(400).json({ error: 'Empty chunk payload.' });
      return;
    }
    const offsetHeader = req.query.offset !== undefined ? Number(req.query.offset) : sess.receivedBytes;
    if (!Number.isFinite(offsetHeader) || offsetHeader !== sess.receivedBytes) {
      res.status(409).json({
        error: `Chunk offset mismatch. Expected ${sess.receivedBytes}, received ${offsetHeader}.`,
        expectedOffset: sess.receivedBytes,
      });
      return;
    }
    if (sess.receivedBytes + chunk.length > MAX_UPLOAD_BYTES || sess.receivedBytes + chunk.length > sess.expectedSize) {
      res.status(400).json({ error: 'Upload exceeds declared size or 4 GB maximum limit.' });
      return;
    }
    if (!sess.tempPath.startsWith(UPLOAD_CHUNKS_DIR + path.sep)) {
      res.status(403).json({ error: 'Invalid upload path.' });
      return;
    }
    fs.appendFileSync(sess.tempPath, chunk);
    sess.receivedBytes += chunk.length;
    res.json({
      ok: true,
      receivedBytes: sess.receivedBytes,
      expectedSize: sess.expectedSize,
    });
  }
);

app.post('/api/files/upload/:uploadId/complete', requireAuth, (req: AuthedRequest, res) => {
  const uploadId = String(req.params.uploadId || '');
  const sess = activeUploadSessions.get(uploadId);
  if (!sess) {
    res.status(404).json({ error: 'Upload session not found or already finalized.' });
    return;
  }
  if (sess.userId !== req.user!.id && req.user!.role !== 'ADMIN') {
    res.status(403).json({ error: 'Unauthorized upload finalization.' });
    return;
  }
  if (sess.receivedBytes !== sess.expectedSize || !fs.existsSync(sess.tempPath)) {
    res.status(400).json({
      error: `Incomplete file upload (${sess.receivedBytes} of ${sess.expectedSize} bytes received).`,
    });
    return;
  }
  if (!sess.finalPath.startsWith(UPLOAD_DIR + path.sep)) {
    res.status(403).json({ error: 'Invalid destination path.' });
    return;
  }

  fs.renameSync(sess.tempPath, sess.finalPath);
  activeUploadSessions.delete(uploadId);

  const stat = fs.statSync(sess.finalPath);
  const nowIso = new Date().toISOString();
  db.prepare(`
    INSERT OR REPLACE INTO uploaded_files (
      storedName, originalName, mimeType, ext, sizeBytes,
      uploaderUserId, uploaderUsername, uploaderRole, contextTag, createdAt
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    sess.storedName,
    sess.originalName,
    sess.mimeType,
    sess.ext,
    stat.size,
    sess.userId,
    sess.username,
    sess.role,
    sess.contextTag,
    nowIso
  );

  logAudit(
    sess.username,
    sess.role,
    'FILE_UPLOADED',
    sess.originalName,
    `Uploaded ${sess.originalName} (${stat.size} bytes) [${sess.contextTag}]`
  );

  const mediaType = sess.mimeType.startsWith('video/')
    ? 'video'
    : sess.mimeType.startsWith('image/')
    ? 'image'
    : 'document';

  res.json({
    ok: true,
    url: `/api/files/${sess.storedName}`,
    storedName: sess.storedName,
    fileName: sess.originalName,
    mimeType: sess.mimeType,
    sizeBytes: stat.size,
    mediaType,
  });
});

app.delete('/api/files/upload/:uploadId', requireAuth, (req: AuthedRequest, res) => {
  const uploadId = String(req.params.uploadId || '');
  const sess = activeUploadSessions.get(uploadId);
  if (sess && (sess.userId === req.user!.id || req.user!.role === 'ADMIN')) {
    activeUploadSessions.delete(uploadId);
    try {
      if (fs.existsSync(sess.tempPath)) fs.unlinkSync(sess.tempPath);
    } catch {
      // ignore cleanup error
    }
  }
  res.json({ ok: true });
});

app.get('/api/files/:storedName', (req, res) => {
  const storedName = String(req.params.storedName || '');
  if (!/^[a-f0-9-]+\.[a-z0-9]{1,8}$/i.test(storedName)) {
    res.status(404).end();
    return;
  }
  const resolved = path.resolve(UPLOAD_DIR, storedName);
  if (!resolved.startsWith(UPLOAD_DIR + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'Requested file not found.' });
    return;
  }
  const meta = db
    .prepare('SELECT originalName, mimeType FROM uploaded_files WHERE storedName = ?')
    .get(storedName) as { originalName: string; mimeType: string } | undefined;

  const downloadMode = req.query.download === '1' || req.query.download === 'true';
  const rawDisplayName = (meta?.originalName || storedName).replace(/[\r\n\\]/g, '_');
  const asciiDisplayName = rawDisplayName.replace(/[^\x20-\x7E]/g, '_').replace(/"/g, "'") || storedName;
  const encodedDisplayName = encodeURIComponent(rawDisplayName);
  const mime = meta?.mimeType || 'application/octet-stream';
  const isInlineSafe = !downloadMode && (mime.startsWith('image/') || mime.startsWith('video/') || mime === 'application/pdf');

  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Type', mime);
  res.setHeader(
    'Content-Disposition',
    `${isInlineSafe ? 'inline' : 'attachment'}; filename="${asciiDisplayName}"; filename*=UTF-8''${encodedDisplayName}`
  );
  res.sendFile(resolved);
});

// ---------- Legacy Media File Upload & Serving ----------
const ALLOWED_MEDIA_MIMES: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'video/mp4': '.mp4',
  'video/webm': '.webm',
};

app.post('/api/media/upload', requireAuth, requireRoles('ADMIN', 'WING_HEAD', 'TEACHER'), (req: AuthedRequest, res) => {
  const { mimeType, base64Data } = req.body as { fileName?: string; mimeType?: string; base64Data?: string };
  const ext = mimeType ? ALLOWED_MEDIA_MIMES[mimeType.toLowerCase()] : undefined;
  if (!ext || !base64Data) {
    res.status(400).json({ error: 'Allowed formats: JPG, PNG, WEBP, GIF, MP4, WEBM.' });
    return;
  }
  const cleanB64 = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
  const buf = Buffer.from(cleanB64, 'base64');
  if (buf.length === 0 || buf.length > 10 * 1024 * 1024) {
    res.status(400).json({ error: 'Uploaded media must be between 1 byte and 10 MB.' });
    return;
  }
  const safeFileName = `${crypto.randomUUID()}${ext}`;
  const targetPath = path.resolve(UPLOAD_DIR, safeFileName);
  if (!targetPath.startsWith(UPLOAD_DIR + path.sep)) {
    res.status(403).json({ error: 'Invalid upload destination.' });
    return;
  }
  fs.writeFileSync(targetPath, buf);
  res.json({
    ok: true,
    url: `/api/media/${safeFileName}`,
    mediaType: mimeType!.toLowerCase().startsWith('video/') ? 'video' : 'image',
    fileName: safeFileName,
  });
});

app.get('/api/media/:filename', (req, res) => {
  const filename = String(req.params.filename || '');
  if (!/^[a-f0-9-]+\.(jpg|png|webp|gif|mp4|webm)$/i.test(filename)) {
    res.status(404).end();
    return;
  }
  const resolved = path.resolve(UPLOAD_DIR, filename);
  if (!resolved.startsWith(UPLOAD_DIR + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).end();
    return;
  }
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.sendFile(resolved);
});

// ---------- Global Smart Campus Search (Role-Scoped) ----------
app.get('/api/search', requireAuth, (req: AuthedRequest, res) => {
  const q = String(req.query.q || '').trim();
  if (!q) {
    res.json({ students: [], teachers: [], notices: [] });
    return;
  }
  const like = `%${q}%`;
  let students: any[] = [];
  if (req.user!.role === 'STUDENT') {
    students = db
      .prepare(`
        SELECT s.id, s.schoolId, s.fullName, (c.name || ' - ' || c.section) AS className, s.rollNumber
        FROM students s
        JOIN classes c ON c.id = s.classId
        WHERE UPPER(s.schoolId) = UPPER(?) AND (s.schoolId LIKE ? OR s.fullName LIKE ?)
        LIMIT 8
      `)
      .all(req.user!.username, like, like);
  } else if (req.user!.role === 'WING_HEAD') {
    students = db
      .prepare(`
        SELECT s.id, s.schoolId, s.fullName, (c.name || ' - ' || c.section) AS className, s.rollNumber
        FROM students s
        JOIN classes c ON c.id = s.classId
        WHERE c.wingId = ? AND (s.schoolId LIKE ? OR s.fullName LIKE ?)
        LIMIT 8
      `)
      .all(req.user!.wingId ?? -1, like, like);
  } else {
    students = db
      .prepare(`
        SELECT s.id, s.schoolId, s.fullName, (c.name || ' - ' || c.section) AS className, s.rollNumber
        FROM students s
        JOIN classes c ON c.id = s.classId
        WHERE s.schoolId LIKE ? OR s.fullName LIKE ?
        LIMIT 8
      `)
      .all(like, like);
  }
  const teachers = db
    .prepare("SELECT id, username, fullName FROM users WHERE role = 'TEACHER' AND (username LIKE ? OR fullName LIKE ?) LIMIT 5")
    .all(like, like);
  const notices = db.prepare('SELECT id, title, category FROM notices WHERE title LIKE ? LIMIT 5').all(like);
  res.json({ students, teachers, notices });
});

// ---------- MVA Voice Assistant (Gemini 4 + Live Portal Knowledge) ----------
app.post('/api/assistant/ask', async (req, res) => {
  await handleAssistantAsk(req, res, {
    db,
    verifyToken,
    parseCookies,
  });
});

// ---------- Unmatched API JSON 404 ----------
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// ---------- Start Vite Dev or Static Production Server ----------
async function startServer() {
  const distDir = path.resolve(process.cwd(), 'dist');
  const distIndex = path.join(distDir, 'index.html');
  if (process.env.NODE_ENV !== 'production' || !fs.existsSync(distIndex)) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API endpoint not found.' });
        return;
      }
      res.sendFile(distIndex);
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[MVA Burhanpur Server] Listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
