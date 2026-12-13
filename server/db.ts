import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'student_management.db');

export const db = new DatabaseSync(DB_PATH);

// Enable WAL mode and foreign key constraints
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
`);

export function initializeDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('admin', 'teacher', 'student')),
      active INTEGER NOT NULL DEFAULT 1,
      linked_student_id INTEGER DEFAULT NULL,
      linked_teacher_id INTEGER DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS teachers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      teacher_code TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone TEXT NOT NULL,
      department TEXT NOT NULL,
      designation TEXT NOT NULL,
      specialization TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS students (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone TEXT NOT NULL,
      department TEXT NOT NULL,
      course TEXT NOT NULL,
      year INTEGER NOT NULL CHECK(year BETWEEN 1 AND 6),
      section TEXT NOT NULL,
      dob TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS subjects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      department TEXT NOT NULL,
      year INTEGER NOT NULL CHECK(year BETWEEN 1 AND 6),
      credits INTEGER NOT NULL DEFAULT 3 CHECK(credits BETWEEN 1 AND 10),
      max_internal INTEGER NOT NULL DEFAULT 40 CHECK(max_internal >= 0),
      max_semester INTEGER NOT NULL DEFAULT 60 CHECK(max_semester >= 1),
      teacher_id INTEGER REFERENCES teachers(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS attendance (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      date TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('Present', 'Absent', 'Late')),
      subject_id INTEGER REFERENCES subjects(id) ON DELETE SET NULL,
      marked_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      remarks TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(student_id, date)
    );

    CREATE TABLE IF NOT EXISTS marks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      exam_term TEXT NOT NULL DEFAULT 'Fall 2026',
      internal_marks REAL NOT NULL CHECK(internal_marks >= 0),
      semester_marks REAL NOT NULL CHECK(semester_marks >= 0),
      total_marks REAL NOT NULL,
      max_marks REAL NOT NULL,
      percentage REAL NOT NULL,
      grade TEXT NOT NULL,
      result TEXT NOT NULL CHECK(result IN ('Pass', 'Fail')),
      entered_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(student_id, subject_id, exam_term)
    );

    CREATE TABLE IF NOT EXISTS activities (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      actor_name TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      summary TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS institution_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_students_dept_year ON students(department, year, section);
    CREATE INDEX IF NOT EXISTS idx_attendance_date ON attendance(date);
    CREATE INDEX IF NOT EXISTS idx_attendance_student ON attendance(student_id);
    CREATE INDEX IF NOT EXISTS idx_marks_student ON marks(student_id);
    CREATE INDEX IF NOT EXISTS idx_marks_subject ON marks(subject_id);
    CREATE INDEX IF NOT EXISTS idx_activities_created ON activities(created_at DESC);
  `);

  const defaultSettings: Array<[string, string]> = [
    ['institution_name', 'Alderbrook University'],
    ['academic_term', 'Fall 2026'],
    ['passing_percentage', '40'],
    ['attendance_threshold', '75'],
  ];

  const insertSetting = db.prepare(
    'INSERT OR IGNORE INTO institution_settings (key, value) VALUES (?, ?)'
  );
  for (const [key, value] of defaultSettings) {
    insertSetting.run(key, value);
  }
}

export function logActivity(
  userId: number | null,
  actorName: string,
  actorRole: string,
  action: string,
  entityType: string,
  summary: string
): void {
  db.prepare(
    `INSERT INTO activities (user_id, actor_name, actor_role, action, entity_type, summary)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(userId, actorName, actorRole, action, entityType, summary);
}
