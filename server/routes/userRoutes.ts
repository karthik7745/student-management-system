import { Router } from 'express';
import { db, logActivity } from '../db.ts';
import { seedCampusDataset } from '../seed.ts';
import {
  cleanEmail,
  cleanInt,
  cleanString,
  hashPassword,
  requireAuth,
  requireRole,
  verifyPassword,
} from '../security.ts';

export const userRouter = Router();

userRouter.get('/', requireAuth, requireRole('admin'), (_req, res) => {
  const users = db
    .prepare(
      `SELECT u.id, u.name, u.email, u.role, u.active, u.linked_student_id, u.linked_teacher_id, u.created_at,
              s.student_id as linked_student_code, t.teacher_code as linked_teacher_code
       FROM users u
       LEFT JOIN students s ON s.id = u.linked_student_id
       LEFT JOIN teachers t ON t.id = u.linked_teacher_id
       ORDER BY u.id ASC`
    )
    .all();
  res.json({ users });
});

userRouter.post('/', requireAuth, requireRole('admin'), (req, res) => {
  const name = cleanString(req.body?.name, 100);
  const email = cleanEmail(req.body?.email);
  const role = cleanString(req.body?.role, 20) as 'admin' | 'teacher' | 'student';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const linkedStudentId = req.body?.linked_student_id
    ? cleanInt(req.body.linked_student_id, 1, 10_000_000)
    : null;
  const linkedTeacherId = req.body?.linked_teacher_id
    ? cleanInt(req.body.linked_teacher_id, 1, 10_000_000)
    : null;

  if (!name || !email || !['admin', 'teacher', 'student'].includes(role) || password.length < 8) {
    res.status(400).json({
      error: 'Name, valid email, role (admin/teacher/student), and password (min 8 chars) are required.',
    });
    return;
  }

  const dup = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (dup) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const passwordHash = hashPassword(password);
  const info = db
    .prepare(
      `INSERT INTO users (name, email, password_hash, role, active, linked_student_id, linked_teacher_id)
       VALUES (?, ?, ?, ?, 1, ?, ?)`
    )
    .run(
      name,
      email,
      passwordHash,
      role,
      role === 'student' ? linkedStudentId : null,
      role === 'teacher' ? linkedTeacherId : null
    );

  const created = db
    .prepare(
      'SELECT id, name, email, role, active, linked_student_id, linked_teacher_id, created_at FROM users WHERE id = ?'
    )
    .get(Number(info.lastInsertRowid));

  logActivity(
    req.user!.id,
    req.user!.name,
    req.user!.role,
    'CREATE',
    'user',
    `Created ${role} account for ${name} (${email})`
  );

  res.status(201).json({ user: created });
});

userRouter.put('/:id', requireAuth, requireRole('admin'), (req, res) => {
  const id = cleanInt(req.params.id, 1, 10_000_000);
  if (!id) {
    res.status(400).json({ error: 'Invalid user ID.' });
    return;
  }

  const existing = db.prepare('SELECT id, role, email FROM users WHERE id = ?').get(id) as
    | { id: number; role: string; email: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }

  const name = cleanString(req.body?.name, 100);
  const active = typeof req.body?.active === 'boolean' ? (req.body.active ? 1 : 0) : null;
  const newPassword = typeof req.body?.password === 'string' ? req.body.password : '';
  const linkedStudentId =
    req.body?.linked_student_id === null
      ? null
      : req.body?.linked_student_id
        ? cleanInt(req.body.linked_student_id, 1, 10_000_000)
        : undefined;
  const linkedTeacherId =
    req.body?.linked_teacher_id === null
      ? null
      : req.body?.linked_teacher_id
        ? cleanInt(req.body.linked_teacher_id, 1, 10_000_000)
        : undefined;

  if (id === req.user!.id && active === 0) {
    res.status(400).json({ error: 'You cannot deactivate your own active administrator account.' });
    return;
  }

  if (name) {
    db.prepare('UPDATE users SET name = ? WHERE id = ?').run(name, id);
  }
  if (active !== null) {
    db.prepare('UPDATE users SET active = ? WHERE id = ?').run(active, id);
  }
  if (linkedStudentId !== undefined) {
    db.prepare('UPDATE users SET linked_student_id = ? WHERE id = ?').run(linkedStudentId, id);
  }
  if (linkedTeacherId !== undefined) {
    db.prepare('UPDATE users SET linked_teacher_id = ? WHERE id = ?').run(linkedTeacherId, id);
  }
  if (newPassword) {
    if (newPassword.length < 8) {
      res.status(400).json({ error: 'Reset password must be at least 8 characters.' });
      return;
    }
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(
      hashPassword(newPassword),
      id
    );
  }

  const updated = db
    .prepare(
      'SELECT id, name, email, role, active, linked_student_id, linked_teacher_id, created_at FROM users WHERE id = ?'
    )
    .get(id);

  logActivity(
    req.user!.id,
    req.user!.name,
    req.user!.role,
    'UPDATE',
    'user',
    `Updated user account ${existing.email}`
  );

  res.json({ user: updated });
});

userRouter.delete('/:id', requireAuth, requireRole('admin'), (req, res) => {
  const id = cleanInt(req.params.id, 1, 10_000_000);
  if (!id) {
    res.status(400).json({ error: 'Invalid user ID.' });
    return;
  }
  if (id === req.user!.id) {
    res.status(400).json({ error: 'You cannot delete your own account.' });
    return;
  }

  const existing = db.prepare('SELECT id, email FROM users WHERE id = ?').get(id) as
    | { id: number; email: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }

  db.prepare('DELETE FROM users WHERE id = ?').run(id);
  logActivity(
    req.user!.id,
    req.user!.name,
    req.user!.role,
    'DELETE',
    'user',
    `Deleted user account ${existing.email}`
  );

  res.json({ message: 'User deleted.' });
});

userRouter.post('/seed-sample', requireAuth, requireRole('admin'), (req, res) => {
  const samplePassword =
    typeof req.body?.sampleAccountPassword === 'string'
      ? req.body.sampleAccountPassword
      : '';

  if (samplePassword && samplePassword.length < 8) {
    res.status(400).json({ error: 'Optional sample account password must be at least 8 characters.' });
    return;
  }

  const summary = seedCampusDataset(
    req.user!.id,
    req.user!.name,
    samplePassword || undefined
  );
  res.json({ summary });
});

userRouter.post('/reset-all', requireAuth, requireRole('admin'), (req, res) => {
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!password) {
    res.status(400).json({ error: 'Administrator password is required to wipe all data.' });
    return;
  }

  const adminRow = db
    .prepare('SELECT password_hash FROM users WHERE id = ?')
    .get(req.user!.id) as { password_hash: string } | undefined;

  if (!adminRow || !verifyPassword(password, adminRow.password_hash)) {
    res.status(403).json({ error: 'Incorrect administrator password.' });
    return;
  }

  db.exec(`
    DELETE FROM marks;
    DELETE FROM attendance;
    DELETE FROM subjects;
    DELETE FROM students;
    DELETE FROM teachers;
    DELETE FROM activities;
    DELETE FROM users;
  `);

  res.json({ message: 'All student, teacher, admin, and academic records have been deleted.' });
});
