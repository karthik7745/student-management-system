import { Router } from 'express';
import { db, logActivity } from '../db.ts';
import { seedCampusDataset } from '../seed.ts';
import {
  cleanDate,
  cleanEmail,
  cleanInt,
  cleanString,
  hashPassword,
  requireAuth,
  signJwt,
  verifyPassword,
} from '../security.ts';

export const authRouter = Router();

authRouter.get('/bootstrap-status', (_req, res) => {
  const adminRow = db
    .prepare("SELECT COUNT(*) as count FROM users WHERE role = 'admin'")
    .get() as { count: number };
  res.json({
    adminExists: adminRow.count > 0,
    envPasscodeConfigured: Boolean(
      process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0
    ),
  });
});

authRouter.post('/bootstrap-admin', (req, res) => {
  const existingAdmin = db
    .prepare("SELECT COUNT(*) as count FROM users WHERE role = 'admin'")
    .get() as { count: number };

  if (existingAdmin.count > 0) {
    res.status(409).json({
      error: 'Administrator account already exists. Please sign in normally.',
    });
    return;
  }

  const envPasscode = process.env.ADMIN_PASSCODE?.trim();
  if (envPasscode) {
    const providedPasscode = cleanString(req.body?.passcode, 128);
    if (!providedPasscode || providedPasscode !== envPasscode) {
      res.status(403).json({ error: 'Invalid administrator setup passcode.' });
      return;
    }
  }

  const name = cleanString(req.body?.name, 100);
  const email = cleanEmail(req.body?.email);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const seedSample = Boolean(req.body?.seedSampleData);
  const samplePassword =
    typeof req.body?.sampleAccountPassword === 'string'
      ? req.body.sampleAccountPassword
      : '';

  if (!name || !email || password.length < 8) {
    res.status(400).json({
      error: 'Full name, valid email, and password (at least 8 characters) are required.',
    });
    return;
  }

  if (seedSample && samplePassword && samplePassword.length < 8) {
    res.status(400).json({
      error: 'Optional demo account password must be at least 8 characters.',
    });
    return;
  }

  const duplicateEmail = db
    .prepare('SELECT id FROM users WHERE email = ?')
    .get(email);
  if (duplicateEmail) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const passwordHash = hashPassword(password);
  const result = db
    .prepare(
      `INSERT INTO users (name, email, password_hash, role, active)
       VALUES (?, ?, ?, 'admin', 1)`
    )
    .run(name, email, passwordHash);

  const userId = Number(result.lastInsertRowid);
  logActivity(userId, name, 'admin', 'SETUP', 'user', 'Created primary institution administrator');

  let seedSummary = null;
  if (seedSample) {
    seedSummary = seedCampusDataset(userId, name, samplePassword || undefined);
  }

  const token = signJwt({ id: userId, email, role: 'admin', name });
  res.status(201).json({
    token,
    user: {
      id: userId,
      name,
      email,
      role: 'admin',
      linked_student_id: null,
      linked_teacher_id: null,
    },
    seedSummary,
  });
});

