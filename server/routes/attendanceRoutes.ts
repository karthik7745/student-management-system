import { Router } from 'express';
import { db, logActivity } from '../db.ts';
import { buildTeacherStudentFilter, canTeacherAccessStudent } from '../scope.ts';
import { cleanDate, cleanInt, cleanString, requireAuth, requireRole } from '../security.ts';

export const attendanceRouter = Router();

const VALID_STATUSES = new Set(['Present', 'Absent', 'Late']);

attendanceRouter.get('/', requireAuth, (req, res) => {
  const user = req.user!;
  const date = req.query.date ? cleanDate(req.query.date) : '';
  const department = cleanString(req.query.department, 80);
  const year = req.query.year ? cleanInt(req.query.year, 1, 6) : null;
  const section = cleanString(req.query.section, 10);
  const status = cleanString(req.query.status, 20);
  const studentFilterId = req.query.student_id
    ? cleanInt(req.query.student_id, 1, 10_000_000)
    : null;
  const page = cleanInt(req.query.page ?? 1, 1, 1000) ?? 1;
  const limit = cleanInt(req.query.limit ?? 50, 1, 200) ?? 50;
  const offset = (page - 1) * limit;

  const whereClauses: string[] = [];
  const params: Array<string | number> = [];

  if (user.role === 'student') {
    if (!user.linked_student_id) {
      res.json({
        records: [],
        total: 0,
        page: 1,
        totalPages: 1,
        summary: { total: 0, present: 0, absent: 0, late: 0, percentage: 0 },
      });
      return;
    }
    whereClauses.push('a.student_id = ?');
    params.push(user.linked_student_id);
  } else {
    if (user.role === 'teacher') {
      const scope = buildTeacherStudentFilter(user, 's');
      whereClauses.push(scope.clause);
      params.push(...scope.params);
    }
    if (studentFilterId) {
      whereClauses.push('a.student_id = ?');
      params.push(studentFilterId);
    }
  }

  if (date) {
    whereClauses.push('a.date = ?');
    params.push(date);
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
  if (status && status !== 'all' && VALID_STATUSES.has(status)) {
    whereClauses.push('a.status = ?');
    params.push(status);
  }

  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

  const stats = db
    .prepare(
      `SELECT
         COUNT(*) as total,
         SUM(CASE WHEN a.status = 'Present' THEN 1 ELSE 0 END) as present,
         SUM(CASE WHEN a.status = 'Absent' THEN 1 ELSE 0 END) as absent,
         SUM(CASE WHEN a.status = 'Late' THEN 1 ELSE 0 END) as late
       FROM attendance a
       JOIN students s ON s.id = a.student_id
       ${whereSql}`
    )
    .get(...params) as {
    total: number;
    present: number | null;
    absent: number | null;
    late: number | null;
  };

  const records = db
    .prepare(
      `SELECT a.*, s.student_id as student_code, s.full_name as student_name,
              s.department, s.year, s.section,
              sub.code as subject_code, sub.name as subject_name,
              u.name as marked_by_name
       FROM attendance a
       JOIN students s ON s.id = a.student_id
       LEFT JOIN subjects sub ON sub.id = a.subject_id
       LEFT JOIN users u ON u.id = a.marked_by
       ${whereSql}
       ORDER BY a.date DESC, s.student_id ASC
       LIMIT ? OFFSET ?`
    )
    .all(...params, limit, offset);

  const total = stats.total || 0;
  const present = stats.present || 0;
  const late = stats.late || 0;
  const absent = stats.absent || 0;

  res.json({
    records,
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
    summary: {
      total,
      present,
      absent,
      late,
      percentage: total > 0 ? Math.round(((present + late) / total) * 1000) / 10 : 0,
    },
  });
});

attendanceRouter.post('/', requireAuth, requireRole('admin', 'teacher'), (req, res) => {
  const user = req.user!;
  const date = cleanDate(req.body?.date);
  if (!date) {
    res.status(400).json({ error: 'A valid date (YYYY-MM-DD) is required.' });
    return;
  }

  const subjectId = req.body?.subject_id
    ? cleanInt(req.body.subject_id, 1, 10_000_000)
    : null;

  // Support either bulk `records` array or single `{ student_id, status, remarks }`
  const rawRecords = Array.isArray(req.body?.records)
    ? req.body.records
    : [
        {
          student_id: req.body?.student_id,
          status: req.body?.status,
          remarks: req.body?.remarks,
        },
      ];

  if (rawRecords.length === 0 || rawRecords.length > 250) {
    res.status(400).json({ error: 'Provide between 1 and 250 attendance entries.' });
    return;
  }

  const normalized: Array<{ student_id: number; status: string; remarks: string }> = [];
  for (const item of rawRecords) {
    const studentId = cleanInt(item?.student_id, 1, 10_000_000);
    const status = cleanString(item?.status, 20);
    const remarks = cleanString(item?.remarks ?? '', 200);
    if (!studentId || !VALID_STATUSES.has(status)) {
      res.status(400).json({ error: 'Each record requires a valid student_id and status (Present, Absent, or Late).' });
      return;
    }
    if (user.role === 'teacher' && !canTeacherAccessStudent(user, studentId)) {
      res.status(403).json({
        error: 'You are not authorized to record attendance for one or more selected students.',
      });
      return;
    }
    normalized.push({ student_id: studentId, status, remarks });
  }

  const checkExisting = db.prepare(
    'SELECT id FROM attendance WHERE student_id = ? AND date = ?'
  );

  // For single record submission, strictly reject duplicates with 409 Conflict
  if (!Array.isArray(req.body?.records)) {
    const entry = normalized[0];
    const dup = checkExisting.get(entry.student_id, date);
    if (dup) {
      res.status(409).json({
        error: `Attendance for this student on ${date} is already recorded. Edit the existing entry instead.`,
      });
      return;
    }
    const info = db
      .prepare(
        `INSERT INTO attendance (student_id, date, status, subject_id, marked_by, remarks)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(entry.student_id, date, entry.status, subjectId, user.id, entry.remarks);

    logActivity(
      user.id,
      user.name,
      user.role,
      'ATTENDANCE',
      'attendance',
      `Marked ${entry.status} for student #${entry.student_id} on ${date}`
    );

    const created = db
      .prepare('SELECT * FROM attendance WHERE id = ?')
      .get(Number(info.lastInsertRowid));
    res.status(201).json({ record: created, inserted: 1, skippedDuplicates: 0 });
    return;
  }

  // Bulk class roster submission: prevent duplicates cleanly without failing the whole class
  let inserted = 0;
  let skippedDuplicates = 0;
  const insertStmt = db.prepare(
    `INSERT INTO attendance (student_id, date, status, subject_id, marked_by, remarks)
     VALUES (?, ?, ?, ?, ?, ?)`
  );

  for (const entry of normalized) {
    const dup = checkExisting.get(entry.student_id, date);
    if (dup) {
      skippedDuplicates++;
      continue;
    }
    insertStmt.run(entry.student_id, date, entry.status, subjectId, user.id, entry.remarks);
    inserted++;
  }

  if (inserted === 0 && skippedDuplicates > 0) {
    res.status(409).json({
      error: `Attendance for all ${skippedDuplicates} selected students on ${date} was already recorded.`,
    });
    return;
  }

  logActivity(
    user.id,
    user.name,
    user.role,
    'ATTENDANCE',
    'attendance',
    `Recorded attendance on ${date} (${inserted} saved, ${skippedDuplicates} duplicates skipped)`
  );

  res.status(201).json({ inserted, skippedDuplicates });
});

attendanceRouter.put('/:id', requireAuth, requireRole('admin', 'teacher'), (req, res) => {
  const id = cleanInt(req.params.id, 1, 10_000_000);
  if (!id) {
    res.status(400).json({ error: 'Invalid attendance record ID.' });
    return;
  }

  const existing = db
    .prepare('SELECT * FROM attendance WHERE id = ?')
    .get(id) as { id: number; student_id: number; date: string } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Attendance record not found.' });
    return;
  }

  if (req.user!.role === 'teacher' && !canTeacherAccessStudent(req.user!, existing.student_id)) {
    res.status(403).json({ error: 'You are not authorized to modify this attendance record.' });
    return;
  }

  const status = cleanString(req.body?.status, 20);
  const remarks = cleanString(req.body?.remarks ?? '', 200);
  if (!VALID_STATUSES.has(status)) {
    res.status(400).json({ error: 'Status must be Present, Absent, or Late.' });
    return;
  }

  db.prepare(
    `UPDATE attendance
     SET status = ?, remarks = ?, marked_by = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(status, remarks, req.user!.id, id);

  const updated = db.prepare('SELECT * FROM attendance WHERE id = ?').get(id);
  logActivity(
    req.user!.id,
    req.user!.name,
    req.user!.role,
    'UPDATE',
    'attendance',
    `Updated attendance #${id} (${existing.date}) to ${status}`
  );

  res.json({ record: updated });
});
