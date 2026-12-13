import { Router } from 'express';
import { db } from '../db.ts';
import { buildTeacherStudentFilter, getTeacherScope } from '../scope.ts';
import { cleanInt, cleanString, requireAuth } from '../security.ts';

export const reportRouter = Router();

reportRouter.get('/dashboard', requireAuth, (req, res) => {
  const user = req.user!;
  const todayStr = new Date().toISOString().slice(0, 10);

  if (user.role === 'student') {
    const sid = user.linked_student_id ?? -1;
    const student = db.prepare('SELECT * FROM students WHERE id = ?').get(sid) as
      | { id: number; department: string; year: number }
      | undefined;

    const totalSubjectsRow = student
      ? (db
          .prepare('SELECT COUNT(*) as count FROM subjects WHERE department = ? AND year = ?')
          .get(student.department, student.year) as { count: number })
      : { count: 0 };

    const attRow = db
      .prepare(
        `SELECT
           COUNT(*) as total,
           SUM(CASE WHEN status IN ('Present', 'Late') THEN 1 ELSE 0 END) as attended
         FROM attendance WHERE student_id = ?`
      )
      .get(sid) as { total: number; attended: number | null };

    const todayRow = db
      .prepare('SELECT status FROM attendance WHERE student_id = ? AND date = ?')
      .get(sid, todayStr) as { status: string } | undefined;

    const marksRow = db
      .prepare('SELECT ROUND(AVG(percentage), 1) as avg_pct FROM marks WHERE student_id = ?')
      .get(sid) as { avg_pct: number | null };

    const attendanceTrend = db
      .prepare(
        `SELECT date, status FROM attendance
         WHERE student_id = ?
         ORDER BY date DESC LIMIT 7`
      )
      .all(sid) as Array<{ date: string; status: string }>;

    const subjectPerformance = db
      .prepare(
        `SELECT sub.code, sub.name, m.percentage, m.grade, m.total_marks, m.max_marks
         FROM marks m
         JOIN subjects sub ON sub.id = m.subject_id
         WHERE m.student_id = ?
         ORDER BY sub.code ASC`
      )
      .all(sid);

    const recentActivities = db
      .prepare(
        `SELECT * FROM activities
         WHERE user_id = ?
         ORDER BY created_at DESC, id DESC LIMIT 8`
      )
      .all(user.id);

    const totalDays = attRow.total || 0;
    const attended = attRow.attended || 0;

    res.json({
      role: 'student',
      kpis: {
        totalStudents: 1,
        totalTeachers: 0,
        totalSubjects: totalSubjectsRow.count,
        todayAttendance: todayRow ? todayRow.status : 'Not Marked',
        overallAttendancePct:
          totalDays > 0 ? Math.round((attended / totalDays) * 1000) / 10 : 0,
        averageMarks: marksRow.avg_pct ?? 0,
      },
      attendanceChart: attendanceTrend
        .reverse()
        .map((r) => ({
          label: r.date.slice(5),
          presentPct: r.status === 'Present' ? 100 : r.status === 'Late' ? 75 : 0,
          status: r.status,
        })),
      performanceChart: subjectPerformance,
      recentActivities,
    });
    return;
  }

  // Admin or Teacher dashboard
  let studentWhere = '';
  let studentParams: Array<string | number> = [];
  let teacherWhere = '';
  let teacherParams: Array<string | number> = [];
  let subjectWhere = '';
  let subjectParams: Array<string | number> = [];

  if (user.role === 'teacher') {
    const scope = buildTeacherStudentFilter(user, 's');
    studentWhere = `WHERE ${scope.clause}`;
    studentParams = scope.params;

    const tScope = getTeacherScope(user);
    if (user.linked_teacher_id) {
      subjectWhere = 'WHERE (teacher_id = ? OR department = ?)';
      subjectParams = [user.linked_teacher_id, tScope.department ?? ''];
      teacherWhere = 'WHERE department = ?';
      teacherParams = [tScope.department ?? ''];
    } else {
      subjectWhere = 'WHERE 1 = 0';
      teacherWhere = 'WHERE 1 = 0';
    }
  }

  const totalStudents = (
    db
      .prepare(`SELECT COUNT(*) as count FROM students s ${studentWhere}`)
      .get(...studentParams) as { count: number }
  ).count;

  const totalTeachers = (
    db
      .prepare(`SELECT COUNT(*) as count FROM teachers ${teacherWhere}`)
      .get(...teacherParams) as { count: number }
  ).count;

  const totalSubjects = (
    db
      .prepare(`SELECT COUNT(*) as count FROM subjects ${subjectWhere}`)
      .get(...subjectParams) as { count: number }
  ).count;

  const todayStats = db
    .prepare(
      `SELECT
         COUNT(*) as total,
         SUM(CASE WHEN a.status IN ('Present', 'Late') THEN 1 ELSE 0 END) as attended
       FROM attendance a
       JOIN students s ON s.id = a.student_id
       ${studentWhere ? `${studentWhere} AND a.date = ?` : 'WHERE a.date = ?'}`
    )
    .get(...studentParams, todayStr) as { total: number; attended: number | null };

  // Fallback to latest recorded date if today has no attendance yet
  let effectiveTodayPct =
    todayStats.total > 0
      ? Math.round(((todayStats.attended || 0) / todayStats.total) * 1000) / 10
      : null;

  let attendanceReferenceDate = todayStr;
  if (effectiveTodayPct === null) {
    const latestDateRow = db
      .prepare(
        `SELECT a.date,
                COUNT(*) as total,
                SUM(CASE WHEN a.status IN ('Present', 'Late') THEN 1 ELSE 0 END) as attended
         FROM attendance a
         JOIN students s ON s.id = a.student_id
         ${studentWhere}
         GROUP BY a.date
         ORDER BY a.date DESC
         LIMIT 1`
      )
      .get(...studentParams) as
      | { date: string; total: number; attended: number | null }
      | undefined;
    if (latestDateRow && latestDateRow.total > 0) {
      effectiveTodayPct =
        Math.round(((latestDateRow.attended || 0) / latestDateRow.total) * 1000) / 10;
      attendanceReferenceDate = latestDateRow.date;
    } else {
      effectiveTodayPct = 0;
    }
  }

  const avgMarksRow = db
    .prepare(
      `SELECT ROUND(AVG(m.percentage), 1) as avg_pct
       FROM marks m
       JOIN students s ON s.id = m.student_id
       ${studentWhere}`
    )
    .get(...studentParams) as { avg_pct: number | null };

  const attendanceChartRows = db
    .prepare(
      `SELECT a.date,
              COUNT(*) as total,
              SUM(CASE WHEN a.status = 'Present' THEN 1 ELSE 0 END) as present,
              SUM(CASE WHEN a.status = 'Late' THEN 1 ELSE 0 END) as late,
              SUM(CASE WHEN a.status = 'Absent' THEN 1 ELSE 0 END) as absent
       FROM attendance a
       JOIN students s ON s.id = a.student_id
       ${studentWhere}
       GROUP BY a.date
       ORDER BY a.date DESC
       LIMIT 7`
    )
    .all(...studentParams) as Array<{
    date: string;
    total: number;
    present: number;
    late: number;
    absent: number;
  }>;

  const performanceChart = db
    .prepare(
      `SELECT sub.code, sub.name,
              ROUND(AVG(m.percentage), 1) as avg_percentage,
              COUNT(m.id) as submissions
       FROM subjects sub
       LEFT JOIN marks m ON m.subject_id = sub.id
       LEFT JOIN students s ON s.id = m.student_id
       ${subjectWhere}
       GROUP BY sub.id
       ORDER BY sub.code ASC
       LIMIT 8`
    )
    .all(...subjectParams);

  const recentActivities = db
    .prepare('SELECT * FROM activities ORDER BY created_at DESC, id DESC LIMIT 10')
    .all();

  res.json({
    role: user.role,
    kpis: {
      totalStudents,
      totalTeachers,
      totalSubjects,
      todayAttendancePct: effectiveTodayPct,
      todayAttendanceMarked: todayStats.total,
      attendanceReferenceDate,
      averageMarks: avgMarksRow.avg_pct ?? 0,
    },
    attendanceChart: attendanceChartRows
      .reverse()
      .map((r) => ({
        label: r.date.slice(5),
        date: r.date,
        presentPct:
          r.total > 0 ? Math.round(((r.present + r.late) / r.total) * 1000) / 10 : 0,
        present: r.present,
        late: r.late,
        absent: r.absent,
      })),
    performanceChart,
    recentActivities,
  });
});