authRouter.post('/register', (req, res) => {
  const requestedRole = cleanString(req.body?.role, 20).toLowerCase();
  if (requestedRole === 'admin' || requestedRole === 'teacher') {
    res.status(403).json({
      error:
        'Public registration is restricted to Student accounts. Administrators provision faculty and admin accounts.',
    });
    return;
  }

  const name = cleanString(req.body?.name, 100);
  const email = cleanEmail(req.body?.email);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const studentCode = cleanString(req.body?.student_id, 40);
  const phone = cleanString(req.body?.phone, 30);
  const department = cleanString(req.body?.department, 80);
  const course = cleanString(req.body?.course, 100);
  const year = cleanInt(req.body?.year ?? 1, 1, 6);
  const section = cleanString(req.body?.section ?? 'A', 10);
  const dob = cleanDate(req.body?.dob || '2006-01-01');

  if (!name || !email || password.length < 8 || !studentCode || !department || !course || !year || !dob) {
    res.status(400).json({
      error:
        'Please complete all student registration fields and provide a password of at least 8 characters.',
    });
    return;
  }

  const existingUser = db
    .prepare('SELECT id FROM users WHERE email = ?')
    .get(email);
  if (existingUser) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  // Check if student profile already exists by email or student_id
  const existingStudent = db
    .prepare('SELECT id, email, student_id FROM students WHERE email = ? OR student_id = ?')
    .get(email, studentCode) as
    | { id: number; email: string; student_id: string }
    | undefined;

  let linkedStudentId: number;
  if (existingStudent) {
    if (existingStudent.email !== email) {
      res.status(409).json({
        error: 'This Student ID is already registered to a different email address.',
      });
      return;
    }
    linkedStudentId = existingStudent.id;
  } else {
    const insertStudent = db
      .prepare(
        `INSERT INTO students (student_id, full_name, email, phone, department, course, year, section, dob)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        studentCode,
        name,
        email,
        phone || 'Not provided',
        department,
        course,
        year,
        section || 'A',
        dob
      );
    linkedStudentId = Number(insertStudent.lastInsertRowid);
  }

  const passwordHash = hashPassword(password);
  const userInsert = db
    .prepare(
      `INSERT INTO users (name, email, password_hash, role, active, linked_student_id)
       VALUES (?, ?, ?, 'student', 1, ?)`
    )
    .run(name, email, passwordHash, linkedStudentId);

  const userId = Number(userInsert.lastInsertRowid);
  logActivity(userId, name, 'student', 'REGISTER', 'student', `Student account registered (${studentCode})`);

  const token = signJwt({ id: userId, email, role: 'student', name });
  res.status(201).json({
    token,
    user: {
      id: userId,
      name,
      email,
      role: 'student',
      linked_student_id: linkedStudentId,
      linked_teacher_id: null,
    },
  });
});

authRouter.post('/login', (req, res) => {
  const email = cleanEmail(req.body?.email);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!email || !password) {
    res.status(400).json({ error: 'Valid email and password are required.' });
    return;
  }

  const user = db
    .prepare(
      `SELECT id, name, email, password_hash, role, active, linked_student_id, linked_teacher_id
       FROM users WHERE email = ?`
    )
    .get(email) as
    | {
        id: number;
        name: string;
        email: string;
        password_hash: string;
        role: 'admin' | 'teacher' | 'student';
        active: number;
        linked_student_id: number | null;
        linked_teacher_id: number | null;
      }
    | undefined;

  if (!user || !verifyPassword(password, user.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  if (user.active !== 1) {
    res.status(403).json({ error: 'This account has been deactivated by an administrator.' });
    return;
  }

  const token = signJwt({
    id: user.id,
    email: user.email,
    role: user.role,
    name: user.name,
  });

  logActivity(user.id, user.name, user.role, 'LOGIN', 'auth', 'Signed in to portal');

  res.json({
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      linked_student_id: user.linked_student_id,
      linked_teacher_id: user.linked_teacher_id,
    },
  });
});

authRouter.get('/profile', requireAuth, (req, res) => {
  const user = req.user!;
  let studentProfile = null;
  let teacherProfile = null;

  if (user.role === 'student' && user.linked_student_id) {
    studentProfile = db
      .prepare('SELECT * FROM students WHERE id = ?')
      .get(user.linked_student_id);
  }
  if (user.role === 'teacher' && user.linked_teacher_id) {
    teacherProfile = db
      .prepare('SELECT * FROM teachers WHERE id = ?')
      .get(user.linked_teacher_id);
  }

  res.json({
    user,
    studentProfile,
    teacherProfile,
  });
});

authRouter.put('/profile', requireAuth, (req, res) => {
  const user = req.user!;
  const name = cleanString(req.body?.name, 100);
  const currentPassword =
    typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
  const newPassword =
    typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

  if (name) {
    db.prepare('UPDATE users SET name = ? WHERE id = ?').run(name, user.id);
    if (user.linked_student_id) {
      db.prepare('UPDATE students SET full_name = ? WHERE id = ?').run(
        name,
        user.linked_student_id
      );
    }
    if (user.linked_teacher_id) {
      db.prepare('UPDATE teachers SET full_name = ? WHERE id = ?').run(
        name,
        user.linked_teacher_id
      );
    }
  }

  if (newPassword) {
    if (newPassword.length < 8) {
      res.status(400).json({ error: 'New password must be at least 8 characters.' });
      return;
    }
    const stored = db
      .prepare('SELECT password_hash FROM users WHERE id = ?')
      .get(user.id) as { password_hash: string } | undefined;

    if (!stored || !verifyPassword(currentPassword, stored.password_hash)) {
      res.status(400).json({ error: 'Current password is incorrect.' });
      return;
    }
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(
      hashPassword(newPassword),
      user.id
    );
  }

  const updated = db
    .prepare(
      'SELECT id, name, email, role, linked_student_id, linked_teacher_id FROM users WHERE id = ?'
    )
    .get(user.id);

  logActivity(user.id, name || user.name, user.role, 'UPDATE', 'profile', 'Updated account profile');
  res.json({ user: updated });
});
