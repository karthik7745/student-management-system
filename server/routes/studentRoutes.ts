import { Router } from 'express';
import { db, logActivity } from '../db.ts';
import { buildTeacherStudentFilter, canTeacherAccessStudent } from '../scope.ts';
import {
  cleanDate,
  cleanEmail,
  cleanInt,
  cleanString,
  requireAuth,
  requireRole,
} from '../security.ts';

export const studentRouter = Router();

studentRouter.get('/my-profile', requireAuth, requireRole('student'), (req, res) => {
  const user = req.user!;
  const student = user.linked_student_id
    ? db.prepare('SELECT * FROM students WHERE id = ?').get(user.linked_student_id)
    : db.prepare('SELECT * FROM students WHERE email = ?').get(user.email);

  if (!student) {
    res.status(404).json({ error: 'Student academic record not found.' });
    return;
  }

  const s = student as { id: number };
  const attendanceStats = db
    .prepare(
      `SELECT
         COUNT(*) as total,
         SUM(CASE WHEN status = 'Present' THEN 1 ELSE 0 END) as present,
         SUM(CASE WHEN status = 'Late' THEN 1 ELSE 0 END) as late,
         SUM(CASE WHEN status = 'Absent' THEN 1 ELSE 0 END) as absent
       FROM attendance WHERE student_id = ?`
    )
    .get(s.id) as {
    total: number;
    present: number | null;
    late: number | null;
    absent: number | null;
  };

  const marks = db
    .prepare(
      `SELECT m.*, sub.code as subject_code, sub.name as subject_name,
              sub.max_internal, sub.max_semester, sub.credits
       FROM marks m
       JOIN subjects sub ON sub.id = m.subject_id
       WHERE m.student_id = ?
       ORDER BY m.updated_at DESC`
    )
    .all(s.id);

  const totalDays = attendanceStats.total || 0;
  const attendedDays = (attendanceStats.present || 0) + (attendanceStats.late || 0);
  const attendancePercentage =
    totalDays > 0 ? Math.round((attendedDays / totalDays) * 1000) / 10 : 0;

  res.json({
    student,
    attendanceSummary: {
      total: totalDays,
      present: attendanceStats.present || 0,
      late: attendanceStats.late || 0,
      absent: attendanceStats.absent || 0,
      percentage: attendancePercentage,
    },
    marks,
  });
});

studentRouter.get('/', requireAuth, requireRole('admin', 'teacher'), (req, res) => {
  const search = cleanString(req.query.search, 100);
  const department = cleanString(req.query.department, 80);
  const year = req.query.year ? cleanInt(req.query.year, 1, 6) : null;
  const section = cleanString(req.query.section, 10);
  const page = cleanInt(req.query.page ?? 1, 1, 1000) ?? 1;
  const limit = cleanInt(req.query.limit ?? 20, 1, 200) ?? 20;
  const offset = (page - 1) * limit;

  const whereClauses: string[] = [];
  const params: Array<string | number> = [];

  if (req.user!.role === 'teacher') {
    const scope = buildTeacherStudentFilter(req.user!, 's');
    whereClauses.push(scope.clause);
    params.push(...scope.params);
  }

  if (search) {
    whereClauses.push(
      '(s.full_name LIKE ? OR s.student_id LIKE ? OR s.email LIKE ? OR s.course LIKE ?)'
    );
    const pattern = `%${search}%`;
    params.push(pattern, pattern, pattern, pattern);
  }

  if (department && department !== 'all') {
    whereClauses.push('s.department = ?');
    params.push(department);
  }

  if (year !== null) {
    whereClauses.push('s.year = ?');
    params.push(year);
  }

  if (section && section !== 'all') {
    whereClauses.push('s.section = ?');
    params.push(section);
  }

  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

  const totalRow = db
    .prepare(`SELECT COUNT(*) as count FROM students s ${whereSql}`)
    .get(...params) as { count: number };

  const rows = db
    .prepare(
      `SELECT s.*,
        (SELECT COUNT(*) FROM attendance a WHERE a.student_id = s.id) as attendance_total,
        (SELECT COUNT(*) FROM attendance a WHERE a.student_id = s.id AND a.status IN ('Present', 'Late')) as attendance_present,
        (SELECT ROUND(AVG(m.percentage), 1) FROM marks m WHERE m.student_id = s.id) as avg_marks
       FROM students s
       ${whereSql}
       ORDER BY s.student_id ASC
       LIMIT ? OFFSET ?`
    )
    .all(...params, limit, offset);

  const departments = db
    .prepare('SELECT DISTINCT department FROM students ORDER BY department ASC')
    .all() as Array<{ department: string }>;

  res.json({
    students: rows,
    total: totalRow.count,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(totalRow.count / limit)),
    departments: departments.map((d) => d.department),
  });
});