reportRouter.get('/attendance', requireAuth, (req, res) => {
  const user = req.user!;
  const department = cleanString(req.query.department, 80);
  const year = req.query.year ? cleanInt(req.query.year, 1, 6) : null;

  const whereClauses: string[] = [];
  const params: Array<string | number> = [];

  if (user.role === 'student') {
    whereClauses.push('s.id = ?');
    params.push(user.linked_student_id ?? -1);
  } else if (user.role === 'teacher') {
    const scope = buildTeacherStudentFilter(user, 's');
    whereClauses.push(scope.clause);
    params.push(...scope.params);
  }

  if (department && department !== 'all') {
    whereClauses.push('s.department = ?');
    params.push(department);
  }
  if (year !== null) {
    whereClauses.push('s.year = ?');
    params.push(year);
  }

  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

  const rows = db
    .prepare(
      `SELECT s.id, s.student_id as student_code, s.full_name, s.department, s.course, s.year, s.section,
              COUNT(a.id) as total_days,
              SUM(CASE WHEN a.status = 'Present' THEN 1 ELSE 0 END) as present_days,
              SUM(CASE WHEN a.status = 'Late' THEN 1 ELSE 0 END) as late_days,
              SUM(CASE WHEN a.status = 'Absent' THEN 1 ELSE 0 END) as absent_days
       FROM students s
       LEFT JOIN attendance a ON a.student_id = s.id
       ${whereSql}
       GROUP BY s.id
       ORDER BY s.student_id ASC`
    )
    .all(...params) as Array<{
    id: number;
    student_code: string;
    full_name: string;
    department: string;
    course: string;
    year: number;
    section: string;
    total_days: number;
    present_days: number | null;
    late_days: number | null;
    absent_days: number | null;
  }>;

  const thresholdRow = db
    .prepare("SELECT value FROM institution_settings WHERE key = 'attendance_threshold'")
    .get() as { value: string } | undefined;
  const threshold = thresholdRow ? Number(thresholdRow.value) || 75 : 75;

  const reportRows = rows.map((r) => {
    const total = r.total_days || 0;
    const present = r.present_days || 0;
    const late = r.late_days || 0;
    const absent = r.absent_days || 0;
    const percentage = total > 0 ? Math.round(((present + late) / total) * 1000) / 10 : 0;
    return {
      ...r,
      present_days: present,
      late_days: late,
      absent_days: absent,
      percentage,
      standing: total === 0 ? 'No Data' : percentage >= threshold ? 'Good Standing' : 'Below Threshold',
    };
  });

  res.json({ rows: reportRows, threshold });
});

