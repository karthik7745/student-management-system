export type UserRole = 'admin' | 'teacher' | 'student';

export type NavSection =
  | 'dashboard'
  | 'students'
  | 'teachers'
  | 'attendance'
  | 'marks'
  | 'subjects'
  | 'reports'
  | 'users'
  | 'profile'
  | 'settings';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  linked_student_id: number | null;
  linked_teacher_id: number | null;
}

export interface StudentRecord {
  id: number;
  student_id: string;
  full_name: string;
  email: string;
  phone: string;
  department: string;
  course: string;
  year: number;
  section: string;
  dob: string;
  created_at: string;
  attendance_total?: number;
  attendance_present?: number;
  avg_marks?: number | null;
}

export interface TeacherRecord {
  id: number;
  teacher_code: string;
  full_name: string;
  email: string;
  phone: string;
  department: string;
  designation: string;
  specialization: string;
  assigned_subjects_count?: number;
  created_at: string;
}

export interface SubjectRecord {
  id: number;
  code: string;
  name: string;
  department: string;
  year: number;
  credits: number;
  max_internal: number;
  max_semester: number;
  teacher_id: number | null;
  teacher_name?: string | null;
  teacher_code?: string | null;
}

export interface AttendanceRecord {
  id: number;
  student_id: number;
  student_code?: string;
  student_name?: string;
  department?: string;
  year?: number;
  section?: string;
  date: string;
  status: 'Present' | 'Absent' | 'Late';
  subject_id: number | null;
  subject_code?: string | null;
  subject_name?: string | null;
  marked_by_name?: string | null;
  remarks: string;
  updated_at: string;
}

export interface MarksRecord {
  id: number;
  student_id: number;
  student_code?: string;
  student_name?: string;
  department?: string;
  year?: number;
  section?: string;
  subject_id: number;
  subject_code?: string;
  subject_name?: string;
  max_internal?: number;
  max_semester?: number;
  credits?: number;
  exam_term: string;
  internal_marks: number;
  semester_marks: number;
  total_marks: number;
  max_marks: number;
  percentage: number;
  grade: string;
  result: 'Pass' | 'Fail';
  updated_at: string;
}

export interface ActivityItem {
  id: number;
  user_id: number | null;
  actor_name: string;
  actor_role: string;
  action: string;
  entity_type: string;
  summary: string;
  created_at: string;
}

export interface UserAccount {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  active: number;
  linked_student_id: number | null;
  linked_teacher_id: number | null;
  linked_student_code?: string | null;
  linked_teacher_code?: string | null;
  created_at: string;
}

export interface InstitutionSettings {
  institution_name: string;
  academic_term: string;
  passing_percentage: string;
  attendance_threshold: string;
}
