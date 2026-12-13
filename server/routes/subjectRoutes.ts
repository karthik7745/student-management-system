import { Router } from 'express';
import { db, logActivity } from '../db.ts';
import { getTeacherScope } from '../scope.ts';
import { cleanInt, cleanString, requireAuth, requireRole } from '../security.ts';

export const subjectRouter = Router();

subjectRouter.get('/', requireAuth, (req, res) => {
  const search = cleanString(req.query.search, 100);
  const department = cleanString(req.query.department, 80);
  const user = req.user!;

  const whereClauses: string[] = [];
  const params: Array<string | number> = [];

  if (user.role === 'student' && user.linked_student_id) {
    const stu = db
      .prepare('SELECT department, year FROM students WHERE id = ?')
      .get(user.linked_student_id) as { department: string; year: number } | undefined;
    if (stu) {
      whereClauses.push('sub.department = ? AND sub.year = ?');
      params.push(stu.department, stu.year);
    } else {
      whereClauses.push('1 = 0');
    }
  } else if (user.role === 'teacher') {
    const scope = getTeacherScope(user);
    if (scope.department) {
      whereClauses.push('(sub.teacher_id = ? OR sub.department = ?)');
      params.push(user.linked_teacher_id ?? -1, scope.department);
    } else if (user.linked_teacher_id) {
      whereClauses.push('sub.teacher_id = ?');
      params.push(user.linked_teacher_id);
    } else {
      whereClauses.push('1 = 0');
    }
  }

  if (search) {
    whereClauses.push('(sub.code LIKE ? OR sub.name LIKE ? OR sub.department LIKE ?)');
    const p = `%${search}%`;
    params.push(p, p, p);
  }
  if (department && department !== 'all') {
    whereClauses.push('sub.department = ?');
    params.push(department);
  }

  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';
  const subjects = db
    .prepare(
      `SELECT sub.*, t.full_name as teacher_name, t.teacher_code
       FROM subjects sub
       LEFT JOIN teachers t ON t.id = sub.teacher_id
       ${whereSql}
       ORDER BY sub.department ASC, sub.year ASC, sub.code ASC`
    )
    .all(...params);

  res.json({ subjects });
});

subjectRouter.post('/', requireAuth, requireRole('admin'), (req, res) => {
  const code = cleanString(req.body?.code, 30).toUpperCase();
  const name = cleanString(req.body?.name, 120);
  const department = cleanString(req.body?.department, 80);
  const year = cleanInt(req.body?.year, 1, 6);
  const credits = cleanInt(req.body?.credits ?? 3, 1, 10);
  const maxInternal = cleanInt(req.body?.max_internal ?? 40, 0, 200);
  const maxSemester = cleanInt(req.body?.max_semester ?? 60, 1, 300);
  const teacherId = req.body?.teacher_id ? cleanInt(req.body.teacher_id, 1, 10_000_000) : null;

  if (!code || !name || !department || year === null || credits === null || maxInternal === null || maxSemester === null) {
    res.status(400).json({ error: 'All required subject fields must be valid.' });
    return;
  }

  const dup = db.prepare('SELECT id FROM subjects WHERE code = ?').get(code);
  if (dup) {
    res.status(409).json({ error: `Subject code "${code}" already exists.` });
    return;
  }

  if (teacherId) {
    const teacherExists = db.prepare('SELECT id FROM teachers WHERE id = ?').get(teacherId);
    if (!teacherExists) {
      res.status(400).json({ error: 'Assigned teacher does not exist.' });
      return;
    }
  }

  const info = db
    .prepare(
      `INSERT INTO subjects (code, name, department, year, credits, max_internal, max_semester, teacher_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(code, name, department, year, credits, maxInternal, maxSemester, teacherId);

  const created = db
    .prepare(
      `SELECT sub.*, t.full_name as teacher_name
       FROM subjects sub LEFT JOIN teachers t ON t.id = sub.teacher_id
       WHERE sub.id = ?`
    )
    .get(Number(info.lastInsertRowid));

  logActivity(
    req.user!.id,
    req.user!.name,
    req.user!.role,
    'CREATE',
    'subject',
    `Created subject ${code} — ${name}`
  );

  res.status(201).json({ subject: created });
});

subjectRouter.put('/:id', requireAuth, requireRole('admin'), (req, res) => {
  const id = cleanInt(req.params.id, 1, 10_000_000);
  if (!id) {
    res.status(400).json({ error: 'Invalid subject ID.' });
    return;
  }

  const existing = db.prepare('SELECT id FROM subjects WHERE id = ?').get(id);
  if (!existing) {
    res.status(404).json({ error: 'Subject not found.' });
    return;
  }

  const code = cleanString(req.body?.code, 30).toUpperCase();
  const name = cleanString(req.body?.name, 120);
  const department = cleanString(req.body?.department, 80);
  const year = cleanInt(req.body?.year, 1, 6);
  const credits = cleanInt(req.body?.credits ?? 3, 1, 10);
  const maxInternal = cleanInt(req.body?.max_internal ?? 40, 0, 200);
  const maxSemester = cleanInt(req.body?.max_semester ?? 60, 1, 300);
  const teacherId = req.body?.teacher_id ? cleanInt(req.body.teacher_id, 1, 10_000_000) : null;

  if (!code || !name || !department || year === null || credits === null || maxInternal === null || maxSemester === null) {
    res.status(400).json({ error: 'All required subject fields must be valid.' });
    return;
  }

  const dup = db
    .prepare('SELECT id FROM subjects WHERE code = ? AND id != ?')
    .get(code, id);
  if (dup) {
    res.status(409).json({ error: `Subject code "${code}" belongs to another course.` });
    return;
  }

  db.prepare(
    `UPDATE subjects
     SET code = ?, name = ?, department = ?, year = ?, credits = ?,
         max_internal = ?, max_semester = ?, teacher_id = ?
     WHERE id = ?`
  ).run(code, name, department, year, credits, maxInternal, maxSemester, teacherId, id);

  const updated = db
    .prepare(
      `SELECT sub.*, t.full_name as teacher_name
       FROM subjects sub LEFT JOIN teachers t ON t.id = sub.teacher_id
       WHERE sub.id = ?`
    )
    .get(id);

  logActivity(
    req.user!.id,
    req.user!.name,
    req.user!.role,
    'UPDATE',
    'subject',
    `Updated subject ${code} — ${name}`
  );

  res.json({ subject: updated });
});

subjectRouter.delete('/:id', requireAuth, requireRole('admin'), (req, res) => {
  const id = cleanInt(req.params.id, 1, 10_000_000);
  if (!id) {
    res.status(400).json({ error: 'Invalid subject ID.' });
    return;
  }

  const existing = db
    .prepare('SELECT id, code, name FROM subjects WHERE id = ?')
    .get(id) as { id: number; code: string; name: string } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Subject not found.' });
    return;
  }

  db.prepare('DELETE FROM subjects WHERE id = ?').run(id);
  logActivity(
    req.user!.id,
    req.user!.name,
    req.user!.role,
    'DELETE',
    'subject',
    `Deleted subject ${existing.code} — ${existing.name}`
  );

  res.json({ message: 'Subject deleted.' });
});