reportRouter.get('/marks', requireAuth, (req, res) => {
  const user = req.user!;
  const department = cleanString(req.query.department, 80);
  const examTerm = cleanString(req.query.exam_term, 60);

  const whereClauses: string[] = [];
  const params: Array<string | number> = [];

  if (user.role === 'student') {
    whereClauses.push('m.student_id = ?');
    params.push(user.linked_student_id ?? -1);
  } else if (user.role === 'teacher') {
    const scope = buildTeacherStudentFilter(user, 's');
    whereClauses.push(scope.clause);
    params.push(...scope.params);
  }

  if (department && department !== 'all') {
    whereClauses.push('s.department = ?');
    params.push(department);
  }
  if (examTerm && examTerm !== 'all') {
    whereClauses.push('m.exam_term = ?');
    params.push(examTerm);
  }

  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

  const markRows = db
    .prepare(
      `SELECT m.*, s.student_id as student_code, s.full_name, s.department, s.year, s.section,
              sub.code as subject_code, sub.name as subject_name
       FROM marks m
       JOIN students s ON s.id = m.student_id
       JOIN subjects sub ON sub.id = m.subject_id
       ${whereSql}
       ORDER BY s.student_id ASC, sub.code ASC`
    )
    .all(...params) as Array<{
    percentage: number;
    grade: string;
    result: string;
    subject_code: string;
    subject_name: string;
  }>;

  const subjectSummary = db
    .prepare(
      `SELECT sub.code, sub.name, sub.department,
              COUNT(m.id) as graded_count,
              ROUND(AVG(m.percentage), 1) as avg_percentage,
              MAX(m.percentage) as max_percentage,
              MIN(m.percentage) as min_percentage,
              SUM(CASE WHEN m.result = 'Pass' THEN 1 ELSE 0 END) as pass_count
       FROM marks m
       JOIN students s ON s.id = m.student_id
       JOIN subjects sub ON sub.id = m.subject_id
       ${whereSql}
       GROUP BY sub.id
       ORDER BY sub.code ASC`
    )
    .all(...params);

  const gradeDistribution: Record<string, number> = {
    'A+': 0,
    A: 0,
    'B+': 0,
    B: 0,
    C: 0,
    D: 0,
    F: 0,
  };
  for (const row of markRows) {
    if (row.grade in gradeDistribution) {
      gradeDistribution[row.grade]++;
    }
  }

  res.json({
    rows: markRows,
    subjectSummary,
    gradeDistribution,
  });
});
