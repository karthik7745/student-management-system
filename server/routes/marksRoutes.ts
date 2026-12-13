import { Router } from 'express';
import { db, logActivity } from '../db.ts';
import { buildTeacherStudentFilter, canTeacherAccessStudent, getTeacherScope } from '../scope.ts';
import {
  cleanInt,
  cleanNumber,
  cleanString,
  computeGradeAndResult,
  requireAuth,
  requireRole,
} from '../security.ts';

export const marksRouter = Router();

function getPassingPercentage(): number {
  const row = db
    .prepare("SELECT value FROM institution_settings WHERE key = 'passing_percentage'")
    .get() as { value: string } | undefined;
  const parsed = row ? Number(row.value) : 40;
  return Number.isFinite(parsed) && parsed > 0 && parsed <= 100 ? parsed : 40;
}

marksRouter.get('/', requireAuth, (req, res) => {
  const user = req.user!;
  const studentId = req.query.student_id
    ? cleanInt(req.query.student_id, 1, 10_000_000)
    : null;
  const subjectId = req.query.subject_id
    ? cleanInt(req.query.subject_id, 1, 10_000_000)
    : null;
  const department = cleanString(req.query.department, 80);
  const examTerm = cleanString(req.query.exam_term, 60);
  const search = cleanString(req.query.search, 100);
  const page = cleanInt(req.query.page ?? 1, 1, 1000) ?? 1;
  const limit = cleanInt(req.query.limit ?? 50, 1, 200) ?? 50;
  const offset = (page - 1) * limit;

  const whereClauses: string[] = [];
  const params: Array<string | number> = [];

  if (user.role === 'student') {
    if (!user.linked_student_id) {
      res.json({ marks: [], total: 0, page: 1, totalPages: 1 });
      return;
    }
    whereClauses.push('m.student_id = ?');
    params.push(user.linked_student_id);
  } else {
    if (user.role === 'teacher') {
      const scope = buildTeacherStudentFilter(user, 's');
      whereClauses.push(scope.clause);
      params.push(...scope.params);
    }
    if (studentId) {
      whereClauses.push('m.student_id = ?');
      params.push(studentId);
    }
  }

  if (subjectId) {
    whereClauses.push('m.subject_id = ?');
    params.push(subjectId);
  }
  if (department && department !== 'all') {
    whereClauses.push('s.department = ?');
    params.push(department);
  }
  if (examTerm && examTerm !== 'all') {
    whereClauses.push('m.exam_term = ?');
    params.push(examTerm);
  }
  if (search) {
    whereClauses.push(
      '(s.full_name LIKE ? OR s.student_id LIKE ? OR sub.name LIKE ? OR sub.code LIKE ?)'
    );
    const p = `%${search}%`;
    params.push(p, p, p, p);
  }

  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

  const totalRow = db
    .prepare(
      `SELECT COUNT(*) as count
       FROM marks m
       JOIN students s ON s.id = m.student_id
       JOIN subjects sub ON sub.id = m.subject_id
       ${whereSql}`
    )
    .get(...params) as { count: number };

  const marks = db
    .prepare(
      `SELECT m.*, s.student_id as student_code, s.full_name as student_name,
              s.department, s.year, s.section,
              sub.code as subject_code, sub.name as subject_name,
              sub.max_internal, sub.max_semester, sub.credits
       FROM marks m
       JOIN students s ON s.id = m.student_id
       JOIN subjects sub ON sub.id = m.subject_id
       ${whereSql}
       ORDER BY m.updated_at DESC, s.student_id ASC
       LIMIT ? OFFSET ?`
    )
    .all(...params, limit, offset);

  res.json({
    marks,
    total: totalRow.count,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(totalRow.count / limit)),
  });
});