studentRouter.get('/:id', requireAuth, (req, res) => {
  const id = cleanInt(req.params.id, 1, 10_000_000);
  if (!id) {
    res.status(400).json({ error: 'Invalid student record ID.' });
    return;
  }

  const user = req.user!;
  if (user.role === 'student' && user.linked_student_id !== id) {
    res.status(403).json({ error: 'Students may only view their own profile.' });
    return;
  }
  if (user.role === 'teacher' && !canTeacherAccessStudent(user, id)) {
    res.status(403).json({ error: 'You are not authorized to view this student record.' });
    return;
  }

  const student = db.prepare('SELECT * FROM students WHERE id = ?').get(id);
  if (!student) {
    res.status(404).json({ error: 'Student not found.' });
    return;
  }

  const attendance = db
    .prepare(
      `SELECT a.*, sub.code as subject_code, sub.name as subject_name
       FROM attendance a
       LEFT JOIN subjects sub ON sub.id = a.subject_id
       WHERE a.student_id = ?
       ORDER BY a.date DESC
       LIMIT 30`
    )
    .all(id);

  const attendanceStats = db
    .prepare(
      `SELECT
         COUNT(*) as total,
         SUM(CASE WHEN status = 'Present' THEN 1 ELSE 0 END) as present,
         SUM(CASE WHEN status = 'Late' THEN 1 ELSE 0 END) as late,
         SUM(CASE WHEN status = 'Absent' THEN 1 ELSE 0 END) as absent
       FROM attendance WHERE student_id = ?`
    )
    .get(id) as {
    total: number;
    present: number | null;
    late: number | null;
    absent: number | null;
  };

  const marks = db
    .prepare(
      `SELECT m.*, sub.code as subject_code, sub.name as subject_name,
              sub.max_internal, sub.max_semester, sub.credits
       FROM marks m
       JOIN subjects sub ON sub.id = m.subject_id
       WHERE m.student_id = ?
       ORDER BY m.updated_at DESC`
    )
    .all(id);

  const totalDays = attendanceStats.total || 0;
  const attendedDays = (attendanceStats.present || 0) + (attendanceStats.late || 0);

  res.json({
    student,
    attendance,
    attendanceSummary: {
      total: totalDays,
      present: attendanceStats.present || 0,
      late: attendanceStats.late || 0,
      absent: attendanceStats.absent || 0,
      percentage: totalDays > 0 ? Math.round((attendedDays / totalDays) * 1000) / 10 : 0,
    },
    marks,
  });
});

