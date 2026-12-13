import { db } from './db.ts';
import type { AuthUser } from './security.ts';

export interface TeacherScope {
  department: string | null;
  subjectIds: number[];
  deptYearPairs: Array<{ department: string; year: number }>;
}

export function getTeacherScope(user: AuthUser): TeacherScope {
  if (!user.linked_teacher_id) {
    return { department: null, subjectIds: [], deptYearPairs: [] };
  }

  const teacher = db
    .prepare('SELECT id, department FROM teachers WHERE id = ?')
    .get(user.linked_teacher_id) as { id: number; department: string } | undefined;

  const assignedSubjects = db
    .prepare('SELECT id, department, year FROM subjects WHERE teacher_id = ?')
    .all(user.linked_teacher_id) as Array<{
    id: number;
    department: string;
    year: number;
  }>;

  return {
    department: teacher?.department ?? null,
    subjectIds: assignedSubjects.map((s) => s.id),
    deptYearPairs: assignedSubjects.map((s) => ({
      department: s.department,
      year: s.year,
    })),
  };
}

export function canTeacherAccessStudent(
  user: AuthUser,
  studentId: number
): boolean {
  if (user.role === 'admin') return true;
  if (user.role !== 'teacher') return false;

  const student = db
    .prepare('SELECT id, department, year FROM students WHERE id = ?')
    .get(studentId) as { id: number; department: string; year: number } | undefined;
  if (!student) return false;

  const scope = getTeacherScope(user);
  // If teacher has no linked_teacher_id at all, deny access to unlinked records
  if (!user.linked_teacher_id) return false;

  if (scope.department && student.department === scope.department) {
    return true;
  }

  return scope.deptYearPairs.some(
    (pair) => pair.department === student.department && pair.year === student.year
  );
}

export function buildTeacherStudentFilter(
  user: AuthUser,
  alias = 's'
): { clause: string; params: Array<string | number> } {
  const scope = getTeacherScope(user);
  if (!user.linked_teacher_id) {
    return { clause: '1 = 0', params: [] };
  }

  const conditions: string[] = [];
  const params: Array<string | number> = [];

  if (scope.department) {
    conditions.push(`${alias}.department = ?`);
    params.push(scope.department);
  }

  for (const pair of scope.deptYearPairs) {
    conditions.push(`(${alias}.department = ? AND ${alias}.year = ?)`);
    params.push(pair.department, pair.year);
  }

  if (conditions.length === 0) {
    return { clause: '1 = 0', params: [] };
  }

  return { clause: `(${conditions.join(' OR ')})`, params };
}
