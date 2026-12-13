import { Router } from 'express';
import { db, logActivity } from '../db.ts';
import { cleanEmail, cleanInt, cleanString, requireAuth, requireRole } from '../security.ts';

export const teacherRouter = Router();

teacherRouter.get('/', requireAuth, requireRole('admin', 'teacher'), (req, res) => {
  const search = cleanString(req.query.search, 100);
  const department = cleanString(req.query.department, 80);

  const whereClauses: string[] = [];
  const params: Array<string | number> = [];

  if (search) {
    whereClauses.push(
      '(t.full_name LIKE ? OR t.teacher_code LIKE ? OR t.email LIKE ? OR t.specialization LIKE ?)'
    );
    const p = `%${search}%`;
    params.push(p, p, p, p);
  }
  if (department && department !== 'all') {
    whereClauses.push('t.department = ?');
    params.push(department);
  }

  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';
  const rows = db
    .prepare(
      `SELECT t.*,
        (SELECT COUNT(*) FROM subjects s WHERE s.teacher_id = t.id) as assigned_subjects_count
       FROM teachers t
       ${whereSql}
       ORDER BY t.teacher_code ASC`
    )
    .all(...params);

  const departments = db
    .prepare('SELECT DISTINCT department FROM teachers ORDER BY department ASC')
    .all() as Array<{ department: string }>;

  res.json({
    teachers: rows,
    departments: departments.map((d) => d.department),
  });
});

teacherRouter.post('/', requireAuth, requireRole('admin'), (req, res) => {
  const teacherCode = cleanString(req.body?.teacher_code, 40);
  const fullName = cleanString(req.body?.full_name, 120);
  const email = cleanEmail(req.body?.email);
  const phone = cleanString(req.body?.phone, 30);
  const department = cleanString(req.body?.department, 80);
  const designation = cleanString(req.body?.designation, 80);
  const specialization = cleanString(req.body?.specialization, 140);

  if (!teacherCode || !fullName || !email || !phone || !department || !designation) {
    res.status(400).json({ error: 'All required faculty fields must be provided.' });
    return;
  }

  const dup = db
    .prepare('SELECT id, teacher_code, email FROM teachers WHERE teacher_code = ? OR email = ?')
    .get(teacherCode, email) as { id: number; teacher_code: string; email: string } | undefined;

  if (dup) {
    res.status(409).json({
      error:
        dup.teacher_code === teacherCode
          ? `Faculty code "${teacherCode}" already exists.`
          : `Email "${email}" is already assigned to another faculty member.`,
    });
    return;
  }

  const info = db
    .prepare(
      `INSERT INTO teachers (teacher_code, full_name, email, phone, department, designation, specialization)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(teacherCode, fullName, email, phone, department, designation, specialization);

  const created = db
    .prepare('SELECT * FROM teachers WHERE id = ?')
    .get(Number(info.lastInsertRowid));

  logActivity(
    req.user!.id,
    req.user!.name,
    req.user!.role,
    'CREATE',
    'teacher',
    `Added faculty member ${fullName} (${teacherCode})`
  );

  res.status(201).json({ teacher: created });
});

teacherRouter.put('/:id', requireAuth, requireRole('admin'), (req, res) => {
  const id = cleanInt(req.params.id, 1, 10_000_000);
  if (!id) {
    res.status(400).json({ error: 'Invalid teacher ID.' });
    return;
  }

  const existing = db.prepare('SELECT id FROM teachers WHERE id = ?').get(id);
  if (!existing) {
    res.status(404).json({ error: 'Faculty member not found.' });
    return;
  }

  const teacherCode = cleanString(req.body?.teacher_code, 40);
  const fullName = cleanString(req.body?.full_name, 120);
  const email = cleanEmail(req.body?.email);
  const phone = cleanString(req.body?.phone, 30);
  const department = cleanString(req.body?.department, 80);
  const designation = cleanString(req.body?.designation, 80);
  const specialization = cleanString(req.body?.specialization, 140);

  if (!teacherCode || !fullName || !email || !phone || !department || !designation) {
    res.status(400).json({ error: 'All required faculty fields must be provided.' });
    return;
  }

  const dup = db
    .prepare(
      'SELECT id, teacher_code FROM teachers WHERE (teacher_code = ? OR email = ?) AND id != ?'
    )
    .get(teacherCode, email, id) as { id: number; teacher_code: string } | undefined;

  if (dup) {
    res.status(409).json({ error: 'Faculty code or email conflicts with another record.' });
    return;
  }

  db.prepare(
    `UPDATE teachers
     SET teacher_code = ?, full_name = ?, email = ?, phone = ?, department = ?, designation = ?, specialization = ?
     WHERE id = ?`
  ).run(teacherCode, fullName, email, phone, department, designation, specialization, id);

  db.prepare('UPDATE users SET name = ? WHERE linked_teacher_id = ?').run(fullName, id);

  const updated = db.prepare('SELECT * FROM teachers WHERE id = ?').get(id);
  logActivity(
    req.user!.id,
    req.user!.name,
    req.user!.role,
    'UPDATE',
    'teacher',
    `Updated faculty member ${fullName} (${teacherCode})`
  );

  res.json({ teacher: updated });
});

teacherRouter.delete('/:id', requireAuth, requireRole('admin'), (req, res) => {
  const id = cleanInt(req.params.id, 1, 10_000_000);
  if (!id) {
    res.status(400).json({ error: 'Invalid teacher ID.' });
    return;
  }

  const existing = db
    .prepare('SELECT id, full_name, teacher_code FROM teachers WHERE id = ?')
    .get(id) as { id: number; full_name: string; teacher_code: string } | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Faculty member not found.' });
    return;
  }

  db.prepare('UPDATE users SET linked_teacher_id = NULL WHERE linked_teacher_id = ?').run(id);
  db.prepare('DELETE FROM teachers WHERE id = ?').run(id);

  logActivity(
    req.user!.id,
    req.user!.name,
    req.user!.role,
    'DELETE',
    'teacher',
    `Removed faculty member ${existing.full_name} (${existing.teacher_code})`
  );

  res.json({ message: 'Faculty record deleted.' });
});