marksRouter.post('/', requireAuth, requireRole('admin', 'teacher'), (req, res) => {
  const user = req.user!;
  const studentId = cleanInt(req.body?.student_id, 1, 10_000_000);
  const subjectId = cleanInt(req.body?.subject_id, 1, 10_000_000);
  const examTerm = cleanString(req.body?.exam_term || 'Fall 2026', 60);

  if (!studentId || !subjectId || !examTerm) {
    res.status(400).json({ error: 'Student, subject, and examination term are required.' });
    return;
  }

  const student = db
    .prepare('SELECT id, full_name, student_id, department FROM students WHERE id = ?')
    .get(studentId) as
    | { id: number; full_name: string; student_id: string; department: string }
    | undefined;
  const subject = db
    .prepare('SELECT id, code, name, department, max_internal, max_semester, teacher_id FROM subjects WHERE id = ?')
    .get(subjectId) as
    | {
        id: number;
        code: string;
        name: string;
        department: string;
        max_internal: number;
        max_semester: number;
        teacher_id: number | null;
      }
    | undefined;

  if (!student || !subject) {
    res.status(404).json({ error: 'Selected student or subject does not exist.' });
    return;
  }

  if (user.role === 'teacher') {
    const scope = getTeacherScope(user);
    const canAccessSub =
      subject.teacher_id === user.linked_teacher_id ||
      (scope.department && subject.department === scope.department);
    if (!canAccessSub || !canTeacherAccessStudent(user, studentId)) {
      res.status(403).json({
        error: 'You are not authorized to enter marks for this student or subject.',
      });
      return;
    }
  }

  const internalMarks = cleanNumber(req.body?.internal_marks, 0, subject.max_internal);
  const semesterMarks = cleanNumber(req.body?.semester_marks, 0, subject.max_semester);

  if (internalMarks === null) {
    res.status(400).json({
      error: `Internal marks must be between 0 and ${subject.max_internal}.`,
    });
    return;
  }
  if (semesterMarks === null) {
    res.status(400).json({
      error: `Semester marks must be between 0 and ${subject.max_semester}.`,
    });
    return;
  }

  const dup = db
    .prepare('SELECT id FROM marks WHERE student_id = ? AND subject_id = ? AND exam_term = ?')
    .get(studentId, subjectId, examTerm);

  if (dup) {
    res.status(409).json({
      error: `Marks for ${student.full_name} in ${subject.code} (${examTerm}) already exist. Edit the existing record instead.`,
    });
    return;
  }

  const totalMarks = Math.round((internalMarks + semesterMarks) * 100) / 100;
  const maxMarks = subject.max_internal + subject.max_semester;
  const percentage = Math.round((totalMarks / maxMarks) * 10000) / 100;
  const { grade, result } = computeGradeAndResult(percentage, getPassingPercentage());

  const info = db
    .prepare(
      `INSERT INTO marks (
        student_id, subject_id, exam_term, internal_marks, semester_marks,
        total_marks, max_marks, percentage, grade, result, entered_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      studentId,
      subjectId,
      examTerm,
      internalMarks,
      semesterMarks,
      totalMarks,
      maxMarks,
      percentage,
      grade,
      result,
      user.id
    );

  const created = db
    .prepare(
      `SELECT m.*, s.student_id as student_code, s.full_name as student_name,
              sub.code as subject_code, sub.name as subject_name,
              sub.max_internal, sub.max_semester
       FROM marks m
       JOIN students s ON s.id = m.student_id
       JOIN subjects sub ON sub.id = m.subject_id
       WHERE m.id = ?`
    )
    .get(Number(info.lastInsertRowid));

  logActivity(
    user.id,
    user.name,
    user.role,
    'MARKS',
    'marks',
    `Entered ${subject.code} marks for ${student.full_name} (${totalMarks}/${maxMarks}, Grade ${grade})`
  );

  res.status(201).json({ mark: created });
});

marksRouter.put('/:id', requireAuth, requireRole('admin', 'teacher'), (req, res) => {
  const id = cleanInt(req.params.id, 1, 10_000_000);
  if (!id) {
    res.status(400).json({ error: 'Invalid mark record ID.' });
    return;
  }

  const existing = db
    .prepare(
      `SELECT m.*, sub.code as subject_code, sub.department as sub_dept,
              sub.max_internal, sub.max_semester, sub.teacher_id,
              s.full_name as student_name
       FROM marks m
       JOIN subjects sub ON sub.id = m.subject_id
       JOIN students s ON s.id = m.student_id
       WHERE m.id = ?`
    )
    .get(id) as
    | {
        id: number;
        student_id: number;
        subject_id: number;
        subject_code: string;
        sub_dept: string;
        max_internal: number;
        max_semester: number;
        teacher_id: number | null;
        student_name: string;
      }
    | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Marks record not found.' });
    return;
  }

  const user = req.user!;
  if (user.role === 'teacher') {
    const scope = getTeacherScope(user);
    const canAccessSub =
      existing.teacher_id === user.linked_teacher_id ||
      (scope.department && existing.sub_dept === scope.department);
    if (!canAccessSub || !canTeacherAccessStudent(user, existing.student_id)) {
      res.status(403).json({ error: 'You are not authorized to update this marks record.' });
      return;
    }
  }

  const internalMarks = cleanNumber(req.body?.internal_marks, 0, existing.max_internal);
  const semesterMarks = cleanNumber(req.body?.semester_marks, 0, existing.max_semester);

  if (internalMarks === null) {
    res.status(400).json({
      error: `Internal marks must be between 0 and ${existing.max_internal}.`,
    });
    return;
  }
  if (semesterMarks === null) {
    res.status(400).json({
      error: `Semester marks must be between 0 and ${existing.max_semester}.`,
    });
    return;
  }

  const totalMarks = Math.round((internalMarks + semesterMarks) * 100) / 100;
  const maxMarks = existing.max_internal + existing.max_semester;
  const percentage = Math.round((totalMarks / maxMarks) * 10000) / 100;
  const { grade, result } = computeGradeAndResult(percentage, getPassingPercentage());

  db.prepare(
    `UPDATE marks
     SET internal_marks = ?, semester_marks = ?, total_marks = ?, max_marks = ?,
         percentage = ?, grade = ?, result = ?, entered_by = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(internalMarks, semesterMarks, totalMarks, maxMarks, percentage, grade, result, user.id, id);

  const updated = db
    .prepare(
      `SELECT m.*, s.student_id as student_code, s.full_name as student_name,
              sub.code as subject_code, sub.name as subject_name,
              sub.max_internal, sub.max_semester
       FROM marks m
       JOIN students s ON s.id = m.student_id
       JOIN subjects sub ON sub.id = m.subject_id
       WHERE m.id = ?`
    )
    .get(id);

  logActivity(
    user.id,
    user.name,
    user.role,
    'UPDATE',
    'marks',
    `Updated ${existing.subject_code} marks for ${existing.student_name} (${totalMarks}/${maxMarks})`
  );

  res.json({ mark: updated });
});