studentRouter.post('/', requireAuth, requireRole('admin'), (req, res) => {
  const studentCode = cleanString(req.body?.student_id, 40);
  const fullName = cleanString(req.body?.full_name, 120);
  const email = cleanEmail(req.body?.email);
  const phone = cleanString(req.body?.phone, 30);
  const department = cleanString(req.body?.department, 80);
  const course = cleanString(req.body?.course, 100);
  const year = cleanInt(req.body?.year, 1, 6);
  const section = cleanString(req.body?.section, 10);
  const dob = cleanDate(req.body?.dob);

  if (!studentCode || !fullName || !email || !phone || !department || !course || !year || !section || !dob) {
    res.status(400).json({ error: 'All student fields are required and must be valid.' });
    return;
  }

  const dup = db
    .prepare('SELECT id, student_id, email FROM students WHERE student_id = ? OR email = ?')
    .get(studentCode, email) as { id: number; student_id: string; email: string } | undefined;

  if (dup) {
    res.status(409).json({
      error:
        dup.student_id === studentCode
          ? `Student ID "${studentCode}" already exists.`
          : `Email "${email}" is already assigned to another student.`,
    });
    return;
  }

  const info = db
    .prepare(
      `INSERT INTO students (student_id, full_name, email, phone, department, course, year, section, dob)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(studentCode, fullName, email, phone, department, course, year, section, dob);

  const created = db
    .prepare('SELECT * FROM students WHERE id = ?')
    .get(Number(info.lastInsertRowid));

  logActivity(
    req.user!.id,
    req.user!.name,
    req.user!.role,
    'CREATE',
    'student',
    `Enrolled student ${fullName} (${studentCode})`
  );

  res.status(201).json({ student: created });
});

studentRouter.put('/:id', requireAuth, requireRole('admin'), (req, res) => {
  const id = cleanInt(req.params.id, 1, 10_000_000);
  if (!id) {
    res.status(400).json({ error: 'Invalid student ID.' });
    return;
  }

  const existing = db.prepare('SELECT * FROM students WHERE id = ?').get(id);
  if (!existing) {
    res.status(404).json({ error: 'Student not found.' });
    return;
  }

  const studentCode = cleanString(req.body?.student_id, 40);
  const fullName = cleanString(req.body?.full_name, 120);
  const email = cleanEmail(req.body?.email);
  const phone = cleanString(req.body?.phone, 30);
  const department = cleanString(req.body?.department, 80);
  const course = cleanString(req.body?.course, 100);
  const year = cleanInt(req.body?.year, 1, 6);
  const section = cleanString(req.body?.section, 10);
  const dob = cleanDate(req.body?.dob);

  if (!studentCode || !fullName || !email || !phone || !department || !course || !year || !section || !dob) {
    res.status(400).json({ error: 'All student fields are required and must be valid.' });
    return;
  }

  const dup = db
    .prepare(
      'SELECT id, student_id, email FROM students WHERE (student_id = ? OR email = ?) AND id != ?'
    )
    .get(studentCode, email, id) as { id: number; student_id: string; email: string } | undefined;

  if (dup) {
    res.status(409).json({
      error:
        dup.student_id === studentCode
          ? `Student ID "${studentCode}" belongs to another record.`
          : `Email "${email}" belongs to another student.`,
    });
    return;
  }

  db.prepare(
    `UPDATE students
     SET student_id = ?, full_name = ?, email = ?, phone = ?, department = ?,
         course = ?, year = ?, section = ?, dob = ?
     WHERE id = ?`
  ).run(studentCode, fullName, email, phone, department, course, year, section, dob, id);

  db.prepare('UPDATE users SET name = ? WHERE linked_student_id = ?').run(fullName, id);

  const updated = db.prepare('SELECT * FROM students WHERE id = ?').get(id);
  logActivity(
    req.user!.id,
    req.user!.name,
    req.user!.role,
    'UPDATE',
    'student',
    `Updated student ${fullName} (${studentCode})`
  );

  res.json({ student: updated });
});

studentRouter.delete('/:id', requireAuth, requireRole('admin'), (req, res) => {
  const id = cleanInt(req.params.id, 1, 10_000_000);
  if (!id) {
    res.status(400).json({ error: 'Invalid student ID.' });
    return;
  }

  const existing = db
    .prepare('SELECT id, full_name, student_id FROM students WHERE id = ?')
    .get(id) as { id: number; full_name: string; student_id: string } | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Student not found.' });
    return;
  }

  db.prepare('UPDATE users SET linked_student_id = NULL WHERE linked_student_id = ?').run(id);
  db.prepare('DELETE FROM students WHERE id = ?').run(id);

  logActivity(
    req.user!.id,
    req.user!.name,
    req.user!.role,
    'DELETE',
    'student',
    `Removed student ${existing.full_name} (${existing.student_id})`
  );

  res.json({ message: 'Student record deleted.' });
});
